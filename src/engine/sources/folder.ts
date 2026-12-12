// Scan a folder the user picked or dropped. Everything happens in this browser tab.

import ignore, { type Ignore } from "ignore";
import { buildReport, Collector, emptyStats } from "../collect.ts";
import { gitignoreGaps } from "../fixes.ts";
import { fileRuleFor, isEnvFile, scanText } from "../scan.ts";
import type { Report } from "../types.ts";
import { isBinary, MAX_FILE_BYTES, shouldSkipPath } from "../util.ts";
import { scanGitHistory } from "./git.ts";

export interface VFile {
  path: string;
  size: number;
  read(): Promise<Uint8Array>;
}

export type Progress = (p: { phase: string; detail?: string; done?: number; total?: number }) => void;

export const tick = () => new Promise<void>((r) => setTimeout(r, 0));

/** Strip a shared top folder ("my-app/src/x.ts" -> "src/x.ts"). */
export function normalisePaths(files: VFile[]): { files: VFile[]; root: string } {
  const clean = files.map((f) => ({ ...f, path: f.path.replace(/\\/g, "/").replace(/^\/+/, "") }));
  const first = clean[0]?.path.split("/")[0];
  const shared = first && clean.length > 0 && clean.every((f) => f.path.startsWith(first + "/"));
  if (!shared) return { files: clean, root: "project" };
  return { files: clean.map((f) => ({ ...f, path: f.path.slice(first.length + 1) })), root: first };
}

export async function scanFolder(input: VFile[], onProgress: Progress): Promise<Report> {
  const t0 = performance.now();
  const { files, root } = normalisePaths(input);
  const stats = emptyStats();
  const notes: string[] = [];
  const collector = new Collector(true);
  const decoder = new TextDecoder("utf-8", { fatal: false });

  const gitFiles = files.filter((f) => f.path === ".git" || f.path.startsWith(".git/"));
  const work = files.filter((f) => !f.path.startsWith(".git/") && f.path !== ".git");

  // .gitignore files apply to their own folder and below.
  const ignores: Array<{ dir: string; ig: Ignore; text: string }> = [];
  for (const f of work.filter((f) => f.path === ".gitignore" || f.path.endsWith("/.gitignore"))) {
    const text = decoder.decode(await f.read());
    ignores.push({ dir: f.path.slice(0, -".gitignore".length), ig: ignore().add(text), text });
  }
  const isIgnored = (p: string) =>
    ignores.some(({ dir, ig }) => p.startsWith(dir) && p.length > dir.length && ig.ignores(p.slice(dir.length)));

  const rootIgnore = ignores.find((i) => i.dir === "");
  const envNames: string[] = [];
  const envFilesTracked: string[] = [];

  onProgress({ phase: "Reading files", total: work.length, done: 0 });
  let i = 0;
  for (const f of work) {
    i++;
    if (i % 40 === 0) {
      onProgress({ phase: "Reading files", detail: f.path, done: i, total: work.length });
      await tick();
    }
    const ignored = isIgnored(f.path);
    const fr = fileRuleFor(f.path);
    if (fr) {
      collector.addFile(fr.id, f.path, { where: "file", ignored });
      if (fr.id === "file-env" && !ignored) envFilesTracked.push(f.path);
    }
    if (shouldSkipPath(f.path) || f.size > MAX_FILE_BYTES) {
      stats.skipped++;
      continue;
    }
    const bytes = await f.read();
    if (isBinary(bytes)) {
      stats.skipped++;
      continue;
    }
    stats.files++;
    stats.bytes += bytes.length;
    const { hits, envNames: names } = scanText(decoder.decode(bytes), f.path);
    if (isEnvFile(f.path) || !ignored) envNames.push(...names);
    for (const h of hits) collector.addHit(h, { where: "file", path: f.path, ignored });
  }

  let historyScanned = false;
  if (gitFiles.some((f) => f.path === ".git/HEAD")) {
    try {
      const h = await scanGitHistory(gitFiles, collector, onProgress);
      stats.commits = h.commits;
      stats.blobs = h.blobs;
      historyScanned = true;
      if (h.truncated) notes.push(`This repo is big, so Hush read the newest ${h.commits} commits.`);
    } catch (e) {
      notes.push(`Could not read the git history (${(e as Error).message}). The current files were scanned.`);
    }
  } else {
    notes.push("No .git folder was included, so only the current files were scanned. Drop the whole project folder (with its hidden .git folder) to check every past commit too.");
  }

  const gaps = gitignoreGaps(rootIgnore?.text);
  if (!rootIgnore) notes.push("There is no .gitignore in the project root.");
  stats.ms = Math.round(performance.now() - t0);
  const issues = collector.finish(true);

  // A tracked .env with no secrets inside is still worth flagging, but an ignored one is fine.
  return buildReport("folder", root, issues, stats, notes, {
    envFilesTracked,
    gitignoreMissing: gaps,
    hasGitignore: !!rootIgnore,
    historyScanned,
    envNames,
  });
}

/** Read a dropped folder through the File and Directory Entries API, skipping dependencies early. */
export async function filesFromDrop(items: DataTransferItemList): Promise<VFile[]> {
  const out: VFile[] = [];
  const SKIP = /^(node_modules|\.next|\.nuxt|\.turbo|\.cache|\.vercel|\.venv|venv|__pycache__|dist|build|coverage|\.gradle|Pods|\.expo|\.svelte-kit)$/;
  const entries: FileSystemEntry[] = [];
  for (let i = 0; i < items.length; i++) {
    const e = items[i].webkitGetAsEntry?.();
    if (e) entries.push(e);
  }
  const fileOf = (e: FileSystemFileEntry) => new Promise<File>((res, rej) => e.file(res, rej));
  const readAll = async (dir: FileSystemDirectoryEntry) => {
    const reader = dir.createReader();
    const all: FileSystemEntry[] = [];
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
      if (!batch.length) break;
      all.push(...batch);
    }
    return all;
  };
  const walk = async (e: FileSystemEntry, prefix: string) => {
    if (out.length > 60000) return;
    if (e.isFile) {
      const file = await fileOf(e as FileSystemFileEntry);
      out.push(fromFile(file, prefix + e.name));
    } else if (e.isDirectory) {
      if (SKIP.test(e.name) && prefix !== "") return;
      for (const c of await readAll(e as FileSystemDirectoryEntry)) await walk(c, prefix + e.name + "/");
    }
  };
  for (const e of entries) await walk(e, "");
  return out;
}

export function fromFile(file: File, path: string): VFile {
  let cache: Uint8Array | null = null;
  return {
    path,
    size: file.size,
    read: async () => (cache ??= new Uint8Array(await file.arrayBuffer())),
  };
}

export function filesFromInput(list: FileList): VFile[] {
  const out: VFile[] = [];
  for (const f of Array.from(list)) {
    const p = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    if (/(^|\/)(node_modules|\.next|\.turbo|\.vercel|\.venv|venv|__pycache__)\//.test(p)) continue;
    out.push(fromFile(f, p));
  }
  return out;
}
