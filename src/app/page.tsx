import Link from "next/link";
import { Counter } from "@/components/Counter";
import { DecayWord, HeroDoc } from "@/components/HeroDoc";
import { HistoryTimeline } from "@/components/HistoryTimeline";
import { Reveal } from "@/components/Reveal";
import { DemoPreview } from "@/components/DemoPreview";
import { RULES } from "@/engine/rules.ts";

const STATS = [
  {
    value: <Counter to={28.65} decimals={2} suffix="M" />,
    label: "new secrets were pushed to public GitHub in 2025. That is 34% more than the year before.",
    src: "GitGuardian, State of Secrets Sprawl 2026",
    href: "https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/",
  },
  {
    value: <Counter to={81} suffix="%" prefix="+" />,
    label: "more leaked AI-service keys than the year before: 1,275,105 of them in 2025 alone.",
    src: "GitGuardian, State of Secrets Sprawl 2026",
    href: "https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/",
  },
  {
    value: <Counter to={64} suffix="%" />,
    label: "of secrets leaked in 2022 still worked when they were retested in January 2026. Nobody revoked them.",
    src: "GitGuardian, State of Secrets Sprawl 2026",
    href: "https://blog.gitguardian.com/the-state-of-secrets-sprawl-2026/",
  },
  {
    value: <Counter to={5.2} decimals={1} suffix="M" />,
    label: "developers joined GitHub from India in 2025, about one in seven of all new developers worldwide.",
    src: "GitHub Octoverse 2025",
    href: "https://github.blog/news-insights/octoverse/octoverse-a-new-developer-joins-github-every-second-as-ai-leads-typescript-to-1/",
  },
];

const WHO = [
  {
    tag: "Students & hackathon teams",
    title: "Before you hit “Make public”.",
    body: "Your repo goes on the CV, the hackathon form and LinkedIn. Hush checks the code and every old commit in seconds, in the browser.",
    href: "/scan?tab=paste&example=flask",
    go: "Try: a college Flask project",
  },
  {
    tag: "People who build with AI",
    title: "Vibe-coded? Check it.",
    body: "Agents paste keys into client code and MCP configs. Hush shows what ships to every visitor's browser, and guards the agent itself.",
    href: "/scan?tab=paste&example=vibe",
    go: "Try: a vibe-coded Next.js app",
  },
  {
    tag: "Small businesses & freelancers",
    title: "Payments, SMS, customers.",
    body: "A leaked Razorpay secret or MSG91 key is real money. Hush knows the Indian stack and links the exact page to revoke it.",
    href: "/scan?tab=paste&example=razorpay",
    go: "Try: a Razorpay checkout",
  },
  {
    tag: "Teams sharing AI tools",
    title: "The new leak: .mcp.json.",
    body: "Teams commit MCP configs so everyone gets the same tools, and the GitHub or Notion token goes with them. Hush reads 9 AI tools' configs.",
    href: "/scan?tab=paste&example=mcp",
    go: "Try: a Cursor MCP config",
  },
  {
    tag: "Organisers, colleges & mentors",
    title: "Check every submission.",
    body: "Paste any public repo or live link from a submission and see in a minute whether the team leaked a key, before the judges' links go public.",
    href: "/scan?tab=repo",
    go: "Scan a GitHub repo",
  },
  {
    tag: "Everyone who panicked once",
    title: "Leaked a key? Breathe.",
    body: "The 15-minute playbook: revoke first, check the damage, move it to the environment, clean the history. With the revoke page for every provider.",
    href: "/playbook",
    go: "Open the playbook",
  },
];

const WAYS = [
  {
    n: "01",
    title: "Your folder",
    body: "Drop the project. Hush reads every file and, through the hidden .git folder, every commit on every branch. It runs on your laptop with the Wi-Fi off.",
    tag: "Full history · offline",
    href: "/scan?tab=folder",
  },
  {
    n: "02",
    title: "A GitHub repo",
    body: "Paste a public repo. Hush reads the current files and the newest 200 commits, including keys you already deleted.",
    tag: "Public repos",
    href: "/scan?tab=repo",
  },
  {
    n: "03",
    title: "Your live site",
    body: "Enter your deployed URL. Hush downloads what a visitor's browser downloads and checks for a public /.env or /.git.",
    tag: "What users see",
    href: "/scan?tab=site",
  },
];

const GROUPS: Array<{ title: string; cats: string[] }> = [
  { title: "AI", cats: ["AI"] },
  { title: "Payments, incl. India", cats: ["Payments"] },
  { title: "Cloud & databases", cats: ["Cloud", "Database"] },
  { title: "Code, messaging & auth", cats: ["Code & CI", "Messaging", "Auth"] },
];

