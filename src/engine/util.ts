// Small helpers shared by the engine.

/** Shannon entropy in bits per character. Random API keys sit around 4.5–5.9. */
export function entropy(s: string): number {
  if (!s) return 0;
  const counts = new Map<string, number>();
  for (const ch of s) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  let h = 0;
  for (const n of counts.values()) {
    const p = n / s.length;
    h -= p * Math.log2(p);
  }
  return h;
}

const PLACEHOLDER_WORDS = [
  "your", "xxxx", "example", "placeholder", "changeme", "change_me", "replace",
  "dummy", "sample", "insert", "redacted", "<", ">", "${", "{{", "...", "…",
  "process.env", "import.meta.env", "os.environ", "getenv", "env(", "secrets.",
  "todo", "fixme", "••", "not_set", "notset", "none", "null", "undefined", "here",
];

/** True when a value is obviously not a real secret (template text, env lookups, repeats). */
export function isPlaceholder(v: string): boolean {
  const s = v.trim();
  if (s.length < 6) return true;
  const low = s.toLowerCase();
  if (PLACEHOLDER_WORDS.some((w) => low.includes(w))) return true;
  // aaaaaa, 111111, ******, ------
  if (/^(.)\1+$/.test(s)) return true;
  if (/^[*•x.\-_ ]+$/i.test(s)) return true;
  // Only letters and underscores in UPPER_SNAKE: it is a variable name, not a value.
  if (/^[A-Z][A-Z0-9_]+$/.test(s) && s.includes("_")) return true;
  return false;
}

/** sk-proj-AbCd••••••••wXyZ. Never reveals more than 4 + 4 characters. */
export function redact(secret: string): string {
  const s = secret.replace(/\s+/g, " ");
  if (s.length <= 8) return s.slice(0, 1) + "•".repeat(Math.max(3, s.length - 1));
  if (s.length <= 16) return s.slice(0, 3) + "•".repeat(6) + s.slice(-2);
  // Keep a known prefix (sk-proj-, ghp_, rzp_live_) readable, it says what the key is.
  const prefix = /^([a-z]{1,6}[-_](?:[a-z0-9]{2,8}[-_])?)/i.exec(s)?.[1] ?? "";
  const head = prefix.length >= 3 && prefix.length <= 12 ? prefix : s.slice(0, 4);
  return head + s.slice(head.length, head.length + 2) + "•".repeat(8) + s.slice(-4);
}

/** Replace the secret inside a snippet with its redacted form. */
export function redactIn(text: string, secret: string): string {
  if (!secret) return text;
  return text.split(secret).join(redact(secret));
}

/** FNV-1a 32-bit, as hex. Used only to group identical secrets; not a security hash. */
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function base64UrlDecode(part: string): string | null {
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    if (typeof atob === "function") {
      const bin = atob(padded);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      return new TextDecoder().decode(bytes);
    }
    return null;
  } catch {
    return null;
  }
}

export function decodeJwt(token: string): { header: Record<string, unknown>; payload: Record<string, unknown> } | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const h = base64UrlDecode(parts[0]);
  const p = base64UrlDecode(parts[1]);
  if (!h || !p) return null;
  try {
    return { header: JSON.parse(h), payload: JSON.parse(p) };
  } catch {
    return null;
  }
}

/** Index of line starts so a char offset maps to line/col quickly. */
export function lineIndex(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return starts;
}

export function locate(starts: number[], offset: number): { line: number; col: number } {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, col: offset - starts[lo] + 1 };
}

/** Upper snake case from any key name: "openaiApiKey" -> "OPENAI_API_KEY". */
export function toEnvName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase()
    .slice(0, 48);
}

/** True when a file path is shipped to the browser in common frameworks. */
export function looksClientSide(path: string, line: string): boolean {
  if (/\b(NEXT_PUBLIC_|VITE_|REACT_APP_|EXPO_PUBLIC_|PUBLIC_|NUXT_PUBLIC_|GATSBY_)[A-Z0-9_]+/.test(line)) return true;
  if (/["']use client["']/.test(line)) return true;
  if (/(^|\/)(public|static|www|dist|build|out)\//.test(path) && /\.(js|mjs|html)$/.test(path)) return true;
  if (/\.(html|vue|svelte)$/.test(path)) return true;
  if (/(^|\/)(components|pages|app|src)\//.test(path) && /\.(jsx|tsx)$/.test(path) && !/(^|\/)(api|server|actions?)\//.test(path)) return true;
  return false;
}

export function isBinary(bytes: Uint8Array): boolean {
  const n = Math.min(bytes.length, 8000);
  for (let i = 0; i < n; i++) if (bytes[i] === 0) return true;
  return false;
}

const SKIP_DIRS = /(^|\/)(node_modules|\.next|\.nuxt|\.svelte-kit|\.turbo|\.cache|\.vercel|\.venv|venv|__pycache__|\.gradle|\.idea|coverage|bower_components|vendor|Pods|\.expo)(\/|$)/;
const SKIP_EXT = /\.(png|jpe?g|gif|webp|avif|ico|bmp|tiff?|psd|svgz|mp[34]|mov|webm|wav|ogg|flac|m4a|avi|mkv|woff2?|ttf|otf|eot|zip|gz|tgz|bz2|xz|7z|rar|jar|war|class|exe|dll|so|dylib|o|a|pdf|docx?|xlsx?|pptx?|numbers|pages|sketch|fig|blend|glb|gltf|fbx|obj|stl|wasm|pyc|lock|map)$/i;
const LOCKFILES = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb|poetry\.lock|Cargo\.lock|composer\.lock|Gemfile\.lock|go\.sum)$/;

/** Paths we never read: dependencies, build caches, media, lockfiles. */
export function shouldSkipPath(path: string): boolean {
  if (SKIP_DIRS.test(path)) return true;
  if (LOCKFILES.test(path)) return true;
  // Private key files are always read, whatever their extension.
  if (/\.(pem|key|p12|pfx|jks|keystore|ppk)$/i.test(path)) return false;
  if (/(^|\/)id_(rsa|dsa|ecdsa|ed25519)$/.test(path)) return false;
  return SKIP_EXT.test(path);
}

export const MAX_FILE_BYTES = 1_500_000;
