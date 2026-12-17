// Hush as a guardrail for coding agents: a Claude Code PreToolUse hook.
// The MCP server lets an agent ask Hush. This hook makes the answer binding:
//
//   - The agent runs `git commit` or `git push` with a key staged  → blocked.
//   - The agent writes or edits a file and the new text holds a key → blocked,
//     unless the file is a git-ignored .env, which is exactly where keys belong.
//
// Exit code 2 blocks the tool call, and Claude Code shows the message (redacted) to the agent,
// so it fixes the problem itself: moves the value to .env and reads it from the environment.
//
// .claude/settings.json:
//   { "hooks": { "PreToolUse": [ { "matcher": "Bash|Write|Edit|MultiEdit",
//       "hooks": [ { "type": "command", "command": "node --experimental-strip-types --no-warnings /path/to/hush/scripts/agent-hook.ts" } ] } ] } }

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { isProblem } from "../src/engine/collect.ts";
import { isEnvFile } from "../src/engine/scan.ts";
import type { Report } from "../src/engine/types.ts";
import { checkText, formatReport, gitRoot, scanStaged } from "./lib.ts";

interface HookInput {
  tool_name?: string;
  tool_input?: {
    command?: string;
    file_path?: string;
    content?: string;
    new_string?: string;
    edits?: Array<{ new_string?: string }>;
  };
  cwd?: string;
}

function block(report: Report, why: string): never {
  process.stderr.write(`Hush blocked this: ${why}\n\n${formatReport(report, { forAgent: true })}\n`);
  process.exit(2);
}

/** The nearest folder that exists (the agent may be creating new folders). */
function existingDir(file: string): string {
  let d = dirname(file);
  while (!existsSync(d) && dirname(d) !== d) d = dirname(d);
  return d;
}

function ignoredByGit(file: string): boolean {
  try {
    execFileSync("git", ["check-ignore", "-q", file], { cwd: existingDir(file), stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

let input: HookInput;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0); // not our input; never break the agent
}
const cwd = input.cwd ?? process.cwd();
const tool = input.tool_name ?? "";
const ti = input.tool_input ?? {};

try {
  if (tool === "Bash" && ti.command) {
    // Only commits and pushes; everything else passes straight through.
    if (/\bgit\b[^|;&]*\b(commit|push)\b/.test(ti.command)) {
      const r = scanStaged(cwd);
      if (r.issues.some(isProblem)) block(r, "the staged changes contain secrets, so this commit would put them in git history for good.");
    }
  } else if ((tool === "Write" || tool === "Edit" || tool === "MultiEdit") && ti.file_path) {
    const file = isAbsolute(ti.file_path) ? ti.file_path : resolve(cwd, ti.file_path);
    const text = tool === "Write" ? ti.content ?? "" : tool === "Edit" ? ti.new_string ?? "" : (ti.edits ?? []).map((e) => e.new_string ?? "").join("\n");
    let rel = file;
    try {
      rel = relative(gitRoot(existingDir(file)), file).replace(/\\/g, "/");
    } catch {
      /* not in a git repo: use the path as given */
    }
    // Keys belong in a git-ignored .env. That write is the fix, not the leak.
    if (isEnvFile(rel) && ignoredByGit(file)) process.exit(0);
    const r = checkText(text, rel);
    if (r.issues.some(isProblem)) {
      block(
        r,
        isEnvFile(rel)
          ? `${rel} is not in .gitignore, so these keys would be committed. Add it to .gitignore first.`
          : `this would write a secret into ${rel}. Put the value in .env (git-ignored) and read it from the environment instead.`,
      );
    }
  }
} catch (e) {
  // A scanner error must never stop the agent's work.
  process.stderr.write(`hush hook: ${(e as Error).message}\n`);
}
process.exit(0);
