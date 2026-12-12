// Turns raw hits from many files and commits into one list of issues:
// one issue per unique secret, with every place it was seen.

import { FILE_RULES, RULES_BY_ID } from "./rules.ts";
import { SEVERITY_RANK } from "./scan.ts";
import type { Hit, Issue, Occurrence, Report, ScanStats, Verdict } from "./types.ts";
import { fnv, looksClientSide, redact } from "./util.ts";

export class Collector {
  private map = new Map<string, Issue>();
  /** Keep raw secrets (browser scans only; needed to build the history-rewrite file). */
  private keepSecrets: boolean;
  constructor(keepSecrets: boolean) {
    this.keepSecrets = keepSecrets;
  }

  addHit(hit: Hit, occ: Omit<Occurrence, "line" | "col" | "snippet">) {
    const key = fnv(hit.secret) + "-" + hit.secret.length;
    let issue = this.map.get(key);
    const rule = RULES_BY_ID.get(hit.ruleId);
    if (!issue) {
      issue = {
        key,
        ruleId: hit.ruleId,
        name: hit.name,
        provider: hit.provider,
        category: hit.category,
        severity: hit.severity,
        preview: redact(hit.secret),
        length: hit.secret.length,
        secret: this.keepSecrets ? hit.secret : undefined,
        occurrences: [],
        inCurrent: false,
        inHistory: false,
        historyOnly: false,
        onLive: false,
        onlyIgnored: false,
        publicByDesign: !!hit.publicByDesign,
        clientSide: false,
        note: hit.note,
        envName: hit.envName ?? rule?.envName ?? "SECRET",
        what: rule?.what ?? genericWhat(hit),
        rotate: hit.rotate ?? rule?.rotate,
      };
      if (hit.ruleId === "stripe-secret" && hit.provider === "Clerk") issue.what = "Lets anyone manage your users, sessions and sign-ins.";
      this.map.set(key, issue);
    } else if (SEVERITY_RANK[hit.severity] < SEVERITY_RANK[issue.severity]) {
      issue.severity = hit.severity;
    }
    const o: Occurrence = { ...occ, line: hit.line, col: hit.col, snippet: hit.snippet };
    // Same file + line + commit seen twice (e.g. two branches share a commit): keep one.
    if (!issue.occurrences.some((x) => x.where === o.where && x.path === o.path && x.line === o.line && x.commit?.sha === o.commit?.sha && x.url === o.url)) {
      issue.occurrences.push(o);
    }
    if (occ.where !== "history" && looksClientSide(occ.path, hit.snippet)) issue.clientSide = true;
  }

  addFile(ruleId: string, path: string, occ: Omit<Occurrence, "line" | "col" | "snippet" | "path">) {
    const rule = FILE_RULES.find((r) => r.id === ruleId);
    if (!rule) return;
    const key = "file:" + ruleId + ":" + path;
    let issue = this.map.get(key);
    if (!issue) {
      issue = {
        key,
        ruleId,
        name: rule.name,
        provider: path,
        category: "Files",
        severity: rule.severity,
        preview: path,
        length: 0,
        occurrences: [],
        inCurrent: false,
        inHistory: false,
        historyOnly: false,
        onLive: false,
        onlyIgnored: false,
        publicByDesign: false,
        clientSide: false,
        envName: "",
        what: rule.what,
      };
      this.map.set(key, issue);
    }
    if (!issue.occurrences.some((x) => x.where === occ.where && x.commit?.sha === occ.commit?.sha && x.url === occ.url)) {
      issue.occurrences.push({ ...occ, path, line: 0, col: 0, snippet: "" });
    }
  }

  get size() {
    return this.map.size;
  }

