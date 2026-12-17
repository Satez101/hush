// Hush as an MCP server, so AI coding agents (Claude Code, Cursor, VS Code,
// OxCode, Windsurf...) can check their own work for leaked keys.
//
//   claude mcp add hush -- node --experimental-strip-types --no-warnings /path/to/hush/scripts/mcp.ts
//
// Speaks MCP over stdio (newline-delimited JSON-RPC 2.0). No network, no dependencies
// beyond the Hush engine. Results are redacted: no secret value ever reaches the agent.

import { createInterface } from "node:readline";
import { isProblem } from "../src/engine/collect.ts";
import type { Report } from "../src/engine/types.ts";
import { checkText, formatReport, scanPath, scanStaged } from "./lib.ts";

const VERSION = "0.2.0";

const TOOLS = [
  {
    name: "hush_check_staged",
    title: "Check staged changes for secrets",
    description:
      "Scan the changes staged for the next git commit (git diff --cached) for API keys, tokens and passwords. Call this before every git commit you make. If it reports problems, do not commit: move the values into environment variables first.",
    inputSchema: {
      type: "object",
      properties: { repo_path: { type: "string", description: "Path inside the git repository. Defaults to the current directory." } },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "hush_scan_project",
    title: "Scan a project and its git history",
    description:
      "Scan a project folder and every commit in its git history for leaked secrets, including keys that were deleted but are still in history. Call this before making a repository public, before pushing a new repository, or when the user asks whether their project is safe to share.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Project folder. Defaults to the current directory." },
        include_history: { type: "boolean", description: "Also scan every commit on every branch. Default true." },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "hush_check_content",
    title: "Check content before writing it",
    description:
      "Check text you are about to write into a file (code, config, .mcp.json, docs) for secrets. Use it when you are about to paste a key or token the user gave you into a file. Pass the target file path so Hush knows whether it is a .env, client-side code or an AI config.",
    inputSchema: {
      type: "object",
      properties: {
        content: { type: "string", description: "The text to check." },
        file_path: { type: "string", description: "The file it will be written to, e.g. src/lib/ai.ts or .mcp.json." },
      },
      required: ["content"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

type Json = Record<string, unknown>;

function summary(r: Report) {
  const problems = r.issues.filter(isProblem);
  return {
    verdict: r.verdict,
    problems: problems.length,
    findings: r.issues.map((i) => ({
      name: i.name,
      severity: i.severity,
      preview: i.preview,
      fingerprint: i.key,
      problem: isProblem(i),
      in_history: i.inHistory,
      deleted_but_in_history: i.historyOnly,
      env_name: i.envName,
      revoke_at: i.rotate,
      locations: i.occurrences.slice(0, 5).map((o) => ({ path: o.path, line: o.line, commit: o.commit?.sha.slice(0, 7) })),
    })),
  };
}

async function callTool(name: string, args: Json): Promise<Json> {
  let report: Report;
  if (name === "hush_check_staged") report = scanStaged(String(args.repo_path ?? process.cwd()));
  else if (name === "hush_scan_project") report = await scanPath(String(args.path ?? process.cwd()), args.include_history !== false);
  else if (name === "hush_check_content") {
    if (typeof args.content !== "string") throw new Error("content is required");
    report = checkText(args.content, String(args.file_path ?? "snippet.txt"));
  } else throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
  return {
    content: [{ type: "text", text: formatReport(report, { forAgent: true }) }],
    structuredContent: summary(report),
    isError: false,
  };
}

function send(msg: Json) {
  process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...msg }) + "\n");
}

async function handle(msg: Json) {
  const id = msg.id as string | number | undefined;
  const method = msg.method as string | undefined;
  const params = (msg.params ?? {}) as Json;
  if (id === undefined || id === null) return; // notifications need no answer
  try {
    switch (method) {
      case "initialize":
        return send({
          id,
          result: {
            protocolVersion: typeof params.protocolVersion === "string" ? params.protocolVersion : "2025-06-18",
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "hush", title: "Hush secret scanner", version: VERSION },
            instructions:
              "Hush finds leaked API keys, tokens and passwords. Call hush_check_staged before every commit and hush_scan_project before making a repository public. Never repeat secret values back to the user.",
          },
        });
      case "ping":
        return send({ id, result: {} });
      case "tools/list":
        return send({ id, result: { tools: TOOLS } });
      case "tools/call":
        try {
          return send({ id, result: await callTool(String(params.name), (params.arguments ?? {}) as Json) });
        } catch (e) {
          const err = e as Error & { code?: number };
          if (err.code) throw err;
          return send({ id, result: { content: [{ type: "text", text: `Hush could not run: ${err.message}` }], isError: true } });
        }
      default:
        return send({ id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (e) {
    const err = e as Error & { code?: number };
    send({ id, error: { code: err.code ?? -32603, message: err.message } });
  }
}

const rl = createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (!line.trim()) return;
  let msg: Json;
  try {
    msg = JSON.parse(line);
  } catch {
    return send({ id: null, error: { code: -32700, message: "Parse error" } });
  }
  void handle(msg);
});
