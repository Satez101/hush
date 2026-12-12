// Everything Hush writes for you: fix steps per issue, a .gitignore patch,
// a .env.example, a history-rewrite file and a ready prompt for the OxCode agent.

import ignore from "ignore";
import { isProblem } from "./collect.ts";
import type { Issue, Report } from "./types.ts";

export const GITIGNORE_BLOCK: Array<{ line: string; probe: string }> = [
  { line: ".env", probe: ".env" },
  { line: ".env.*", probe: ".env.production" },
  { line: "!.env.example", probe: "" },
  { line: "*.pem", probe: "keys/server.pem" },
  { line: "*.key", probe: "keys/server.key" },
  { line: "*service-account*.json", probe: "config/service-account.json" },
  { line: "*firebase-adminsdk*.json", probe: "app-firebase-adminsdk-1a2b3.json" },
];

/** Which recommended lines are missing from a .gitignore. */
export function gitignoreGaps(text: string | undefined): string[] {
  const ig = ignore().add(text ?? "");
  const missing = GITIGNORE_BLOCK.filter((b) => b.probe && !ig.ignores(b.probe)).map((b) => b.line);
  if (missing.some((l) => l.startsWith(".env")) && !(text ?? "").includes("!.env.example")) missing.push("!.env.example");
  return missing;
}

export function gitignorePatch(report: Report): string {
  const lines = report.project.hasGitignore ? report.project.gitignoreMissing : GITIGNORE_BLOCK.map((b) => b.line);
  if (!lines.length) return "";
  return ["", "# Secrets: never commit these (added by Hush)", ...lines].join("\n") + "\n";
}

export function envExample(report: Report): string {
  const names = new Set<string>(report.project.envNames);
  for (const i of report.issues) if (isProblem(i) && i.envName && i.category !== "Files") names.add(i.envName);
  if (!names.size) return "";
  const sorted = [...names].filter((n) => /^[A-Z][A-Z0-9_]*$/.test(n)).sort();
  return ["# Copy this file to .env and fill in your own values.", "# Commit this file. Never commit .env.", ...sorted.map((n) => `${n}=`)].join("\n") + "\n";
}

export function codeFor(path: string, env: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (["js", "jsx", "ts", "tsx", "mjs", "cjs", "vue", "svelte", "astro"].includes(ext)) return `process.env.${env}`;
  if (ext === "py") return `os.environ["${env}"]`;
  if (ext === "go") return `os.Getenv("${env}")`;
  if (ext === "rb") return `ENV["${env}"]`;
  if (ext === "php") return `getenv('${env}')`;
  if (["java", "kt", "kts"].includes(ext)) return `System.getenv("${env}")`;
  if (ext === "dart") return `String.fromEnvironment('${env}')`;
  if (ext === "cs") return `Environment.GetEnvironmentVariable("${env}")`;
  if (ext === "rs") return `std::env::var("${env}")`;
  return `$${env}`;
}

export interface Step {
  title: string;
  body: string;
  link?: { href: string; label: string };
  code?: string;
}

