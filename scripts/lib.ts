// Node helpers shared by the command line and the MCP server.
// Every output here is redacted: previews and snippets only, never a secret value.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { buildReport, Collector, emptyStats, isProblem } from "../src/engine/collect.ts";
import { fileRuleFor, scanText } from "../src/engine/scan.ts";
import { scanFolder, type VFile } from "../src/engine/sources/folder.ts";
import { scanStagedDiff } from "../src/engine/sources/staged.ts";
import type { Issue, Report } from "../src/engine/types.ts";

const SKIP = /^(node_modules|\.next|\.vercel|\.turbo|\.hush|dist|build|coverage)$/;

export function walk(root: string): VFile[] {
  const files: VFile[] = [];
  const go = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      const st = statSync(p);
      if (st.isDirectory()) {
        if (!SKIP.test(n)) go(p);
      } else {
        files.push({ path: relative(root, p).replace(/\\/g, "/"), size: st.size, read: async () => new Uint8Array(readFileSync(p)) });
      }
    }
  };
  go(root);
  return files;
}

/** Fingerprints listed in .hushignore (one per line) are accepted risks: already revoked, or test values. */
export function applyIgnoreFile(report: Report, dir: string): Report {
  const f = join(dir, ".hushignore");
  if (!existsSync(f)) return report;
  const keys = new Set(readFileSync(f, "utf8").split("\n").map((l) => l.replace(/#.*/, "").trim()).filter(Boolean));
  const issues = report.issues.filter((i) => !keys.has(i.key));
  return { ...buildReport(report.source, report.target, issues, report.stats, report.notes, report.project), createdAt: report.createdAt };
}

export async function scanPath(path: string, history = true): Promise<Report> {
  const root = resolve(path);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`Not a folder: ${root}`);
  let files = walk(root);
  if (!history) files = files.filter((f) => !f.path.startsWith(".git/"));
  return applyIgnoreFile(await scanFolder(files, () => {}), root);
}

export function gitRoot(cwd: string): string {
  return execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8" }).trim();
}

export function scanStaged(cwd: string): Report {
  const root = gitRoot(resolve(cwd));
  const diff = execFileSync("git", ["diff", "--cached", "-U0", "--no-color", "--no-ext-diff", "--diff-filter=ACMR"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return applyIgnoreFile(scanStagedDiff(diff), root);
}

/** Check a snippet before it is written to a file (what an agent is about to save). */
export function checkText(text: string, path = "snippet.txt"): Report {
  const c = new Collector(false);
  const fr = fileRuleFor(path);
  if (fr) c.addFile(fr.id, path, { where: "file" });
  const { hits, envNames } = scanText(text, path);
  for (const h of hits) c.addHit(h, { where: "file", path });
  const stats = { ...emptyStats(), files: 1, bytes: text.length };
  return buildReport("paste", path, c.finish(true), stats, [], { envNames });
}

const VERDICT = { block: "DO NOT COMMIT OR PUBLISH YET", check: "CHECK THESE FIRST", clear: "NOTHING FOUND" } as const;

function tag(i: Issue) {
  return i.onlyIgnored ? "safe (git-ignored)" : i.publicByDesign ? "public by design" : i.severity;
}

/** Plain-text report for terminals and AI agents. Redacted. */
export function formatReport(report: Report, opts: { forAgent?: boolean } = {}): string {
  const s = report.stats;
  const out: string[] = [];
  out.push(`hush · ${report.target}`);
  out.push(`${VERDICT[report.verdict]}  (${s.files} files${s.commits ? `, ${s.commits} commits` : ""}, ${s.ms} ms)`);
  const shown = report.issues.filter((i) => !i.onlyIgnored || !opts.forAgent);
  if (!shown.length) out.push("No secrets found.");
  for (const i of shown) {
    out.push("");
    out.push(`[${tag(i)}] ${i.name} ${i.preview}  (fingerprint ${i.key})`);
    for (const o of i.occurrences.slice(0, 4)) {
      const at = o.url ?? `${o.path}${o.line ? ":" + o.line : ""}`;
      const when = o.commit ? ` in commit ${o.commit.sha.slice(0, 7)} "${o.commit.message}"${o.change === "removed" ? " (deleted later, still in history)" : ""}` : "";
      out.push(`  at ${at}${when}`);
    }
    if (i.occurrences.length > 4) out.push(`  and ${i.occurrences.length - 4} more places`);
    if (isProblem(i)) {
      out.push(`  risk: ${i.what}`);
      if (i.note) out.push(`  note: ${i.note}`);
      out.push(`  fix: ${i.rotate ? `revoke it at ${i.rotate}, then ` : "revoke or rotate it, then "}load it from the ${i.envName} environment variable and keep the value out of the code.`);
      if (i.inHistory) out.push("  history: deleting the line is not enough. The key stays in git history, so revoke it.");
    }
  }
  for (const n of report.notes) out.push(`note: ${n}`);
  if (opts.forAgent && report.issues.some(isProblem)) {
    out.push("");
    out.push("Agent instructions: do not commit, push or make this public until the problems above are fixed. Never print or repeat secret values. Move each value into an environment variable (add the name to .env.example, the value to .env, and .env to .gitignore) and tell the user which keys must be revoked, because a key that was ever committed must be treated as leaked.");
  }
  return out.join("\n");
}
