// Run the Hush engine on a folder from the command line:
//   npm run scan -- path/to/project
// Same engine as the website (including git history if the folder has .git).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { isProblem } from "../src/engine/collect.ts";
import { scanFolder, type VFile } from "../src/engine/sources/folder.ts";

const root = resolve(process.argv[2] ?? ".");
const SKIP = /^(node_modules|\.next|\.vercel|\.turbo|dist|build|coverage)$/;
const files: VFile[] = [];
const walk = (d: string) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (!SKIP.test(n)) walk(p);
    } else {
      files.push({ path: relative(root, p).replace(/\\/g, "/"), size: st.size, read: async () => new Uint8Array(readFileSync(p)) });
    }
  }
};
walk(root);
const report = await scanFolder(files, () => {});
const label = { block: "DO NOT MAKE PUBLIC YET", check: "CHECK THESE FIRST", clear: "NOTHING FOUND" }[report.verdict];
console.log(`\nhush · ${root}\n${label}  (${report.stats.files} files, ${report.stats.commits} commits, ${report.stats.ms} ms)\n`);
for (const i of report.issues) {
  const tag = i.onlyIgnored ? "safe" : i.publicByDesign ? "public" : i.severity;
  const where = i.occurrences.slice(0, 3).map((o) => `${o.path}${o.line ? ":" + o.line : ""}${o.commit ? " @" + o.commit.sha.slice(0, 7) : ""}`).join(", ");
  console.log(`  ${tag.padEnd(9)} ${i.name.padEnd(30)} ${i.preview.padEnd(26)} ${where}`);
}
for (const n of report.notes) console.log(`  note: ${n}`);
process.exit(report.issues.some(isProblem) ? 1 : 0);