export function stepsFor(issue: Issue, report: Report): Step[] {
  const steps: Step[] = [];
  const firstFile = issue.occurrences.find((o) => o.where === "file")?.path ?? issue.occurrences[0]?.path ?? "";
  const added = issue.occurrences.filter((o) => o.where === "history" && o.change === "added").pop();
  const short = (sha?: string) => (sha ? sha.slice(0, 7) : "");

  if (issue.onlyIgnored) {
    return [{ title: "Nothing to fix", body: `It lives only in ${firstFile}, which your .gitignore keeps out of git. That is exactly right. Never paste that file into a chat, a screenshot or an issue.` }];
  }

  if (issue.category === "Files") {
    if (issue.ruleId === "file-env") {
      steps.push({ title: "Stop tracking the file", body: "Remove it from git but keep it on your laptop.", code: `git rm --cached "${issue.preview}"` });
      steps.push({ title: "Ignore it from now on", body: "Add the .gitignore lines from the fix kit, then commit." });
      steps.push({ title: "Rotate what was inside", body: "Every key in that file has been in your commits. The findings below list each one with its revoke link." });
    } else {
      steps.push({ title: "Revoke the credential", body: "Delete this key in the service that issued it and create a new one. Treat the old one as public." });
      steps.push({ title: "Take the file out of git", body: "Keep it outside the project folder, or load it from an environment variable.", code: `git rm --cached "${issue.preview}"` });
    }
    if (issue.inHistory) steps.push({ title: "Clean the history", body: "The file is in old commits too. After revoking, remove it from every commit.", code: `git filter-repo --path "${issue.preview}" --invert-paths` });
    return steps;
  }

  if (issue.publicByDesign) {
    steps.push({ title: "This one is meant to be public", body: issue.note ?? issue.what });
    if (issue.rotate) steps.push({ title: "Lock it down", body: "Open the provider's settings and check the restrictions.", link: { href: issue.rotate, label: `Open ${issue.provider}` } });
    return steps;
  }

  steps.push({
    title: "Revoke it and make a new one",
    body: issue.historyOnly
      ? `You already deleted it, but commit ${short(added?.commit?.sha)} still has it. Anyone can open old commits. Revoking is the only real fix.`
      : issue.onLive
        ? "It is being served to every visitor of your site right now. Revoke it first, then fix the code."
        : "Do this before anything else. Deleting the line does not un-leak a key that was ever pushed.",
    link: issue.rotate ? { href: issue.rotate, label: `Revoke on ${issue.provider}` } : undefined,
  });

  if (!issue.historyOnly) {
    steps.push({
      title: "Read it from the environment",
      body: `Put the new key in .env as ${issue.envName}=… and replace the value in ${firstFile} with:`,
      code: codeFor(firstFile, issue.envName),
    });
  }

  if (issue.clientSide) {
    steps.push({
      title: "Move the call to your server",
      body: "This code runs in the browser. Anything the browser downloads is public, even if it came from .env (NEXT_PUBLIC_ and VITE_ variables are bundled into the page). Call the API from a server route or serverless function and have the page call that.",
    });
  }

  if (issue.inHistory || (report.project.historyScanned && issue.inCurrent)) {
    steps.push({
      title: "Clean the history (after revoking)",
      body: "Optional once the key is dead, but it keeps scanners and recruiters from finding it. The fix kit has the replacement file and the exact commands.",
    });
  }

  if (issue.onLive) {
    steps.push({ title: "Redeploy", body: "Ship the fixed build. Old JavaScript files can stay cached on the CDN for a while, which is one more reason the old key has to be revoked." });
  }
  return steps;
}

/** The replacements file for `git filter-repo --replace-text`. Contains raw secrets: generated in the browser only. */
export function replacementsFile(issues: Issue[]): string {
  const lines = issues
    .filter((i) => i.secret && isProblem(i) && i.category !== "Files" && i.ruleId !== "private-key")
    .map((i) => `${i.secret}==>***REMOVED-BY-HUSH***`);
  return lines.length ? lines.join("\n") + "\n" : "";
}

export function historyCommands(report: Report): string {
  const files = report.issues.filter((i) => i.category === "Files" && i.inHistory && isProblem(i)).map((i) => i.preview);
  const pk = report.issues.filter((i) => i.ruleId === "private-key" && i.inHistory).flatMap((i) => i.occurrences.map((o) => o.path));
  const paths = [...new Set([...files, ...pk])];
  const cmds = [
    "# 1. Revoke every key first. Rewriting history does not un-leak anything.",
    "# 2. Work on a fresh clone so you can't lose work.",
    "pip install git-filter-repo",
    "git clone --mirror <your-repo-url> repo.git && cd repo.git",
  ];
  if (replacementsFile(report.issues)) cmds.push("git filter-repo --replace-text ../hush-replacements.txt");
  for (const p of paths) cmds.push(`git filter-repo --path "${p}" --invert-paths --force`);
  cmds.push("git push --force --mirror", "# 3. Ask your teammates to re-clone. Old forks and clones still have the old history.");
  return cmds.join("\n");
}

