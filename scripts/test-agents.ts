// Tests for the AI-agent features: MCP config rules, the staged scan and the MCP server.
// Fake keys are built at runtime, so this file contains no complete key.

import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isProblem } from "../src/engine/collect.ts";
import { scanStagedDiff } from "../src/engine/sources/staged.ts";
import { checkText } from "./lib.ts";

let failed = 0;
const ok = (cond: unknown, name: string) => {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) failed++;
};
const rnd = (n: number) => Array.from({ length: n }, (_, i) => "aZ3kP9qW7xR2mN5tB8vC4"[(i * 5 + n) % 21]).join("");
const gh = ["gh", "p_", rnd(36)].join("");
const lin = ["lin", "api", rnd(40)].join("_");
const custom = "q" + rnd(30) + "Z";

const mcp = `{ "mcpServers": {
  "github": { "command": "npx", "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "${gh}" } },
  "linear": { "url": "https://mcp.linear.app/mcp", "headers": { "Authorization": "Bearer ${lin}" } },
  "internal": { "command": "node", "env": { "INTERNAL_API_TOKEN": "${custom}", "LOG_LEVEL": "debugging-verbose" } },
  "supabase": { "command": "npx", "env": { "SUPABASE_ACCESS_TOKEN": "\${SUPABASE_ACCESS_TOKEN}", "OTHER_TOKEN": "\${env:OTHER_TOKEN}" } }
} }`;

const r = checkText(mcp, ".mcp.json");
const names = r.issues.map((i) => i.name);
ok(names.includes("GitHub token"), "GitHub token in .mcp.json env block");
ok(names.includes("Linear API key"), "Linear key in .mcp.json headers");
ok(r.issues.some((i) => i.ruleId === "mcp-config-secret" && i.envName === "INTERNAL_API_TOKEN"), "unknown token in MCP env block, named after its key");
ok(r.issues.filter(isProblem).length === 3, "env-var references (${VAR}, ${env:VAR}) and non-secret values are not flagged");
ok(r.issues.every((i) => i.note?.includes("MCP") || i.note?.includes("mcp")), "every MCP finding says it came from an agent config");
ok(checkText(mcp, ".cursor/mcp.json").issues.filter(isProblem).length === 3, ".cursor/mcp.json is read the same way");
ok(checkText(`{"env": {"INTERNAL_API_TOKEN": "${custom}"}}`, "package.json").issues.every((i) => i.ruleId !== "mcp-config-secret"), "MCP rule only applies to agent config files");
ok(checkText("{}", ".claude/settings.local.json").issues.some((i) => i.ruleId === "file-ai-personal"), "personal agent settings file flagged");
ok(checkText(`fetch(u, { headers: { Authorization: "Bearer ${custom}" } })`, "src/api.ts").issues.some((i) => i.ruleId === "auth-header"), "hard-coded Authorization header in code");
ok(checkText(`headers: { Authorization: "Bearer YOUR_TOKEN_HERE" }`, "src/api.ts").issues.length === 0, "placeholder Authorization header ignored");

const diff = `diff --git a/.mcp.json b/.mcp.json
new file mode 100644
--- /dev/null
+++ b/.mcp.json
@@ -0,0 +1,3 @@
+{ "mcpServers": { "github": { "env": {
+  "GITHUB_PERSONAL_ACCESS_TOKEN": "${gh}" } } } }
diff --git a/test/fixture.js b/test/fixture.js
--- a/test/fixture.js
+++ b/test/fixture.js
@@ -4,0 +5 @@
+const key = "${lin}"; // hush:allow
`;
const s = scanStagedDiff(diff);
ok(s.verdict === "block" && s.issues.some((i) => i.name === "GitHub token" && i.occurrences[0].line === 2), "staged diff: token found with the right line");
ok(!s.issues.some((i) => i.name === "Linear API key"), "staged diff: hush:allow line skipped");

