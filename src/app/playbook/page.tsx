import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { RULES } from "@/engine/rules.ts";

export const metadata: Metadata = {
  title: "Leaked a key?",
  description: "Leaked an API key on GitHub? The five steps, in the right order, with the revoke page for each provider.",
};

const GITIGNORE = `.env
.env.*
!.env.example
*.pem
*.key
*service-account*.json`;

export default function Playbook() {
  const providers = new Map<string, string>();
  for (const r of RULES) if (r.rotate && !providers.has(r.provider)) providers.set(r.provider, r.rotate);

  return (
    <div className="wrap">
      <header className="page-head">
        <span className="eyebrow">
          <span className="dot" /> The 15-minute playbook
        </span>
        <h1 className="display">Leaked a key? Breathe. Then do this, in this order.</h1>
        <p className="lede">Almost everyone gets the order wrong: they delete the line first. The key is already copied. Kill it first, then clean up.</p>
      </header>

      <div className="play">
        <section className="play__step">
          <div className="play__n">1</div>
          <div>
            <span className="play__when">First 2 minutes</span>
            <h2>Revoke it and make a new one.</h2>
            <p>
              Open the provider&apos;s dashboard, delete (or roll) the key, create a new one. This is the only step that actually stops the damage. Bots read public GitHub pushes all day, so act as if someone already has it.
            </p>
            <p>Not sure which provider? Paste the line into the <Link href="/scan?tab=paste">paste scanner</Link>: it names the provider and links the exact revoke page.</p>
          </div>
        </section>

        <section className="play__step">
          <div className="play__n">2</div>
          <div>
            <span className="play__when">Next 5 minutes</span>
            <h2>Check what it was used for.</h2>
            <ul>
              <li>AI keys (OpenAI, Gemini, Groq…): open Usage. Look for spikes you did not cause. Set a monthly spend limit.</li>
              <li>Payment keys (Razorpay, Stripe, Cashfree): look for refunds, payouts or orders you did not make.</li>
              <li>Database URLs and service keys: check for new users, dropped tables, or a ransom note collection.</li>
              <li>Cloud keys (AWS, Google Cloud): look for new servers in every region. Crypto miners pick far-away regions.</li>
            </ul>
            <p>If you find abuse, contact the provider&apos;s support with the dates. Many will waive charges for a first, quickly reported leak.</p>
          </div>
        </section>

        <section className="play__step">
          <div className="play__n">3</div>
          <div>
            <span className="play__when">Next 5 minutes</span>
            <h2>Move the new key into the environment.</h2>
            <p>
              Put it in <code className="inline">.env</code>, read it with <code className="inline">process.env.NAME</code> (or your language&apos;s equivalent) and make sure <code className="inline">.env</code> is ignored. If the call happens in the browser, move it to a server route: <code className="inline">NEXT_PUBLIC_</code> and <code className="inline">VITE_</code> variables are bundled into the page for everyone to read.
            </p>
            <pre className="mono">{GITIGNORE}</pre>
            <CopyButton text={GITIGNORE + "\n"} label="Copy .gitignore lines" />
            <p>Committed .env already? Stop tracking it without deleting it:</p>
            <pre className="mono">git rm --cached .env</pre>
          </div>
        </section>

        <section className="play__step">
          <div className="play__n">4</div>
          <div>
            <span className="play__when">Optional, once the key is dead</span>
            <h2>Clean the git history.</h2>
            <p>
              The old commit still holds the dead key. It is harmless now, but scanners and recruiters will still find it. Rewrite history with <code className="inline">git filter-repo</code>. Hush&apos;s fix kit gives you the replacements file and the commands for your repo.
            </p>
            <pre className="mono">{`pip install git-filter-repo
git filter-repo --replace-text hush-replacements.txt
git push --force --all`}</pre>
            <p>Forks and existing clones keep the old history, which is why step 1 comes first.</p>
          </div>
        </section>

        <section className="play__step">
          <div className="play__n">5</div>
          <div>
            <span className="play__when">From now on</span>
            <h2>Make it hard to happen again.</h2>
            <ul>
              <li>Run Hush on the folder before you make any repo public. It takes seconds.</li>
              <li>Commit a <code className="inline">.env.example</code> with empty values so teammates never need to share the real file.</li>
              <li>Set spend limits on every AI and cloud account. A leak then costs ₹500, not ₹50,000.</li>
              <li>Turn on GitHub secret scanning and push protection in your repo&apos;s Security settings.</li>
            </ul>
          </div>
        </section>
      </div>

      <section className="section" style={{ paddingBottom: 0 }}>
        <span className="eyebrow">Revoke pages</span>
        <h2 className="h2" style={{ marginTop: 14 }}>
          Where to revoke, by provider.
        </h2>
        <div className="revoke-grid">
          {[...providers].map(([p, href]) => (
            <a className="revoke" href={href} target="_blank" rel="noreferrer" key={p}>
              <span>{p}</span>
              <span aria-hidden>↗</span>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
