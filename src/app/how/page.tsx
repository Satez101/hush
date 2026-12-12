import type { Metadata } from "next";
import Link from "next/link";
import { FILE_RULES, RULES } from "@/engine/rules.ts";

export const metadata: Metadata = {
  title: "How it works",
  description: "How Hush scans files, git history and live sites for secrets, and exactly what does and doesn't leave your machine.",
};

const PIPE = [
  { t: "Prefilter", d: "Each rule has cheap keywords. A file without them is skipped for that rule." },
  { t: "Match", d: `${RULES.length} provider shapes: prefixes, lengths, checksum-like markers.` },
  { t: "Randomness", d: "Shannon entropy drops variable names, placeholders and examples." },
  { t: "Context", d: "Reads the code around the match. Decodes JWTs to tell a Supabase anon key from service_role." },
  { t: "Group", d: "One issue per secret, with every file, commit and URL where it appears." },
  { t: "Fix", d: "Revoke link, env-var code, .gitignore, .env.example, history rewrite, OxCode plan." },
];

export default function How() {
  return (
    <div className="wrap">
      <header className="page-head">
        <span className="eyebrow">
          <span className="dot" /> How it works
        </span>
        <h1 className="display">A scanner that never needs your keys.</h1>
        <p className="lede">
          Hush is a static web app with one small server function. The detection engine is plain TypeScript that runs in your browser, so the folder and repo scans happen on your machine.
        </p>
      </header>

      <div className="prose">
        <h2>Three scans, one engine</h2>
      </div>
      <div className="arch">
        <div className="arch__col">
          <span className="arch__where arch__where--local">In your browser</span>
          <h3>Folder</h3>
          <ol className="arch__flow">
            <li>You drop a folder. The browser hands Hush the files; nothing is sent anywhere.</li>
            <li>isomorphic-git opens the .git folder from memory and walks every commit on every branch.</li>
            <li>Each unique file version is scanned once, so a big history stays fast.</li>
            <li>Report and fix kit are built in the tab.</li>
          </ol>
        </div>
        <div className="arch__col">
          <span className="arch__where arch__where--local">In your browser</span>
          <h3>GitHub repo</h3>
          <ol className="arch__flow">
            <li>GitHub&apos;s public API lists the files and the newest 200 commits.</li>
            <li>Files download straight from GitHub to your tab.</li>
            <li className="is-server">Commit patches pass through a tiny relay (github.com blocks cross-site reads). It only fetches public github.com patches and stores nothing.</li>
            <li>Added and removed lines are scanned, so deleted keys are caught.</li>
          </ol>
        </div>
        <div className="arch__col">
          <span className="arch__where arch__where--server">On the Hush server</span>
          <h3>Live site</h3>
          <ol className="arch__flow">
            <li>You confirm the site is yours.</li>
            <li className="is-server">The server downloads the page and its same-site scripts, like a browser, and blocks private network addresses.</li>
            <li className="is-server">It checks whether /.env and /.git are public and flags public source maps.</li>
            <li>Findings are redacted on the server. Full values never come back.</li>
          </ol>
        </div>
      </div>

      <div className="prose">
        <h2>From a file to a finding</h2>
      </div>
      <div className="pipeline">
        {PIPE.map((p, i) => (
          <div className="pipe" key={p.t}>
            <span className="mono">0{i + 1}</span>
            <strong>{p.t}</strong>
            {p.d}
          </div>
        ))}
      </div>

      <div className="prose">
        <p>
          False alarms are the reason people stop using scanners, so Hush sorts every finding into four kinds: <strong>critical</strong> (someone can spend your money or read your data), <strong>high</strong>, <strong>check</strong>, and <strong>public by design</strong> (Firebase web keys, Supabase anon keys, Razorpay key IDs). Keys in files your .gitignore already covers are marked safe. On the engine&apos;s test run, {RULES.length + FILE_RULES.length} rules found every planted key in the demo project and raised zero false alarms across more than 600 files of React, Next.js and isomorphic-git source.
        </p>

        <h2 id="privacy">Privacy, exactly</h2>
      </div>
      <table className="privacy-table">
        <thead>
          <tr>
            <th>Scan</th>
            <th>Your code leaves your machine?</th>
            <th>Secrets leave your machine?</th>
            <th>Stored?</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Folder</td>
            <td>
              <span className="yes">No.</span> Works offline.
            </td>
            <td>
              <span className="yes">No.</span>
            </td>
            <td>
              <span className="yes">No.</span> Closing the tab clears it.
            </td>
          </tr>
          <tr>
            <td>Paste</td>
            <td>
              <span className="yes">No.</span>
            </td>
            <td>
              <span className="yes">No.</span>
            </td>
            <td>
              <span className="yes">No.</span>
            </td>
          </tr>
          <tr>
            <td>GitHub repo</td>
            <td>It is already public. Files go from GitHub to your tab.</td>
            <td>Commit patches pass through the relay, which keeps nothing.</td>
            <td>
              <span className="yes">No.</span>
            </td>
          </tr>
          <tr>
            <td>Live site</td>
            <td>Your public pages are fetched by our server.</td>
            <td>Redacted on the server before the answer is sent.</td>
            <td>
              <span className="yes">No.</span> No logs of URLs or results.
            </td>
          </tr>
        </tbody>
      </table>

      <div className="prose">
        <h3>Two promises in the fix kit</h3>
        <p>
          The OxCode plan (<code className="inline">hush-fix.md</code>) and the Markdown report never contain a secret value: they name files and lines. The one file that does contain your keys is <code className="inline">hush-replacements.txt</code>, because <code className="inline">git filter-repo</code> needs the exact text to remove it. It is generated in your browser, downloaded straight to your disk, and labelled.
        </p>

        <h2>What it can&apos;t do (yet)</h2>
        <ul>
          <li>It does not test whether a key still works. Treat every leaked key as live.</li>
          <li>Secrets with no known shape and a boring name can slip past any pattern-based scanner.</li>
          <li>GitHub scans read the newest 200 commits on the default branch. For everything, drop the folder.</li>
          <li>Live scans read same-site scripts only, up to 40 files.</li>
        </ul>

        <h2>What&apos;s next</h2>
        <ul>
          <li>A pre-push hook and a GitHub Action that run the same engine, so a leak is stopped before it is pushed.</li>
          <li>A command-line version for CI, built from the same TypeScript engine.</li>
          <li>Auto-generated server routes for the most common client-side key mistakes (Gemini, OpenAI, Maps).</li>
        </ul>

        <h2>Built at Rack It Up 2026</h2>
        <p>
          Hush was designed and built in 48 hours by Team Apliss, led by Satej Patil, for Rack It Up 2026, the hackathon by Rack&apos;Em (Karma Enterprises), in the Developer Tools &amp; Infra theme. The hackathon asks every team for a public repo, which is exactly the moment Hush is for. Fixes are written for <a href="https://oxcode.ai" target="_blank" rel="noreferrer">OxCode</a>, the official coding partner.
        </p>
        <p>
          <Link href="/scan">Try it on your own project →</Link>
        </p>
      </div>
    </div>
  );
}
