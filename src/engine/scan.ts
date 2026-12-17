// The core: find secrets in one piece of text.

import { AI_CONFIG, FILE_RULES, RULES } from "./rules.ts";
import type { Hit, Rule, RuleContext, Severity } from "./types.ts";
import { entropy, isPlaceholder, lineIndex, locate, MAX_FILE_BYTES, redactIn, toEnvName } from "./util.ts";

// Specific rules claim a span first; broad ones only get what is left.
const PRIORITY: Record<string, number> = { jwt: 1, "app-secret": 2, "auth-header": 2.5, "mcp-config-secret": 2.6, password: 3, "generic-secret": 4 };
const ORDERED: Rule[] = [...RULES].sort((a, b) => (PRIORITY[a.id] ?? 0) - (PRIORITY[b.id] ?? 0));
const COMPILED = new Map<string, RegExp>();
function compiled(rule: Rule): RegExp {
  let re = COMPILED.get(rule.id);
  if (!re) {
    const flags = rule.pattern.flags.includes("d") ? rule.pattern.flags : rule.pattern.flags + "d";
    re = new RegExp(rule.pattern.source, flags);
    COMPILED.set(rule.id, re);
  }
  re.lastIndex = 0;
  return re;
}

export const SEVERITY_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, info: 3 };

export function isEnvFile(path: string): boolean {
  return /(^|\/)\.env(\.[\w.-]+)?$/.test(path) || /(^|\/)[\w.-]*\.env$/.test(path);
}
export function isEnvExample(path: string): boolean {
  return /(^|\/)\.env\.(example|sample|template|defaults?|dist|schema)$/.test(path);
}

function snippetFor(lineText: string, colStart: number, secret: string): string {
  const start = Math.max(0, colStart - 60);
  const end = Math.min(lineText.length, colStart + secret.length + 50);
  let s = lineText.slice(start, end);
  s = redactIn(s, secret).replace(/\t/g, "  ");
  return (start > 0 ? "…" : "") + s.trim() + (end < lineText.length ? "…" : "");
}

export interface FileScan {
  hits: Hit[];
  /** Env var names this file defines or reads (for .env.example). */
  envNames: string[];
}