/** A prompt for the OxCode agent. It names files and lines, never the secret values. */
export function oxcodePrompt(report: Report): string {
  const problems = report.issues.filter(isProblem);
  if (!problems.length) return "";
  const lines: string[] = [
    "# Security fix plan from Hush",
    "",
    "Fix these hard-coded secrets in this project. Never print, log or echo any secret value.",
    "The keys have already been revoked (or will be), so do not try to call or test them.",
    "",
  ];
  let n = 1;
  for (const i of problems) {
    const cur = i.occurrences.filter((o) => o.where === "file");
    if (i.category === "Files") {
      if (cur.length || i.inCurrent) lines.push(`${n++}. \`${i.preview}\` is tracked by git. Run \`git rm --cached "${i.preview}"\` (keep the local file) and make sure .gitignore covers it.`);
      continue;
    }
    if (!cur.length) continue;
    const where = cur.map((o) => `\`${o.path}\` line ${o.line}`).join(", ");
    lines.push(`${n++}. ${i.name} hard-coded in ${where}. Replace the value with \`${codeFor(cur[0].path, i.envName)}\` and add \`${i.envName}=\` to .env.example.`);
    if (i.clientSide) lines.push(`   This code runs in the browser. Move the call that uses ${i.envName} into a server route and call that route from the client instead.`);
  }
  const gi = gitignorePatch(report).trim();
  if (gi) lines.push(`${n++}. Add these lines to .gitignore:`, "```", gi, "```");
  lines.push(`${n++}. Create or update .env.example with every variable name the code reads, with empty values.`);
  lines.push("", "Then run the build and the tests, and show me the diff before committing.");
  return lines.join("\n") + "\n";
}

const SEV_LABEL = { critical: "Critical", high: "High", medium: "Check", info: "Info" } as const;

/** A shareable Markdown report. Redacted: no secret values. */
export function markdownReport(report: Report): string {
  const v = { block: "Do not make this public yet", check: "Check these before you go public", clear: "Nothing found" }[report.verdict];
  const out = [
    `# Hush report: ${report.target}`,
    "",
    `**${v}.** ${report.issues.filter(isProblem).length} problems, ${report.issues.length} findings in total.`,
    "",
    `Scanned ${report.stats.files} files${report.stats.commits ? `, ${report.stats.commits} commits` : ""}${report.stats.scripts ? `, ${report.stats.scripts} scripts` : ""} on ${new Date(report.createdAt).toUTCString()}.`,
    "",
  ];
  for (const i of report.issues) {
    out.push(`## ${SEV_LABEL[i.severity]}: ${i.name} (${i.provider})`, "");
    out.push(`- Value: \`${i.preview}\``);
    const states = [i.onLive && "served on the live site", i.inCurrent && "in the current files", i.historyOnly && "deleted, but still in git history", i.inHistory && !i.historyOnly && "in git history", i.onlyIgnored && "only in ignored files", i.publicByDesign && "public by design"].filter(Boolean);
    out.push(`- Status: ${states.join(", ")}`);
    for (const o of i.occurrences.slice(0, 8)) {
      const at = o.url ?? `${o.path}${o.line ? `:${o.line}` : ""}`;
      out.push(`- ${o.where === "history" ? `commit ${o.commit?.sha.slice(0, 7)} (${o.change})` : o.where}: \`${at}\``);
    }
    if (i.occurrences.length > 8) out.push(`- …and ${i.occurrences.length - 8} more places`);
    out.push("", i.note ?? i.what, "");
    for (const s of stepsFor(i, report)) out.push(`1. **${s.title}.** ${s.body}${s.code ? `\n   \`${s.code}\`` : ""}${s.link ? `\n   ${s.link.href}` : ""}`);
    out.push("");
  }
  if (report.notes.length) out.push("## Notes", "", ...report.notes.map((n) => `- ${n}`), "");
  out.push("---", "Made with Hush. Secret values are never included in this report.");
  return out.join("\n");
}
