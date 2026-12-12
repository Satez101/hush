// End-to-end: build a real git repo with a key that was committed and then deleted,
// then run the browser folder scanner over it (including .git) from Node.
import { execSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { scanFolder, type VFile } from "../src/engine/sources/folder.ts";

const dir = mkdtempSync(join(tmpdir(), "hush-test-"));
const sh = (c: string) => execSync(c, { cwd: dir, stdio: "pipe" }).toString();
const key = ["sk", "ant", "api03", "x".repeat(0) + Array.from({ length: 90 }, (_, i) => "AbCdEfGhJkMnPqRsTuVwXyZ23456789"[(i * 7 + 3) % 31]).join("")].join("-");
const gh = "gh" + "p_" + Array.from({ length: 36 }, (_, i) => "aB3dE5gH7jK9mN2pQ4sT6vW8yZ"[(i * 5 + 1) % 26]).join("");
sh("git init -q -b main");
sh('git config user.email "t@example.com" && git config user.name "test"');
mkdirSync(join(dir, "src"));
writeFileSync(join(dir, "src/ai.ts"), `const anthropic = new Anthropic({ apiKey: "${key}" });\n`);
writeFileSync(join(dir, ".gitignore"), "node_modules\n.env\n");
writeFileSync(join(dir, ".env"), `GITHUB_TOKEN=${gh}\n`);
sh("git add -A && git commit -q -m first");
writeFileSync(join(dir, "src/ai.ts"), `const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });\n`);
sh("git add -A && git commit -q -m remove-key");
sh("git gc -q"); // force packfiles, the hard case

const files: VFile[] = [];
const walk = (d: string) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const rel = "proj/" + relative(dir, p).replace(/\\/g, "/");
      const bytes = new Uint8Array(readFileSync(p));
      files.push({ path: rel, size: bytes.length, read: async () => bytes });
    }
  }
};
walk(dir);
const report = await scanFolder(files, () => {});
for (const i of report.issues) console.log(`  · ${i.severity} ${i.name} histOnly=${i.historyOnly} ignored=${i.onlyIgnored} occ=${i.occurrences.map((o) => o.where + (o.commit ? "@" + o.commit.message : "")).join(",")}`);
console.log("  stats", report.stats, "history:", report.project.historyScanned, "notes:", report.notes);
const ant = report.issues.find((i) => i.name === "Anthropic API key");
const ghIssue = report.issues.find((i) => i.name === "GitHub token");
let fail = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "PASS" : "FAIL"}  ${m}`); if (!c) fail++; };
ok(report.project.historyScanned && report.stats.commits === 2, "read 2 commits from packed .git");
ok(!!ant && ant.historyOnly, "deleted Anthropic key found only in history");
ok(!!ghIssue && ghIssue.onlyIgnored, "key in ignored .env is marked safe");
ok(report.verdict === "block", "verdict block");
process.exit(fail ? 1 : 0);
