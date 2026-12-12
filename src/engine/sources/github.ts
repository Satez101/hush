// Scan a public GitHub repo: the current files plus the recent commit history.
// Files come straight from GitHub to this browser. Commit patches go through
// Hush's tiny /api/gh relay only because github.com does not allow cross-site reads.

import { buildReport, Collector, emptyStats } from "../collect.ts";
import { gitignoreGaps } from "../fixes.ts";
import { fileRuleFor, isEnvFile, scanText } from "../scan.ts";
import type { CommitInfo, Hit, Report } from "../types.ts";
import { MAX_FILE_BYTES, shouldSkipPath } from "../util.ts";
import { tick, type Progress } from "./folder.ts";

const MAX_FILES = 1500;
const MAX_COMMITS = 200;

export function parseRepo(input: string): { owner: string; repo: string } | null {
  const s = input.trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const m = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)/i.exec(s) ?? /^([\w.-]+)\/([\w.-]+)$/.exec(s);
  if (!m) return null;
  return { owner: m[1], repo: m[2] };
}

async function api<T>(path: string): Promise<T> {
  const r = await fetch(`https://api.github.com${path}`, { headers: { Accept: "application/vnd.github+json" } });
  if (r.status === 404) throw new Error("Repo not found. It may be private, or the name is misspelled. For private repos, drop the folder instead.");
  if (r.status === 403 || r.status === 429) {
    const reset = Number(r.headers.get("x-ratelimit-reset"));
    const mins = reset ? Math.max(1, Math.round((reset * 1000 - Date.now()) / 60000)) : 60;
    throw new Error(`GitHub's limit for anonymous requests is used up on this network. Try again in about ${mins} min, or drop the folder instead.`);
  }
  if (!r.ok) throw new Error(`GitHub answered ${r.status}.`);
  return r.json() as Promise<T>;
}

async function pool<T>(items: T[], n: number, fn: (item: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        await fn(items[i], i);
      }
    }),
  );
}

interface PatchFile {
  path: string;
  isNew: boolean;
  added: string[];
  addedLines: number[];
  removed: string[];
  removedLines: number[];
}

/** Parse a `git format-patch` style patch into added and removed lines per file. */
export function parsePatch(text: string): PatchFile[] {
  const files: PatchFile[] = [];
  let cur: PatchFile | null = null;
  let newLine = 0;
  let oldLine = 0;
  for (const raw of text.split("\n")) {
    if (raw.startsWith("diff --git ")) {
      const m = /^diff --git a\/(.+?) b\/(.+)$/.exec(raw);
      cur = { path: m ? m[2] : "", isNew: false, added: [], addedLines: [], removed: [], removedLines: [] };
      files.push(cur);
      continue;
    }
    if (!cur) continue;
    if (raw.startsWith("new file mode")) cur.isNew = true;
    else if (raw.startsWith("@@")) {
      const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(raw);
      if (m) {
        oldLine = Number(m[1]);
        newLine = Number(m[2]);
      }
    } else if (raw.startsWith("+++") || raw.startsWith("---")) continue;
    else if (raw.startsWith("+")) {
      cur.added.push(raw.slice(1));
      cur.addedLines.push(newLine++);
    } else if (raw.startsWith("-")) {
      cur.removed.push(raw.slice(1));
      cur.removedLines.push(oldLine++);
    } else if (raw.startsWith(" ")) {
      newLine++;
      oldLine++;
    }
  }
  return files;
}

function remap(hits: Hit[], lines: number[]): Hit[] {
  return hits.map((h) => ({ ...h, line: lines[h.line - 1] ?? h.line }));
}