const ENV_READ = /(?:process\.env|import\.meta\.env)\.([A-Z][A-Z0-9_]{2,})|(?:process\.env|os\.environ|import\.meta\.env)\[["']([A-Z][A-Z0-9_]{2,})["']\]|(?:os\.getenv|os\.environ\.get|getenv|env)\(\s*["']([A-Z][A-Z0-9_]{2,})["']/g;
const SECRETY_NAME = /(KEY|SECRET|TOKEN|PASSWORD|PASSWD|PASS|PWD|PRIVATE|CREDENTIAL|SALT|DSN|AUTH)/;

/** Scan one file's text. `path` uses forward slashes, relative to the project root. */
export function scanText(text: string, path: string): FileScan {
  if (text.length > MAX_FILE_BYTES) text = text.slice(0, MAX_FILE_BYTES);
  const lower = text.toLowerCase();
  const starts = lineIndex(text);
  const hits: Hit[] = [];
  const covered: Array<[number, number]> = [];
  const overlaps = (a: number, b: number) => covered.some(([x, y]) => a < y && b > x);
  const lineAt = (line: number) => text.slice(starts[line - 1], (starts[line] ?? text.length + 1) - 1);

  for (const rule of ORDERED) {
    if (rule.keywords.length && !rule.keywords.some((k) => lower.includes(k))) continue;
    const re = compiled(rule);
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = re.exec(text)) && guard++ < 500) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      const secret = m.groups?.s;
      if (!secret) continue;
      const span = (m as RegExpExecArray & { indices?: { groups?: Record<string, [number, number]> } }).indices?.groups?.s;
      const s0 = span ? span[0] : m.index + m[0].indexOf(secret);
      const s1 = s0 + secret.length;
      if (overlaps(s0, s1)) continue;
      if (rule.minEntropy && entropy(secret) < rule.minEntropy) continue;

      const { line, col } = locate(starts, s0);
      const lineText = lineAt(line);
      const ctx: RuleContext = {
        line: lineText.length > 2000 ? lineText.slice(Math.max(0, col - 400), col + 400) : lineText,
        path,
        around: text.slice(Math.max(0, s0 - 400), Math.min(text.length, s1 + 400)),
        keyName: m.groups?.k,
      };
      const refined = rule.refine ? rule.refine(secret, ctx) : undefined;
      if (refined === false) continue;
      const r = refined || {};

      covered.push([s0, s1]);
      hits.push({
        ruleId: rule.id,
        name: r.name ?? rule.name,
        provider: r.provider ?? rule.provider,
        category: rule.category,
        severity: r.severity ?? rule.severity,
        secret,
        line,
        col,
        snippet: snippetFor(lineText, col - 1, secret),
        note: r.note ?? (AI_CONFIG.test(path) ? `In an AI agent / MCP config (${path.split("/").pop()}). These files get committed for the team. Reference an environment variable instead of the value.` : undefined),
        publicByDesign: r.publicByDesign,
        envName: r.envName ?? (ctx.keyName && rule.category === "Generic" ? toEnvName(ctx.keyName) : rule.envName),
        keyName: ctx.keyName,
        rotate: r.rotate ?? rule.rotate,
      });
    }
  }

  // .env files: any KEY=value whose name says secret, even if no rule knows the provider.
  const envNames = new Set<string>();
  if (isEnvFile(path)) {
    const example = isEnvExample(path);
    const envLine = /^[ \t]*(?:export[ \t]+)?([A-Za-z_][A-Za-z0-9_.]*)[ \t]*=[ \t]*(.*)$/gm;
    let m: RegExpExecArray | null;
    while ((m = envLine.exec(text))) {
      const name = m[1];
      envNames.add(name);
      let value = m[2].trim();
      if (/^["'`]/.test(value)) value = value.slice(1, value.lastIndexOf(value[0]) > 0 ? value.lastIndexOf(value[0]) : undefined);
      else value = value.replace(/\s+#.*$/, "");
      if (!value || isPlaceholder(value)) continue;
      const vStart = m.index + m[0].indexOf(value, name.length);
      if (overlaps(vStart, vStart + value.length)) continue;
      const looksRandom = value.length >= 16 && entropy(value) >= 3.5;
      if (example) {
        if (!looksRandom) continue;
      } else if (!SECRETY_NAME.test(name.toUpperCase()) && !(looksRandom && value.length >= 24)) continue;
      if (/^(true|false|\d+|https?:\/\/[^@]*)$/i.test(value)) continue;
      if (/^(NEXT_PUBLIC_|VITE_|PUBLIC_|REACT_APP_|EXPO_PUBLIC_)/.test(name) && !SECRETY_NAME.test(name.replace(/^(NEXT_PUBLIC_|VITE_|PUBLIC_|REACT_APP_|EXPO_PUBLIC_)/, ""))) continue;

      const { line, col } = locate(starts, vStart);
      covered.push([vStart, vStart + value.length]);
      hits.push({
        ruleId: example ? "env-example-real" : "env-value",
        name: example ? `Real-looking value in ${path.split("/").pop()}` : name,
        provider: example ? "Example file" : "Environment variable",
        category: "Generic",
        severity: example ? "high" : /PASS|PWD/.test(name) ? "high" : looksRandom ? "high" : "medium",
        secret: value,
        line,
        col,
        snippet: snippetFor(lineAt(line), col - 1, value),
        note: example
          ? "Example files are meant to be committed, so they must only hold placeholders. This value looks like a real key."
          : undefined,
        envName: name,
        keyName: name,
      });
    }
  }

  let e: RegExpExecArray | null;
  ENV_READ.lastIndex = 0;
  while ((e = ENV_READ.exec(text))) {
    const n = e[1] ?? e[2] ?? e[3];
    if (n) envNames.add(n);
  }

  return { hits, envNames: [...envNames] };
}

/** File-level checks by path alone. */
export function fileRuleFor(path: string) {
  if (isEnvExample(path)) return undefined;
  return FILE_RULES.find((r) => r.test.test(path));
}