const FAQ = [
  {
    q: "Is it safe to drop my code into a website?",
    a: "The folder scan never uploads anything. Hush is a web page that reads your files with your browser's own file APIs, and the scan runs in the tab. Open your browser's network panel while it runs and you will see no requests, or turn your Wi-Fi off first.",
  },
  {
    q: "Does Hush check whether a key still works?",
    a: "No. Testing a key means using it, and that is not ours to do. Treat every leaked key as live. Revoking takes two minutes, and it is the only fix that actually closes the hole.",
  },
  {
    q: "I deleted the key and pushed again. Am I fine?",
    a: "No. Git keeps every version of every file. Anyone with a clone can open the commit where you added it. Hush reads the history so it can show you exactly which commit still has it.",
  },
  {
    q: "My Firebase apiKey is in the code. Is that a leak?",
    a: "Firebase web keys and Supabase anon keys are designed to be public. Hush marks them 'public by design' instead of crying wolf, and tells you what does matter: your security rules, Row Level Security and API restrictions.",
  },
  {
    q: "Why does a hackathon need this?",
    a: "Rack It Up, like most hackathons, internships and portfolios, asks for a public repo. Teams of students paste keys into code at 3 AM to make a demo work, then flip the repo to public. Hush is the five-second check between 'it works' and 'it's public'.",
  },
];

