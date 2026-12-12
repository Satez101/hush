# Hush

**Find the keys you leaked before the internet does.**

Hush checks a project and every commit in its git history for API keys, passwords and tokens, tells you which ones are real risks, and writes the fix. The folder scan runs entirely in your browser: your code never leaves your laptop.

Built in 48 hours by **Team Apliss** for **Rack It Up 2026** (Rack'Em × Karma Enterprises), theme: *Developer Tools & Infra*.

## Why

Hackathons, internships and portfolios ask for public repos. The fastest way to make a demo work at 3 AM is to paste a key into the code, and deleting it later does not help: git keeps every version of every file.

- 28.65M new secrets were pushed to public GitHub in 2025, up 34% ([GitGuardian, 2026](https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/))
- Leaked AI-service keys rose 81% to 1,275,105 (same report)
- 64% of secrets leaked in 2022 still worked in January 2026 (same report)
- India added 5.2M developers on GitHub in 2025 ([GitHub Octoverse 2025](https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/))

## What it does

| Scan | How | Where it runs |
|---|---|---|
| **Folder** | Drop a project. Hush reads every file and, through `.git`, every commit on every branch (isomorphic-git on an in-memory file system). | Your browser. Works offline. |
| **GitHub repo** | Current files plus the newest 200 commits (added *and* removed lines, so deleted keys are caught). | Your browser, plus a tiny relay for commit patches. |
| **Live site** | Downloads the page and its same-site scripts like a visitor's browser, and checks for a public `/.env` or `/.git`. | Server, results redacted before they are returned. |
| **Paste** | A `.env` or a snippet, checked as you type. | Your browser. |

Every finding comes with: what a stranger can do with it, where it is (file, line, commit, URL), whether it ships to browsers, the provider's revoke page, and the exact fix.

The **fix kit** writes:

- `hush-fix.md`, a plan for the [OxCode](https://oxcode.ai) agent (`oxcode "Follow the plan in hush-fix.md"`). It names files and lines and **never includes a secret value**.
- `.gitignore` lines and a `.env.example`
- a `git filter-repo` replacements file and commands to clean history
- a redacted Markdown report

## Detection

54 provider rules + 5 file rules, including the ones Indian teams use every day: Razorpay, Cashfree, PhonePe / Paytm / PayU salts, MSG91, alongside OpenAI, Anthropic, Gemini, Groq, Supabase, Firebase, MongoDB, AWS, GitHub, Stripe, Telegram and more.

Pipeline: keyword prefilter → provider pattern → entropy → context (e.g. a Google key next to `authDomain` is a public Firebase key, next to `GoogleGenerativeAI` it is a Gemini key; JWTs are decoded to tell a Supabase `anon` key from `service_role`) → one issue per unique secret across files and commits → verdict.

Public-by-design keys (Firebase web keys, Supabase anon keys, Razorpay key IDs) are labelled as such instead of raising alarms. Keys in files covered by `.gitignore` are marked safe.

## Run it

```bash
npm install
npm run dev          # http://localhost:3300
npm test             # engine tests + a real git-history test
npm run scan -- ../my-project   # the same engine from the command line
```

## Stack

Next.js 16 (App Router) · TypeScript · isomorphic-git · `ignore` · no database, no analytics. Fonts: Redaction (display), Host Grotesk (UI), Commit Mono (code).

```
src/engine/          detection engine (runs in browser and Node)
  rules.ts           provider rules and file rules
  scan.ts            scan one text
  collect.ts         group hits into issues, verdict
  fixes.ts           fix steps, .gitignore, .env.example, OxCode plan, report
  sources/           folder (+ git history), GitHub, demo, paste
src/server/site.ts   live site scan (SSRF-safe fetch, redacted output)
src/app/api/         /api/site and /api/gh (commit patch relay)
```

## Privacy

Hush never stores, sends or logs a secret. The folder and paste scans make no network requests. The live site scan redacts on the server. The only file that contains real keys is `hush-replacements.txt`, generated in your browser because `git filter-repo` needs the exact text.

## Limits

Hush does not test whether a key still works (treat every leaked key as live). Pattern-based scanners can miss custom secrets with no known shape. GitHub scans read the newest 200 commits; drop the folder for everything.

## License

MIT
