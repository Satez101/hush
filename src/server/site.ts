// Live site scan: download a page the way a visitor's browser does, read every
// same-site script it loads, and look for secrets. Also checks the two classic
// deploy mistakes: a public /.env and a public /.git folder.
// Findings are redacted on the server. Full secret values never leave this function.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { buildReport, Collector, emptyStats } from "@/engine/collect.ts";
import { scanText } from "@/engine/scan.ts";
import type { Report } from "@/engine/types.ts";

const MAX_PAGE = 2_000_000;
const MAX_SCRIPT = 4_000_000;
const MAX_SCRIPTS = 40;
const MAX_TOTAL = 25_000_000;
const UA = "Mozilla/5.0 (compatible; HushSecretScanner/1.0; +https://github.com)";

export interface SiteCheck {
  label: string;
  status: "ok" | "bad" | "warn" | "skip";
  detail: string;
}

export interface SiteResult extends Report {
  checks: SiteCheck[];
  scripts: Array<{ url: string; bytes: number }>;
}

function privateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::" || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb") || v.startsWith("fc") || v.startsWith("fd")) return true;
    const mapped = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    return mapped ? privateIp(mapped[1]) : false;
  }
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}

async function assertPublicHost(u: URL) {
  if (!/^https?:$/.test(u.protocol)) throw new Error("Only http and https addresses can be scanned.");
  if (u.username || u.password) throw new Error("Remove the username and password from the address.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.local|.*\.internal|.*\.localhost)$/i.test(host)) throw new Error("Local addresses can't be scanned from here. Use the folder scan instead.");
  if (u.port && !["80", "443", "8080", "8443", "3000"].includes(u.port)) throw new Error("Only standard web ports can be scanned.");
  const ips = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!ips.length || ips.some((r) => privateIp(r.address))) throw new Error("That address points to a private network, so it can't be scanned.");
}

/** fetch with timeouts, a size cap, and a public-address check on every redirect hop. */
async function safeFetch(url: string, cap: number): Promise<{ url: string; status: number; type: string; text: string; truncated: boolean }> {
  let current = new URL(url);
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHost(current);
    const r = await fetch(current, {
      redirect: "manual",
      headers: { "User-Agent": UA, Accept: "*/*" },
      signal: AbortSignal.timeout(10000),
    });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
      current = new URL(r.headers.get("location")!, current);
      continue;
    }
    const type = r.headers.get("content-type") ?? "";
    const reader = r.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    let truncated = false;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > cap) {
          truncated = true;
          chunks.push(value.slice(0, value.length - (size - cap)));
          await reader.cancel();
          break;
        }
        chunks.push(value);
      }
    }
    const buf = new Uint8Array(Math.min(size, cap));
    let off = 0;
    for (const c of chunks) {
      buf.set(c, off);
      off += c.length;
    }
    return { url: current.toString(), status: r.status, type, text: new TextDecoder().decode(buf), truncated };
  }
  throw new Error("Too many redirects.");
}

function sameSite(a: URL, b: URL): boolean {
  const root = (h: string) => h.split(".").slice(-2).join(".");
  return root(a.hostname) === root(b.hostname);
}