export default function Home() {
  const providers = (cats: string[]) => [...new Set(RULES.filter((r) => cats.includes(r.category) && !["Your app", "JWT", "Crypto key", "Stripe / Clerk", "Password", "Unknown service"].includes(r.provider)).map((r) => r.provider))];

  return (
    <>
      <Reveal />
      {/* ─── Hero ─────────────────────────────────────────── */}
      <section className="hero">
        <div className="wrap hero__grid">
          <div className="hero__copy">
            <span className="eyebrow">
              <span className="dot" /> Secret scanner · runs in your browser
            </span>
            <h1 className="display hero__title">
              Find the keys
              <br />
              you <DecayWord>leaked</DecayWord>
              <br />
              before the internet does.
            </h1>
            <p className="lede hero__lede">
              Hush checks your project and every commit in its history for API keys, passwords and tokens. It tells you which ones are real risks and writes the fix, ready for the OxCode agent. Your code never leaves your laptop.
            </p>
            <div className="hero__ctas">
              <Link href="/scan" className="btn btn--signal">
                Scan my project <span className="arrow">→</span>
              </Link>
              <Link href="/scan?demo=1" className="btn btn--ghost">
                See a demo report
              </Link>
            </div>
            <ul className="hero__facts">
              <li>No sign-up</li>
              <li>No upload</li>
              <li>{RULES.length}+ key types</li>
              <li>Free</li>
            </ul>
          </div>
          <div className="hero__art">
            <HeroDoc />
          </div>
        </div>
      </section>

      {/* ─── Problem ──────────────────────────────────────── */}
      <section className="section problem">
        <div className="wrap">
          <div className="section-head reveal">
            <span className="eyebrow">The gap</span>
            <h2 className="h2">
              AI made shipping easy.
              <br />
              It didn&apos;t make it <em>safe.</em>
            </h2>
            <p className="lede">
              Every hackathon, internship form and portfolio asks for a public repo. The fastest way to make a demo work at 3 AM is to paste the key into the code. GitGuardian found that commits co-written with an AI coding agent (Claude Code) leaked secrets at 3.2%, more than twice the 1.5% baseline.
            </p>
          </div>
          <div className="stats">
            {STATS.map((s, i) => (
              <figure className="stat reveal" key={i} style={{ transitionDelay: `${i * 80}ms` }}>
                <div className="stat__v display">{s.value}</div>
                <figcaption>
                  <p>{s.label}</p>
                  <a href={s.href} target="_blank" rel="noreferrer" className="stat__src mono">
                    {s.src} ↗
                  </a>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ─── History ─────────────────────────────────────── */}
      <section className="section history">
        <div className="wrap">
          <div className="section-head reveal">
            <span className="eyebrow">What most people miss</span>
            <h2 className="h2">
              Deleting the line
              <br />
              doesn&apos;t <em>un-leak</em> the key.
            </h2>
            <p className="lede">
              Git keeps every version of every file. Remove a key in your next commit and it is still in the old one, readable by anyone who clones the repo. Most checks only look at today&apos;s files. Hush reads the whole history.
            </p>
          </div>
          <div className="reveal">
            <HistoryTimeline />
          </div>
        </div>
      </section>

      {/* ─── Ways in ─────────────────────────────────────── */}
      <section className="section ways">
        <div className="wrap">
          <div className="section-head reveal">
            <span className="eyebrow">Three ways in</span>
            <h2 className="h2">
              Check it where
              <br />
              it can leak.
            </h2>
          </div>
          <div className="ways__grid">
            {WAYS.map((w, i) => (
              <Link href={w.href} className="way reveal" key={w.n} style={{ transitionDelay: `${i * 90}ms` }}>
                <span className="way__n mono">{w.n}</span>
                <h3 className="way__title display">{w.title}</h3>
                <p>{w.body}</p>
                <span className="way__foot">
                  <span className="chip">{w.tag}</span>
                  <span className="way__go" aria-hidden>
                    →
                  </span>
                </span>
              </Link>
            ))}
          </div>
          <p className="ways__paste reveal">
            Or <Link href="/scan?tab=paste">paste a .env file</Link> and see the answer as you type.
          </p>
        </div>
      </section>

      {/* ─── Report preview ─────────────────────────────── */}
      <section className="section preview">
        <div className="wrap">
          <div className="section-head reveal">
            <span className="eyebrow">The report</span>
            <h2 className="h2">
              Not a wall of regex hits.
              <br />A list of <em>what to do.</em>
            </h2>
            <p className="lede">
              One card per secret, however many places it appears. Where it is, in which commit, whether it ships to browsers, how bad it is in plain words, and the exact revoke page. Firebase and Supabase public keys are labelled as public, so you only act on what matters.
            </p>
          </div>
          <div className="reveal">
            <DemoPreview />
          </div>
        </div>
      </section>

      {/* ─── OxCode ─────────────────────────────────────── */}
      <section className="section ox">
        <div className="wrap ox__grid">
          <div className="reveal">
            <span className="eyebrow">Fix it with OxCode</span>
            <h2 className="h2">
              Hush finds it.
              <br />
              Your agent <em>fixes</em> it.
            </h2>
            <p className="lede">
              Every report comes with <code className="inline">hush-fix.md</code>: a step-by-step plan for the OxCode agent with every file and line to change, the .gitignore lines and the .env.example. It names where each key is and never includes the key itself, so your secret never ends up in an AI prompt.
            </p>
            <ol className="ox__steps">
              <li>
                <span className="mono">1</span> Revoke the keys Hush lists. Two minutes each.
              </li>
              <li>
                <span className="mono">2</span> Save <code className="inline">hush-fix.md</code> in your project.
              </li>
              <li>
                <span className="mono">3</span> Run the agent. It edits, builds and shows you the diff.
              </li>
            </ol>
          </div>
          <div className="term reveal" aria-label="Example: running the OxCode agent with the Hush plan">
            <div className="term__bar">
              <span className="doc__dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              <span className="mono">chai-chat — terminal</span>
            </div>
            <pre className="term__body mono">
              <span className="t-p">$</span> npm install -g oxcode-ai{"\n"}
              <span className="t-p">$</span> oxcode <span className="t-s">&quot;Follow the plan in hush-fix.md&quot;</span>
              {"\n\n"}
              <span className="t-c"># hush-fix.md (excerpt){"\n"}</span>
              1. Gemini API key hard-coded in{"\n"}
              {"   "}`src/app/page.tsx` line 5. Replace it with{"\n"}
              {"   "}`process.env.GEMINI_API_KEY`.{"\n"}
              {"   "}This code runs in the browser. Move the call{"\n"}
              {"   "}into a server route.{"\n"}
              2. `.env` is tracked by git. Run{"\n"}
              {"   "}`git rm --cached &quot;.env&quot;` (keep the local file).{"\n"}
              3. Add these lines to .gitignore: …{"\n\n"}
              <span className="t-c">Never print, log or echo any secret value.</span>
            </pre>
          </div>
        </div>
      </section>

      {/* ─── AI agents ──────────────────────────────────── */}
      <section className="section ox">
        <div className="wrap ox__grid">
          <div className="reveal">
            <span className="eyebrow">New · For AI agents</span>
            <h2 className="h2">
              Your agent writes the code.
              <br />
              Now it <em>can&apos;t</em> leak the key.
            </h2>
            <p className="lede">
              Coding agents paste the key you gave them straight into the file and commit in one step. Hush plugs into Claude Code, Cursor, VS Code and any MCP client, so the agent checks its own work, and a guardrail hook stops a leaking write or commit before it happens.
            </p>
            <ol className="ox__steps">
              <li>
                <span className="mono">1</span> MCP server: three tools the agent calls before it commits, publishes or writes a file.
              </li>
              <li>
                <span className="mono">2</span> Guardrail hook: a key headed for code or git history is blocked. A git-ignored .env is allowed.
              </li>
              <li>
                <span className="mono">3</span> The new leak: tokens inside .mcp.json and agent configs, for 9 AI tools.
              </li>
            </ol>
            <p style={{ marginTop: 22 }}>
              <Link href="/agents" className="btn btn--signal">
                Set it up in 30 seconds <span aria-hidden>→</span>
              </Link>
            </p>
          </div>
          <div className="term reveal" aria-label="Example: Hush blocking an AI agent from writing a key into code">
            <div className="term__bar">
              <span className="doc__dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              <span className="mono">claude — chai-chat</span>
            </div>
            <pre className="term__body mono">
              <span className="t-p">&gt;</span> add github login, my token is ghp_pL…{"\n\n"}
              ● Write(src/lib/github.ts){"\n"}
              {"  "}<span className="t-p">⎿ Hush blocked this: this would write a</span>{"\n"}
              {"    "}<span className="t-p">secret into src/lib/github.ts.</span>{"\n"}
              {"    "}[critical] GitHub token ghp_pL••••j37H{"\n\n"}
              ● Write(.env){"           "}<span className="t-c">✓ git-ignored</span>{"\n"}
              ● Update(src/lib/github.ts){"\n"}
              {"  "}<span className="t-c">✓ process.env.GITHUB_TOKEN</span>{"\n\n"}
              ● hush_check_staged{"  "}<span className="t-c">✓ nothing found</span>{"\n"}
              ● Bash(git commit -m &quot;github login&quot;)
            </pre>
          </div>
        </div>
      </section>

      {/* ─── Who it's for ───────────────────────────────── */}
      <section className="section who-sec">
        <div className="wrap">
          <div className="section-head reveal">
            <span className="eyebrow">Who it&apos;s for</span>
            <h2 className="h2">
              Anyone who ships code
              <br />
              with a <em>key</em> in it.
            </h2>
            <p className="lede">Pick the one that sounds like you. Every card opens a real-world example, scanned in one click.</p>
          </div>
          <div className="who__grid">
            {WHO.map((w, i) => (
              <Link href={w.href} className="who reveal" key={w.tag} style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
                <span className="who__tag mono">{w.tag}</span>
                <h3>{w.title}</h3>
                <p>{w.body}</p>
                <span className="who__go">
                  {w.go} <span aria-hidden>→</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Coverage ───────────────────────────────────── */}
      <section className="section cover">
        <div className="wrap">
          <div className="section-head reveal">
            <span className="eyebrow">What it knows</span>
            <h2 className="h2">
              Built for how India
              <br />
              <em>actually</em> builds.
            </h2>
            <p className="lede">
              The usual suspects, plus the payment and SMS providers Indian teams use every day: Razorpay, Cashfree, PhonePe, Paytm, PayU and MSG91. Each rule says what a stranger can do with the key and links to the page where you revoke it.
            </p>
          </div>
          <div className="cover__grid">
            {GROUPS.map((g) => (
              <div className="cover__col reveal" key={g.title}>
                <h3 className="mono">{g.title}</h3>
                <ul>
                  {providers(g.cats).map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <Link href="/rules" className="btn btn--ghost reveal">
            See all {RULES.length} rules <span className="arrow">→</span>
          </Link>
        </div>
      </section>

      {/* ─── Privacy + FAQ ──────────────────────────────── */}
      <section className="section faq">
        <div className="wrap faq__grid">
          <div className="reveal">
            <span className="eyebrow">Questions</span>
            <h2 className="h2">
              A scanner you
              <br />
              can <em>trust</em> with keys.
            </h2>
            <p className="lede">Hush never stores, sends or logs a secret. The only server step is the live site scan, and it redacts before answering.</p>
            <Link href="/how#privacy" className="btn btn--ghost">
              How the privacy works <span className="arrow">→</span>
            </Link>
          </div>
          <div className="faq__list">
            {FAQ.map((f) => (
              <details className="faq__item reveal" key={f.q}>
                <summary>
                  <span>{f.q}</span>
                  <span className="faq__plus" aria-hidden />
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CTA ────────────────────────────────────────── */}
      <section className="cta">
        <div className="wrap">
          <div className="cta__box reveal">
            <h2 className="display cta__title">
              Before you push, <span className="cta__hush">hush.</span>
            </h2>
            <p className="lede">Five seconds now, or a surprise bill later.</p>
            <div className="hero__ctas">
              <Link href="/scan" className="btn btn--signal">
                Scan my project <span className="arrow">→</span>
              </Link>
              <Link href="/playbook" className="btn btn--ghost">
                I already leaked one
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
