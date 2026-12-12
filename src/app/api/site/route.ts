// Live site scan endpoint. The visitor must confirm the site is theirs (or that they may test it).
// Returns redacted findings only. Nothing is stored.

import { scanSite } from "@/server/site.ts";

export const runtime = "nodejs";
export const maxDuration = 60;

const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > 12;
}

export async function POST(req: Request) {
  let body: { url?: string; consent?: boolean };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.consent) return Response.json({ error: "Confirm that you own this site or are allowed to test it." }, { status: 400 });
  if (!body.url || body.url.length > 500) return Response.json({ error: "Enter a web address." }, { status: 400 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return Response.json({ error: "That's a lot of scans. Wait a few minutes and try again." }, { status: 429 });
  try {
    const result = await scanSite(body.url);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message || "The scan failed." }, { status: 422 });
  }
}