export async function scanSite(input: string): Promise<SiteResult> {
  const t0 = Date.now();
  let target: URL;
  try {
    target = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  } catch {
    throw new Error("That doesn't look like a web address.");
  }
  const stats = emptyStats();
  const collector = new Collector(false);
  const checks: SiteCheck[] = [];
  const notes: string[] = [];

  const page = await safeFetch(target.toString(), MAX_PAGE);
  if (page.status >= 400) throw new Error(`The site answered ${page.status}. Check the address.`);
  const base = new URL(page.url);
  stats.files = 1;
  stats.bytes += page.text.length;

  // Inline scripts and data blobs (__NEXT_DATA__, window.__ENV__, config objects) live in the HTML itself.
  for (const h of scanText(page.text, base.pathname || "/").hits) collector.addHit(h, { where: "live", path: "page HTML", url: base.toString() });

  // Every script the page loads from the same site.
  const srcs = new Set<string>();
  const tagRe = /<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>|<link\b[^>]*\brel=["'](?:modulepreload|preload)["'][^>]*\bhref=["']([^"']+\.m?js[^"']*)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(page.text))) {
    try {
      const u = new URL(m[1] ?? m[2], base);
      if (sameSite(u, base)) srcs.add(u.toString());
    } catch {
      /* ignore bad URLs */
    }
  }
  const list = [...srcs].slice(0, MAX_SCRIPTS);
  if (srcs.size > MAX_SCRIPTS) notes.push(`The page loads ${srcs.size} scripts; Hush read the first ${MAX_SCRIPTS}.`);

  const scripts: SiteResult["scripts"] = [];
  let total = 0;
  let mapsFound = 0;
  const queue = [...list];
  const seen = new Set(list);
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (queue.length && total < MAX_TOTAL) {
        const src = queue.shift()!;
        try {
          const s = await safeFetch(src, MAX_SCRIPT);
          if (s.status >= 400 || /text\/html/.test(s.type)) continue;
          total += s.text.length;
          stats.scripts++;
          stats.bytes += s.text.length;
          scripts.push({ url: src, bytes: s.text.length });
          const path = new URL(src).pathname;
          for (const h of scanText(s.text, path).hits) collector.addHit(h, { where: "live", path, url: src });
          if (/\/\/# sourceMappingURL=(?!data:)\S+\.map/.test(s.text.slice(-500))) mapsFound++;
          // Vite and Next split code into chunks that import each other.
          const chunkRe = /["'`](\/?(?:_next\/static|assets|static\/js)\/[^"'`\s]+?\.m?js)["'`]/g;
          let c: RegExpExecArray | null;
          while ((c = chunkRe.exec(s.text)) && seen.size < MAX_SCRIPTS * 2) {
            try {
              const u = new URL(c[1], src).toString();
              if (!seen.has(u) && sameSite(new URL(u), base)) {
                seen.add(u);
                queue.push(u);
              }
            } catch {
              /* skip */
            }
          }
        } catch {
          /* unreachable script: skip */
        }
      }
    }),
  );

  checks.push({
    label: "Page and scripts",
    status: "ok",
    detail: `Read the page and ${stats.scripts} script${stats.scripts === 1 ? "" : "s"} (${(stats.bytes / 1e6).toFixed(1)} MB), the same files a visitor's browser downloads.`,
  });

  // Classic deploy mistakes.
  const probe = async (path: string, test: (t: string, type: string) => boolean) => {
    try {
      const r = await safeFetch(new URL(path, base).toString(), 65536);
      return r.status === 200 && test(r.text, r.type) ? r : null;
    } catch {
      return null;
    }
  };
  const env = await probe("/.env", (t, type) => !/html/.test(type) && /^\s*[A-Z][A-Z0-9_]*\s*=/m.test(t));
  if (env) {
    checks.push({ label: "/.env", status: "bad", detail: "Your .env file can be downloaded by anyone. Remove it from the server and rotate every key in it." });
    for (const h of scanText(env.text, ".env").hits) collector.addHit(h, { where: "live", path: "/.env", url: env.url });
    collector.addFile("file-env", "/.env (public on the site)", { where: "live", url: env.url });
  } else checks.push({ label: "/.env", status: "ok", detail: "Not public." });

  const head = await probe("/.git/HEAD", (t) => /^ref: refs\//.test(t.trim()) || /^[0-9a-f]{40}$/.test(t.trim()));
  if (head) {
    checks.push({ label: "/.git", status: "bad", detail: "Your .git folder is public. Anyone can download the full source and every past commit. Block /.git on the server and rotate all keys that were ever committed." });
  } else checks.push({ label: "/.git", status: "ok", detail: "Not public." });

  checks.push(
    mapsFound
      ? { label: "Source maps", status: "warn", detail: `${mapsFound} script${mapsFound === 1 ? " points" : "s point"} to a public source map, so your original source code can be read. Fine for open-source projects; turn it off if the code is private.` }
      : { label: "Source maps", status: "ok", detail: "No public source maps found." },
  );

  const issues = collector.finish(false).map((i) => ({ ...i, secret: undefined }));
  stats.ms = Date.now() - t0;
  const report = buildReport("site", base.host, issues, stats, notes, { historyScanned: false });
  if (head) report.verdict = "block";
  return { ...report, checks, scripts };
}
