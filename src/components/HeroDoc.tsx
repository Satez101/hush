"use client";

import { useEffect, useState } from "react";

// The hero: a page of code. A scan line passes, two secrets are marked,
// redaction bars slide over them and margin notes explain the risk. Then it loops.
// The keys shown are cut short on purpose (…), so this file holds no complete key.

const LINES: Array<{ n: number; html: React.ReactNode; id?: "a" | "b" }> = [
  { n: 1, html: <><span className="t-k">import</span> OpenAI <span className="t-k">from</span> <span className="t-s">&quot;openai&quot;</span>;</> },
  { n: 2, html: <><span className="t-k">import</span> {"{ GoogleGenerativeAI }"} <span className="t-k">from</span> <span className="t-s">&quot;@google/generative-ai&quot;</span>;</> },
  { n: 3, html: "" },
  { n: 4, html: <span className="t-c">{"// TODO: move this before demo day"}</span> },
  { n: 5, html: <><span className="t-k">const</span> client = <span className="t-k">new</span> OpenAI({"{"}</> },
  {
    n: 6,
    id: "a",
    html: (
      <>
        {"  "}apiKey: <span className="secret" data-id="a"><span className="secret__text t-s">&quot;sk-proj-hZ4Rk2mQ9vLx…T3Bl…7SdX&quot;</span><span className="secret__bar" /></span>,
      </>
    ),
  },
  { n: 7, html: "});" },
  { n: 8, html: "" },
  {
    n: 9,
    id: "b",
    html: (
      <>
        <span className="t-k">const</span> gemini = <span className="t-k">new</span> GoogleGenerativeAI(<span className="secret" data-id="b"><span className="secret__text">process.env.NEXT_PUBLIC_GEMINI_KEY</span><span className="secret__bar" /></span>);
      </>
    ),
  },
  { n: 10, html: "" },
  { n: 11, html: <><span className="t-k">export async function</span> reply(q: <span className="t-k">string</span>) {"{"}</> },
  { n: 12, html: <>{"  "}<span className="t-k">return</span> client.responses.create({"{"} model, input: q {"}"});</> },
  { n: 13, html: "}" },
];

// 0 idle · 1 scanning · 2 found A · 3 redact A · 4 found B · 5 redact B · 6 summary
const TIMELINE = [600, 1500, 900, 1200, 900, 1100, 3600];

export function HeroDoc() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStep(6);
      return;
    }
    let s = 0;
    let t: ReturnType<typeof setTimeout>;
    const next = () => {
      t = setTimeout(() => {
        s = (s + 1) % TIMELINE.length;
        setStep(s);
        next();
      }, TIMELINE[s]);
    };
    next();
    return () => clearTimeout(t);
  }, []);

  const foundA = step >= 2;
  const barA = step >= 3;
  const foundB = step >= 4;
  const barB = step >= 5;

  return (
    <div className={`doc-stage step-${step}`} aria-label="Animation: Hush finds an OpenAI key and a public Gemini key in a code file and redacts them." role="img">
      <div className="doc">
        <div className="doc__bar">
          <span className="doc__dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
          <span className="doc__file mono">src/lib/ai.ts</span>
          <span className="doc__commit mono">history · 3f9c2a1</span>
        </div>
        <div className="doc__body">
          <div className="doc__scan" aria-hidden />
          {LINES.map((l) => (
            <div
              key={l.n}
              className={`doc__line${l.id === "a" && foundA ? " is-hit" : ""}${l.id === "b" && foundB ? " is-hit is-hit--amber" : ""}`}
            >
              <span className="doc__n mono">{l.n}</span>
              <code className={`doc__code${l.id === "a" && barA ? " bar-a" : ""}${l.id === "b" && barB ? " bar-b" : ""}`}>{l.html}</code>
            </div>
          ))}
        </div>
        <div className={`doc__foot${step >= 6 ? " is-on" : ""}`}>
          <span className="mono">2 secrets · 1 deleted but still in history</span>
          <span className="doc__fix mono">hush-fix.md ready →</span>
        </div>
      </div>

      <aside className={`note note--a${foundA ? " is-on" : ""}`}>
        <span className="note__tag">Critical</span>
        <strong>OpenAI API key</strong>
        <span>Deleted in e5d18f3. Still here in 3f9c2a1, for anyone who clones. Revoke it.</span>
      </aside>
      <aside className={`note note--b${foundB ? " is-on" : ""}`}>
        <span className="note__tag note__tag--amber">Ships to browsers</span>
        <strong>Gemini key, NEXT_PUBLIC_</strong>
        <span>Public variables are bundled into the page. Call Gemini from a server route.</span>
      </aside>
    </div>
  );
}

/** A word that wears down through the degraded cuts of Redaction, then settles. */
export function DecayWord({ children }: { children: string }) {
  const [cut, setCut] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seq = [1, 2, 1, 2, 2, 1, 0, 1, 2, 1];
    let i = 0;
    let t: ReturnType<typeof setTimeout>;
    const run = (delay: number) => {
      t = setTimeout(() => {
        setCut(seq[i]);
        i++;
        if (i < seq.length) run(90 + Math.random() * 90);
        else {
          i = 0;
          run(5200);
        }
      }, delay);
    };
    run(900);
    return () => clearTimeout(t);
  }, []);
  return <span className={`decay decay--${cut}`}>{children}</span>;
}
