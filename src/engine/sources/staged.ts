// Scan what is about to be committed: the added lines of `git diff --cached`.
// Used by the pre-commit guard, so a key is stopped before it ever enters history.

import { buildReport, Collector, emptyStats } from "../collect.ts";
import { fileRuleFor } from "../scan.ts";
import { scanText } from "../scan.ts";
import type { Hit, Report } from "../types.ts";
import { shouldSkipPath } from "../util.ts";
import { parsePatch } from "./github.ts";

/** Lines with this marker are skipped, for test fixtures and known-safe values. */
export const ALLOW_MARKER = "hush:allow";

export function scanStagedDiff(diff: string, target = "staged changes"): Report {
  const t0 = performance.now();
  const stats = emptyStats();
  const collector = new Collector(false);
  const envNames: string[] = [];
  for (const f of parsePatch(diff)) {
    if (!f.path) continue;
    stats.files++;
    const fr = fileRuleFor(f.path);
    if (fr && f.isNew) collector.addFile(fr.id, f.path, { where: "file" });
    if (shouldSkipPath(f.path) || !f.added.length) continue;
    const lines = f.added.map((l) => (l.includes(ALLOW_MARKER) ? "" : l));
    const text = lines.join("\n");
    stats.bytes += text.length;
    const { hits, envNames: names } = scanText(text, f.path);
    envNames.push(...names);
    for (const h of hits as Hit[]) {
      collector.addHit({ ...h, line: f.addedLines[h.line - 1] ?? h.line }, { where: "file", path: f.path });
    }
  }
  stats.ms = Math.round(performance.now() - t0);
  return buildReport("folder", target, collector.finish(true), stats, [], { envNames });
}
