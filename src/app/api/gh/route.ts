// Relay for one public commit patch from github.com (which sends no CORS headers).
// Only github.com commit patches, only valid names and SHAs, nothing stored or logged.

export const runtime = "nodejs";

const REPO = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const SHA = /^[0-9a-f]{7,40}$/;
const MAX = 2_000_000;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const repo = url.searchParams.get("repo") ?? "";
  const sha = url.searchParams.get("sha") ?? "";
  if (!REPO.test(repo) || !SHA.test(sha) || repo.includes("..")) {
    return new Response("Bad request", { status: 400 });
  }
  try {
    const r = await fetch(`https://github.com/${repo}/commit/${sha}.patch`, {
      headers: { "User-Agent": "hush-secret-scanner" },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) return new Response("Not found", { status: r.status === 404 ? 404 : 502 });
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len > MAX) return new Response("Too large", { status: 413 });
    const text = await r.text();
    return new Response(text.slice(0, MAX), {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        // A commit never changes, so the edge may keep it.
        "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable",
      },
    });
  } catch {
    return new Response("Upstream error", { status: 502 });
  }
}