  /** Finalise flags, severities and order. `currentScanned` = we saw the current files, so "history only" is meaningful. */
  finish(currentScanned: boolean): Issue[] {
    const out: Issue[] = [];
    for (const issue of this.map.values()) {
      const occ = issue.occurrences;
      issue.inCurrent = occ.some((o) => o.where === "file" || (o.where === "history" && o.change === "present"));
      issue.inHistory = occ.some((o) => o.where === "history");
      issue.onLive = occ.some((o) => o.where === "live");
      issue.historyOnly = currentScanned && issue.inHistory && !issue.inCurrent && !issue.onLive;
      const fileOcc = occ.filter((o) => o.where === "file");
      issue.onlyIgnored = fileOcc.length > 0 && fileOcc.every((o) => o.ignored) && !issue.inHistory && !issue.onLive;
      if (issue.onLive) issue.clientSide = true;

      // Sorted, newest commit first, files before history.
      occ.sort((a, b) => order(a) - order(b) || (b.commit?.date ?? "").localeCompare(a.commit?.date ?? ""));
      out.push(issue);
    }
    // A tracked .env that (right now) only holds public values is a warning, not a block.
    for (const issue of out) {
      if (issue.ruleId !== "file-env" || issue.onlyIgnored || issue.onLive) continue;
      const path = issue.preview;
      const holdsSecret = out.some(
        (o) => o !== issue && !o.publicByDesign && o.severity !== "info" && o.occurrences.some((x) => x.path === path),
      );
      if (!holdsSecret) {
        issue.severity = "medium";
        issue.note = "This .env only holds public values today, but a tracked .env is how the next real key leaks. Stop tracking it and commit a .env.example instead.";
      }
    }
    return out.sort(
      (a, b) =>
        effectiveRank(a) - effectiveRank(b) ||
        Number(b.onLive) - Number(a.onLive) ||
        Number(b.historyOnly) - Number(a.historyOnly) ||
        a.name.localeCompare(b.name),
    );
  }
}

function order(o: Occurrence) {
  return o.where === "live" ? 0 : o.where === "file" ? 1 : 2;
}

/** Ignored files and public-by-design keys sort below real problems. */
export function effectiveRank(i: Issue): number {
  if (i.onlyIgnored) return 4;
  if (i.publicByDesign) return 3 + (i.severity === "info" ? 0.5 : 0);
  return SEVERITY_RANK[i.severity];
}

export function isProblem(i: Issue): boolean {
  return !i.onlyIgnored && !i.publicByDesign && i.severity !== "info";
}

export function verdictFor(issues: Issue[]): Verdict {
  const real = issues.filter(isProblem);
  if (real.some((i) => i.severity === "critical" || i.severity === "high")) return "block";
  if (real.length || issues.some((i) => i.publicByDesign && i.severity === "medium")) return "check";
  return "clear";
}

function genericWhat(hit: Hit): string {
  if (hit.ruleId === "env-example-real") return "Example files get committed and published. A real value here is a leaked key.";
  if (hit.ruleId === "env-value") return `The value of ${hit.keyName ?? "this variable"} is named like a secret. If this file is pushed, it is public.`;
  return "Looks like a secret. Treat it like a password.";
}

export function emptyStats(): ScanStats {
  return { files: 0, bytes: 0, commits: 0, blobs: 0, skipped: 0, scripts: 0, ms: 0 };
}

export function buildReport(
  source: Report["source"],
  target: string,
  issues: Issue[],
  stats: ScanStats,
  notes: string[],
  project: Partial<Report["project"]>,
): Report {
  return {
    source,
    target,
    issues,
    verdict: verdictFor(issues),
    stats,
    notes,
    project: {
      envFilesTracked: project.envFilesTracked ?? [],
      gitignoreMissing: project.gitignoreMissing ?? [],
      hasGitignore: project.hasGitignore ?? false,
      historyScanned: project.historyScanned ?? false,
      isPublic: project.isPublic,
      envNames: [...new Set(project.envNames ?? [])].sort(),
    },
    createdAt: new Date().toISOString(),
  };
}
