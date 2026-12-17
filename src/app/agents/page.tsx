import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";

export const metadata: Metadata = {
  title: "For AI agents",
  description: "Hush as an MCP server and a Claude Code guardrail: coding agents check their own commits, files and MCP configs for leaked keys, and cannot commit one.",
};

const ADD_CLAUDE = "claude mcp add hush -- node --experimental-strip-types --no-warnings /path/to/hush/scripts/mcp.ts";

const MCP_JSON = `{
  "mcpServers": {
    "hush": {
      "command": "node",
      "args": ["--experimental-strip-types", "--no-warnings", "/path/to/hush/scripts/mcp.ts"]
    }
  }
}`;

const AGENTS_MD = `## Secrets
- Call hush_check_staged before every git commit. If it reports problems, do not commit.
- Call hush_scan_project before making a repository public.
- Never write an API key into a file. Use an environment variable and add its name to .env.example.`;

const HOOK_JSON = `{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Bash|Write|Edit|MultiEdit",
        "hooks": [
          { "type": "command", "command": "node --experimental-strip-types --no-warnings /path/to/hush/scripts/agent-hook.ts" }
        ]
      }
    ]
  }
}`;

const BLOCKED = `● Write(src/lib/github.ts)
  ⎿  Hush blocked this: this would write a secret into src/lib/github.ts.
     Put the value in .env (git-ignored) and read it from the environment instead.

     [critical] GitHub token ghp_pL••••••••j37H
       at src/lib/github.ts:1

● Write(.env)                         ✓ allowed: .env is git-ignored
● Update(src/lib/github.ts)           ✓ process.env.GITHUB_TOKEN`;

const BAD = `{
  "mcpServers": {
    "github": {
      "command": "npx",
      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_u8••••••••OL8d" }
    }
  }
}`;

const GOOD = `{
  "mcpServers": {
    "github": {
      "command": "npx",
      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "\${GITHUB_TOKEN}" }
    }
  }
}`;

const TOOLS = [
  {
    name: "hush_check_staged",
    when: "Before every commit",
    what: "Scans what is staged for the next commit. The key is caught before it ever enters git history, which is the only time deleting it is enough.",
  },
  {
    name: "hush_scan_project",
    when: "Before going public",
    what: "The whole folder plus every commit on every branch, including keys that were deleted but are still in history.",
  },
  {
    name: "hush_check_content",
    when: "Before writing a file",
    what: "Checks text the agent is about to save, for example a token the user pasted into the chat that is about to land in .mcp.json.",
  },
];

export default function Agents() {
  return (
    <div className="wrap">
      <header className="page-head">
        <span className="eyebrow">
          <span className="dot" /> Hush for AI agents · MCP
        </span>
        <h1 className="display">Your coding agent writes the code now. Let it check for keys too.</h1>
        <p className="lede">
          Agents paste the key you gave them into the file, commit with one command and never see the bill. Hush runs as an MCP server, so Claude Code, Cursor, VS Code, OxCode and any MCP client can check their own work before it leaves your laptop. Local, no network, and no secret value ever reaches the model.
        </p>
      </header>

      <section className="section" style={{ paddingTop: 0 }}>
        <span className="eyebrow">Three tools</span>
        <div className="agent-tools">
          {TOOLS.map((t) => (
            <div className="agent-tool" key={t.name}>
              <span className="play__when">{t.when}</span>
              <h3 className="mono">{t.name}</h3>
              <p>{t.what}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="play">
        <section className="play__step">
          <div className="play__n">1</div>
          <div>
            <span className="play__when">30 seconds</span>
            <h2>Add Hush to your agent.</h2>
            <p>Clone Hush and run <code className="inline">npm install</code> once. Then, in Claude Code:</p>
            <pre className="mono">{ADD_CLAUDE}</pre>
            <CopyButton text={ADD_CLAUDE} label="Copy command" />
            <p>Cursor, VS Code, Windsurf or any other MCP client: add this to its MCP config.</p>
            <pre className="mono">{MCP_JSON}</pre>
            <CopyButton text={MCP_JSON} label="Copy config" />
          </div>
        </section>

        <section className="play__step">
          <div className="play__n">2</div>
          <div>
            <span className="play__when">The guardrail</span>
            <h2>Make it a rule the agent cannot skip.</h2>
            <p>
              MCP lets the agent ask. The hook makes the answer binding. Add it to <code className="inline">.claude/settings.json</code> and Claude Code checks every file the agent writes and every <code className="inline">git commit</code> or <code className="inline">git push</code> it runs. A key headed for code or history is stopped, and the agent gets a redacted explanation so it fixes the problem itself. Writing the key into a git-ignored <code className="inline">.env</code> is allowed, because that is the fix.
            </p>
            <pre className="mono">{HOOK_JSON}</pre>
            <CopyButton text={HOOK_JSON} label="Copy hook" />
            <p>What the agent sees:</p>
            <pre className="mono">{BLOCKED}</pre>
          </div>
        </section>

        <section className="play__step">
          <div className="play__n">3</div>
          <div>
            <span className="play__when">Optional</span>
            <h2>Tell the agent when to call it.</h2>
            <p>
              Add this to <code className="inline">CLAUDE.md</code>, <code className="inline">AGENTS.md</code> or your Cursor rules. The tools also describe themselves, so most agents call them unprompted before a commit.
            </p>
            <pre className="mono">{AGENTS_MD}</pre>
            <CopyButton text={AGENTS_MD + "\n"} label="Copy rules" />
          </div>
        </section>

        <section className="play__step">
          <div className="play__n">4</div>
          <div>
            <span className="play__when">The new leak</span>
            <h2>Check your MCP configs, not just your code.</h2>
            <p>
              Teams commit <code className="inline">.mcp.json</code> and <code className="inline">.cursor/mcp.json</code> so everyone gets the same tools, and the GitHub, Notion or Linear token in the <code className="inline">env</code> or <code className="inline">headers</code> block goes with them, with all the access the agent had. Hush reads the configs of Claude Code, Cursor, VS Code, Windsurf, Cline, Gemini CLI, Kiro and Continue, and flags personal files like <code className="inline">.claude/settings.local.json</code> and Aider chat history.
            </p>
            <div className="agents-diff">
              <div>
                <span className="play__when">Leaks</span>
                <pre className="mono">{BAD}</pre>
              </div>
              <div>
                <span className="play__when">Safe to commit</span>
                <pre className="mono">{GOOD}</pre>
              </div>
            </div>
            <p>
              Claude Code expands <code className="inline">{"${VAR}"}</code> in <code className="inline">.mcp.json</code>; Cursor and VS Code use <code className="inline">{"${env:VAR}"}</code>. Already committed one? Follow the <Link href="/playbook">playbook</Link>: revoke first.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