export async function scanGitHub(input: string, onProgress: Progress, opts: { history: boolean } = { history: true }): Promise<Report> {
  const t0 = performance.now();
  const parsed = parseRepo(input);
  if (!parsed) throw new Error("That doesn't look like a GitHub repo. Use github.com/owner/repo.");
  const { owner, repo } = parsed;
  const slug = `${owner}/${repo}`;
  const stats = emptyStats();
  const notes: string[] = [];
  const collector = new Collector(true);

  onProgress({ phase: "Asking GitHub about the repo" });
  const meta = await api<{ default_branch: string; private: boolean; full_name: string }>(`/repos/${slug}`);
  const branch = meta.default_branch;
  const tree = await api<{ tree: Array<{ path: string; type: string; size?: number; sha: string }>; truncated: boolean }>(
    `/repos/${slug}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
  );
  if (tree.truncated) notes.push("The repo has more files than GitHub lists in one go, so some deep folders were not read.");

  const blobs = tree.tree.filter((t) => t.type === "blob");
  const envNames: string[] = [];
  let gitignoreText: string | undefined;
  const toRead: typeof blobs = [];
  for (const b of blobs) {
    const fr = fileRuleFor(b.path);
    if (fr) collector.addFile(fr.id, b.path, { where: "file" });
    if (b.path === ".gitignore") toRead.unshift(b);
    else if (!shouldSkipPath(b.path) && (b.size ?? 0) <= MAX_FILE_BYTES) toRead.push(b);
    else stats.skipped++;
  }
  if (toRead.length > MAX_FILES) {
    notes.push(`Read the first ${MAX_FILES} of ${toRead.length} text files.`);
    toRead.length = MAX_FILES;
  }

  let done = 0;
  await pool(toRead, 8, async (b) => {
    const url = `https://raw.githubusercontent.com/${slug}/${encodeURIComponent(branch)}/${b.path.split("/").map(encodeURIComponent).join("/")}`;
    try {
      const r = await fetch(url);
      if (!r.ok) return;
      const text = await r.text();
      if (text.includes("\u0000")) return;
      stats.files++;
      stats.bytes += text.length;
      if (b.path === ".gitignore") gitignoreText = text;
      const { hits, envNames: names } = scanText(text, b.path);
      envNames.push(...names);
      for (const h of hits) collector.addHit(h, { where: "file", path: b.path });
    } finally {
      done++;
      if (done % 10 === 0) onProgress({ phase: "Reading files", detail: b.path, done, total: toRead.length });
    }
  });

  let historyScanned = false;
  if (opts.history) {
    onProgress({ phase: "Listing commits" });
    const commits: Array<{ sha: string; commit: { message: string; author: { name: string; date: string } } }> = [];
    for (let page = 1; page <= Math.ceil(MAX_COMMITS / 100); page++) {
      const batch = await api<typeof commits>(`/repos/${slug}/commits?sha=${encodeURIComponent(branch)}&per_page=100&page=${page}`).catch(() => []);
      commits.push(...batch);
      if (batch.length < 100) break;
    }
    if (commits.length >= MAX_COMMITS) notes.push(`Checked the newest ${MAX_COMMITS} commits on ${branch}.`);
    let ok = 0;
    let n = 0;
    await pool(commits, 6, async (c) => {
      const info: CommitInfo = { sha: c.sha, message: c.commit.message.split("\n")[0].slice(0, 120), date: c.commit.author.date, author: c.commit.author.name };
      try {
        const r = await fetch(`/api/gh?repo=${encodeURIComponent(slug)}&sha=${c.sha}`);
        if (!r.ok) return;
        const patch = await r.text();
        ok++;
        for (const f of parsePatch(patch)) {
          const fr = fileRuleFor(f.path);
          if (fr && f.isNew) collector.addFile(fr.id, f.path, { where: "history", commit: info, change: "added" });
          if (shouldSkipPath(f.path)) continue;
          if (f.added.length) {
            for (const h of remap(scanText(f.added.join("\n"), f.path).hits, f.addedLines)) {
              collector.addHit(h, { where: "history", path: f.path, commit: info, change: "added" });
            }
          }
          if (f.removed.length) {
            for (const h of remap(scanText(f.removed.join("\n"), f.path).hits, f.removedLines)) {
              collector.addHit(h, { where: "history", path: f.path, commit: info, change: "removed" });
            }
          }
        }
      } catch {
        /* one commit failing should not stop the scan */
      } finally {
        n++;
        onProgress({ phase: "Reading every commit", detail: info.message, done: n, total: commits.length });
        if (n % 6 === 0) await tick();
      }
    });
    stats.commits = ok;
    historyScanned = ok > 0;
    if (ok < commits.length) notes.push(`${commits.length - ok} commits could not be fetched, so their changes were not checked.`);
  }

  stats.ms = Math.round(performance.now() - t0);
  const issues = collector.finish(true);
  const envFilesTracked = blobs.filter((b) => isEnvFile(b.path) && fileRuleFor(b.path)?.id === "file-env").map((b) => b.path);
  return buildReport("repo", slug, issues, stats, notes, {
    envFilesTracked,
    gitignoreMissing: gitignoreGaps(gitignoreText),
    hasGitignore: gitignoreText !== undefined,
    historyScanned,
    isPublic: !meta.private,
    envNames,
  });
}
