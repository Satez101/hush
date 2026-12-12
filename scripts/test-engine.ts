// Engine checks: the demo must produce the expected findings, and ordinary code
// (React, Next, this repo) must produce no real problems.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isProblem } from "../src/engine/collect.ts";
import { scanDemo } from "../src/engine/sources/demo.ts";
import { markdownReport, oxcodePrompt, envExample, gitignorePatch, replacementsFile } from "../src/engine/fixes.ts";
import { scanText } from "../src/engine/scan.ts";
import { parsePatch } from "../src/engine/sources/github.ts";

let failed = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`);
  if (!cond) failed++;
};

const report = await scanDemo(() => {});
const by = (name: string) => report.issues.find((i) => i.name === name);
for (const i of report.issues) console.log(`  · ${i.severity.padEnd(8)} ${i.name.padEnd(34)} ${i.preview.padEnd(30)} cur=${i.inCurrent} hist=${i.inHistory} histOnly=${i.historyOnly} client=${i.clientSide} public=${i.publicByDesign} occ=${i.occurrences.length}`);
ok(report.verdict === "block", "demo verdict is block");
ok(!!by("OpenAI API key") && by("OpenAI API key")!.inCurrent, "OpenAI key found (still in tracked .env)");
ok(!!by("Gemini API key") && by("Gemini API key")!.clientSide && by("Gemini API key")!.severity === "critical", "Gemini key in client code is critical + client-side");
ok(!!by("Firebase web config key") && by("Firebase web config key")!.publicByDesign, "Firebase key is public by design");
ok(!!by("Supabase service_role key") && by("Supabase service_role key")!.severity === "critical", "Supabase service_role decoded from JWT");
ok(!!by("Supabase anon key") && by("Supabase anon key")!.publicByDesign, "Supabase anon key is public by design");
ok(!!by("Razorpay key secret"), "Razorpay secret found");
ok(!!by("Razorpay key ID") && by("Razorpay key ID")!.publicByDesign, "Razorpay key id is public by design");
ok(!!by("MongoDB connection string"), "MongoDB URI found");
ok(!!by("Telegram bot token"), "Telegram token found");
ok(!!report.issues.find((i) => i.ruleId === "file-env"), ".env file flagged");
ok(report.project.gitignoreMissing.includes(".env"), ".gitignore gap for .env");
const md = markdownReport(report);
ok(!report.issues.some((i) => i.secret && md.includes(i.secret)), "markdown report contains no raw secret");
const ox = oxcodePrompt(report);
ok(!report.issues.some((i) => i.secret && ox.includes(i.secret)), "OxCode prompt contains no raw secret");
ok(ox.includes("src/app/page.tsx"), "OxCode prompt names the file");
ok(envExample(report).includes("OPENAI_API_KEY="), ".env.example lists OPENAI_API_KEY");
ok(gitignorePatch(report).includes(".env"), ".gitignore patch");
ok(replacementsFile(report.issues).split("\n").filter(Boolean).length >= 4, "replacements file has entries");

// History-only: a key that was deleted from current files.
const histOnly = report.issues.filter((i) => i.historyOnly);
console.log("  history-only:", histOnly.map((i) => i.name));
ok(histOnly.some((i) => i.name === "GitHub token"), "deleted GitHub token is history-only");

// Patch parser
const patch = `From abc Mon Sep 17 00:00:00 2001\nSubject: [PATCH] x\n---\ndiff --git a/src/a.ts b/src/a.ts\nindex 1..2 100644\n--- a/src/a.ts\n+++ b/src/a.ts\n@@ -3,2 +10,3 @@ ctx\n const a = 1;\n-const old = 2;\n+const k = 3;\n+const j = 4;\n`;
const pf = parsePatch(patch);
ok(pf.length === 1 && pf[0].addedLines.join() === "11,12" && pf[0].removedLines.join() === "4", "patch parser line numbers");

// False positives on ordinary code
let fp = 0;
let scanned = 0;
const walk = (dir: string, depth = 0) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { if (depth < 6) walk(p, depth + 1); continue; }
    if (!/\.(m?js|ts|tsx|json)$/.test(name) || st.size > 1_500_000) continue;
    if (/sources[\\/]demo\.ts$|test-engine\.ts$/.test(p)) continue;
    scanned++;
    for (const h of scanText(readFileSync(p, "utf8"), p.replace(/\\/g, "/")).hits) {
      if (h.severity === "info" || h.publicByDesign) continue;
      fp++;
      if (fp <= 25) console.log(`  fp? ${h.severity} ${h.name} ${p}:${h.line} ${h.snippet.slice(0, 120)}`);
    }
  }
};
walk("src");
walk("node_modules/react");
walk("node_modules/react-dom/cjs");
walk("node_modules/next/dist/client");
walk("node_modules/next/dist/server/lib");
walk("node_modules/isomorphic-git");
console.log(`  scanned ${scanned} files of ordinary code, ${fp} possible false positives`);
ok(fp <= 5, "few false positives on ordinary code");
void isProblem;
console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