// The MCP server, spoken to over stdio like an agent would.
const dir = mkdtempSync(join(tmpdir(), "hush-mcp-"));
try {
  mkdirSync(join(dir, ".cursor"));
  writeFileSync(join(dir, ".cursor/mcp.json"), mcp);
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  const lines = [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
    { jsonrpc: "2.0", method: "notifications/initialized" },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "hush_check_staged", arguments: { repo_path: dir } } },
    { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "hush_check_content", arguments: { content: "const a = 1;", file_path: "src/a.ts" } } },
    { jsonrpc: "2.0", id: 5, method: "nope" },
  ];
  const out = await new Promise<string>((res, rej) => {
    const p = spawn(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "mcp.ts")]);
    let buf = "";
    p.stdout.on("data", (d) => {
      buf += d;
      if (buf.split("\n").filter(Boolean).length >= 5) p.kill();
    });
    p.on("close", () => res(buf));
    p.on("error", rej);
    p.stdin.write(lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
    setTimeout(() => p.kill(), 15000);
  });
  const msgs = out.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const by = (id: number) => msgs.find((m) => m.id === id);
  ok(by(1)?.result?.serverInfo?.name === "hush" && by(1)?.result?.capabilities?.tools, "MCP initialize");
  ok(by(2)?.result?.tools?.length === 3, "MCP lists 3 tools");
  ok(by(3)?.result?.structuredContent?.verdict === "block" && by(3)?.result?.structuredContent?.problems === 3, "MCP hush_check_staged blocks the leaky commit");
  ok(by(4)?.result?.structuredContent?.verdict === "clear", "MCP hush_check_content passes clean code");
  ok(by(5)?.error?.code === -32601, "MCP unknown method error");
  ok(![gh, lin, custom].some((k) => out.includes(k)), "MCP output never contains a secret value");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// The Claude Code guardrail hook.
{
  const hdir = mkdtempSync(join(tmpdir(), "hush-hook-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: hdir });
    writeFileSync(join(hdir, ".gitignore"), ".env\n");
    const hook = (input: unknown) => {
      try {
        execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", join(import.meta.dirname, "agent-hook.ts")], { input: JSON.stringify(input), stdio: ["pipe", "pipe", "pipe"] });
        return { code: 0, err: "" };
      } catch (e) {
        const x = e as { status: number; stderr: Buffer };
        return { code: x.status, err: String(x.stderr) };
      }
    };
    const w = hook({ tool_name: "Write", cwd: hdir, tool_input: { file_path: join(hdir, "src/new/gh.ts"), content: `const t = "${gh}";` } });
    ok(w.code === 2 && w.err.includes("src/new/gh.ts"), "hook blocks an agent writing a key into code");
    ok(!w.err.includes(gh), "hook message never contains the secret");
    ok(hook({ tool_name: "Write", cwd: hdir, tool_input: { file_path: join(hdir, ".env"), content: `GITHUB_TOKEN=${gh}` } }).code === 0, "hook allows the key in a git-ignored .env");
    ok(hook({ tool_name: "Write", cwd: hdir, tool_input: { file_path: join(hdir, ".env.local"), content: `GITHUB_TOKEN=${gh}` } }).code === 2, "hook blocks a .env that is not git-ignored");
    ok(hook({ tool_name: "Edit", cwd: hdir, tool_input: { file_path: join(hdir, "a.ts"), old_string: "x", new_string: "const t = process.env.GITHUB_TOKEN;" } }).code === 0, "hook allows reading from the environment");
    writeFileSync(join(hdir, "leak.ts"), `const t = "${gh}";\n`);
    execFileSync("git", ["add", "leak.ts"], { cwd: hdir });
    ok(hook({ tool_name: "Bash", cwd: hdir, tool_input: { command: "git commit -m wip" } }).code === 2, "hook blocks git commit with a staged key");
    ok(hook({ tool_name: "Bash", cwd: hdir, tool_input: { command: "npm test" } }).code === 0, "hook ignores other commands");
  } finally {
    rmSync(hdir, { recursive: true, force: true });
  }
}

// One-click examples: each shows a different arm of Hush.
{
  const { examples } = await import("../src/engine/sources/examples.ts");
  const { scanPaste } = await import("../src/engine/sources/demo.ts");
  const want: Record<string, string> = { vibe: "block", mcp: "block", razorpay: "block", flask: "block", firebase: "check" };
  for (const e of examples()) {
    const r = await scanPaste(e.text, e.path);
    ok(r.verdict === want[e.id], `example "${e.label}" gives ${want[e.id]}`);
  }
  const vibe = await scanPaste(examples()[0].text, examples()[0].path);
  ok(vibe.issues.every((i) => i.clientSide), "vibe-coded example flags keys that ship to browsers");
}

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
