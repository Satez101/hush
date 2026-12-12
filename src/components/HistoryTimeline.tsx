"use client";

import { useEffect, useRef, useState } from "react";

// "Deleting it doesn't un-leak it": step through four commits. The key leaves the
// current file at commit 4, but `git show` on commit 1 still prints it.

const COMMITS = [
  { sha: "3f9c2a1", msg: "init: chat bot", when: "Fri 18:40", key: true },
  { sha: "8a41d6e", msg: "add razorpay checkout", when: "Fri 23:15", key: true },
  { sha: "c27e5b9", msg: "supabase + env", when: "Sat 14:02", key: true },
  { sha: "e5d18f3", msg: "remove api key", when: "Sat 16:30", key: false },
];

export function HistoryTimeline() {
  const [at, setAt] = useState(0);
  const [auto, setAuto] = useState(true);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!auto) return;
    const el = ref.current;
    if (!el) return;
    let t: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !t) {
        t = setInterval(() => setAt((a) => (a + 1) % COMMITS.length), 1700);
      } else if (!e.isIntersecting && t) {
        clearInterval(t);
        t = undefined;
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      if (t) clearInterval(t);
    };
  }, [auto]);

  const pick = (i: number) => {
    setAuto(false);
    setAt(i);
  };
  const c = COMMITS[at];

  return (
    <div className="tl" ref={ref}>
      <div className="tl__track" role="tablist" aria-label="Commits">
        <div className="tl__rail" aria-hidden>
          <div className="tl__fill" style={{ width: `${(at / (COMMITS.length - 1)) * 100}%` }} />
        </div>
        {COMMITS.map((cm, i) => (
          <button
            key={cm.sha}
            role="tab"
            aria-selected={i === at}
            className={`tl__node${i === at ? " is-at" : ""}${i <= at ? " is-past" : ""}${cm.key ? " has-key" : ""}`}
            onClick={() => pick(i)}
          >
            <span className="tl__dot" aria-hidden />
            <span className="tl__sha mono">{cm.sha}</span>
            <span className="tl__msg">{cm.msg}</span>
            <span className="tl__when mono">{cm.when}</span>
          </button>
        ))}
      </div>

      <div className="tl__panes">
        <div className="tl__pane">
          <div className="tl__label mono">
            src/lib/ai.ts <span>at {c.sha}</span>
          </div>
          <pre className="tl__code mono">
            <span className="t-k">const</span> client = <span className="t-k">new</span> OpenAI({"{"}
            {"\n  "}apiKey:{" "}
            {c.key ? <mark className="tl__key">&quot;sk-proj-hZ4R…7SdX&quot;</mark> : <span className="tl__env">process.env.OPENAI_API_KEY</span>},
            {"\n"}
            {"});"}
          </pre>
          <p className={`tl__verdict${c.key ? " is-bad" : " is-ok"}`}>{c.key ? "Key in the file." : "Looks fixed. It isn't."}</p>
        </div>
        <div className={`tl__pane tl__pane--term${!c.key ? " is-lit" : ""}`}>
          <div className="tl__label mono">anyone who clones your repo</div>
          <pre className="tl__code mono">
            <span className="t-p">$</span> git log --oneline{"\n"}
            {COMMITS.slice(0, at + 1)
              .reverse()
              .map((cm) => `${cm.sha} ${cm.msg}\n`)
              .join("")}
            <span className="t-p">$</span> git show 3f9c2a1:src/lib/ai.ts | grep apiKey{"\n"}
            {"  "}apiKey: <mark className="tl__key">&quot;sk-proj-hZ4R…7SdX&quot;</mark>
          </pre>
          <p className="tl__verdict is-bad">Still there. Every clone has it, forever.</p>
        </div>
      </div>
    </div>
  );
}
