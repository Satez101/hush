// Shared types for the Hush scanning engine.
// The engine is plain TypeScript with no DOM or Node APIs, so the same code
// runs in the browser (folder, repo, paste scans) and on the server (live site scans).

export type Severity = "critical" | "high" | "medium" | "info";

export type Category =
  | "AI"
  | "Cloud"
  | "Payments"
  | "Database"
  | "Code & CI"
  | "Messaging"
  | "Auth"
  | "Files"
  | "Generic";

export interface RuleContext {
  /** The whole line the match sits on (may be long for minified code). */
  line: string;
  /** File path relative to the project root, with forward slashes. */
  path: string;
  /** Up to ~400 characters before and after the match, for context checks. */
  around: string;
  /** The named key the value was assigned to, when the rule captured one. */
  keyName?: string;
}

export interface Refined {
  severity?: Severity;
  what?: string;
  name?: string;
  provider?: string;
  note?: string;
  publicByDesign?: boolean;
  envName?: string;
  rotate?: string;
}

export interface Rule {
  id: string;
  name: string;
  provider: string;
  category: Category;
  severity: Severity;
  /** Must contain a named group `s` (the secret). May contain `k` (the key name). */
  pattern: RegExp;
  /** Lowercase strings; the rule is skipped when none of them appear in the text. */
  keywords: string[];
  /** Minimum Shannon entropy (bits per char) for the secret. */
  minEntropy?: number;
  /** Return false to drop the match, or overrides for this match. */
  refine?: (secret: string, ctx: RuleContext) => Refined | false | void;
  /** Plain words: what someone can do with it. */
  what: string;
  /** Where to revoke or rotate it. */
  rotate?: string;
  /** Suggested environment variable name. */
  envName?: string;
  /** A fake example that shows the shape (built at runtime, never a real key). */
  shape: string;
}

export interface Hit {
  ruleId: string;
  name: string;
  provider: string;
  category: Category;
  severity: Severity;
  secret: string;
  line: number;
  col: number;
  snippet: string;
  note?: string;
  publicByDesign?: boolean;
  envName?: string;
  keyName?: string;
  rotate?: string;
}

export type Where = "file" | "history" | "live";

export interface CommitInfo {
  sha: string;
  message: string;
  date?: string;
  author?: string;
}

export interface Occurrence {
  where: Where;
  path: string;
  line: number;
  col: number;
  snippet: string;
  /** For history: the commit that added or removed it. */
  commit?: CommitInfo;
  change?: "added" | "removed" | "present";
  /** For live scans: the URL the secret was served from. */
  url?: string;
  /** The file is listed in .gitignore (so it would not be pushed). */
  ignored?: boolean;
}

export interface Issue {
  /** Stable id: hash of rule + secret. */
  key: string;
  ruleId: string;
  name: string;
  provider: string;
  category: Category;
  severity: Severity;
  /** Redacted preview, safe to show and export. */
  preview: string;
  /** Length of the secret, for the preview. */
  length: number;
  /** The raw secret. Only ever held in the browser of the person scanning. Never exported or sent. */
  secret?: string;
  occurrences: Occurrence[];
  inCurrent: boolean;
  inHistory: boolean;
  /** Present in history but no longer in the current files: "deleted, still leaked". */
  historyOnly: boolean;
  onLive: boolean;
  /** Every current occurrence is in a git-ignored file. */
  onlyIgnored: boolean;
  publicByDesign: boolean;
  /** Ships to the browser (client code, NEXT_PUBLIC_/VITE_ vars, live bundles). */
  clientSide: boolean;
  note?: string;
  envName: string;
  what: string;
  rotate?: string;
}

export type Verdict = "block" | "check" | "clear";

export interface ScanStats {
  files: number;
  bytes: number;
  commits: number;
  blobs: number;
  skipped: number;
  scripts: number;
  ms: number;
}

export interface Report {
  source: "folder" | "repo" | "site" | "paste" | "demo";
  target: string;
  issues: Issue[];
  verdict: Verdict;
  stats: ScanStats;
  /** Plain-language notes about what was checked or could not be checked. */
  notes: string[];
  /** Project-level fixes found during the scan. */
  project: {
    envFilesTracked: string[];
    gitignoreMissing: string[];
    hasGitignore: boolean;
    historyScanned: boolean;
    isPublic?: boolean;
    envNames: string[];
  };
  createdAt: string;
}
