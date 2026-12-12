"use client";

import { useMemo, useState } from "react";
import { isProblem } from "@/engine/collect.ts";
import { envExample, gitignorePatch, historyCommands, markdownReport, oxcodePrompt, replacementsFile, stepsFor } from "@/engine/fixes.ts";
import type { Issue, Occurrence, Report } from "@/engine/types.ts";
import { CopyButton, download } from "./CopyButton";

type SiteExtras = { checks?: Array<{ label: string; status: "ok" | "bad" | "warn" | "skip"; detail: string }> };

const SEV = {
  critical: { label: "Critical", cls: "sev--critical" },
  high: { label: "High", cls: "sev--high" },
  medium: { label: "Check", cls: "sev--medium" },
  info: { label: "Info", cls: "sev--info" },
} as const;

function sevOf(i: Issue) {
  if (i.onlyIgnored) return { label: "Safe", cls: "sev--clear" };
  if (i.publicByDesign) return { label: "Public", cls: "sev--info" };
  return SEV[i.severity];
}

function ago(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export function Tags({ issue }: { issue: Issue }) {
  return (
    <span className="issue__tags">
      {issue.onLive && <span className="chip chip--signal">Served on your live site</span>}
      {issue.historyOnly && <span className="chip chip--signal">Deleted, still in history</span>}
      {issue.inHistory && !issue.historyOnly && <span className="chip">In git history</span>}
      {issue.clientSide && !issue.onLive && !issue.publicByDesign && !issue.onlyIgnored && <span className="chip chip--amber">Ships to browsers</span>}
      {issue.onlyIgnored && <span className="chip chip--clear">Ignored by git</span>}
    </span>
  );
}

function OccurrenceRow({ o }: { o: Occurrence }) {
  const kind = o.where === "live" ? "live" : o.where === "history" ? (o.change === "removed" ? "removed" : "commit") : "file";
  return (
    <li className={`occ occ--${kind}`}>
      <div className="occ__head">
        <span className="occ__kind mono">{kind === "live" ? "LIVE" : kind === "file" ? "FILE" : kind === "removed" ? "REMOVED" : "COMMIT"}</span>
        <span className="occ__path mono" title={o.url ?? o.path}>
          {o.url ? o.url.replace(/^https?:\/\//, "") : o.path}
          {o.line ? <span className="occ__ln">:{o.line}</span> : null}
        </span>
        {o.commit && (
          <span className="occ__commit">
            <span className="mono">{o.commit.sha.slice(0, 7)}</span> {o.commit.message}
            {o.commit.date && <span className="occ__date"> · {ago(o.commit.date)}</span>}
          </span>
        )}
        {o.ignored && <span className="chip chip--clear">.gitignore</span>}
      </div>
      {o.snippet && <pre className="occ__snip mono">{o.snippet}</pre>}
    </li>
  );
}

export function IssueCard({ issue, report, defaultOpen = false }: { issue: Issue; report: Report; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [all, setAll] = useState(false);
  const sev = sevOf(issue);
  const steps = useMemo(() => stepsFor(issue, report), [issue, report]);
  const occ = all ? issue.occurrences : issue.occurrences.slice(0, 4);
  const id = `issue-${issue.key}`;
  return (
    <article className={`issue ${sev.cls}${open ? " is-open" : ""}`}>
      <button className="issue__head" aria-expanded={open} aria-controls={id} onClick={() => setOpen((v) => !v)}>
        <span className="sev">
          <i aria-hidden />
          {sev.label}
        </span>
        <span className="issue__title">
          <strong>{issue.name}</strong>
          <span className="issue__prov">{issue.category === "Files" ? "File" : issue.provider}</span>
        </span>
        <code className="issue__val mono">{issue.preview}</code>
        <Tags issue={issue} />
        <span className="issue__count mono">
          {issue.occurrences.length} {issue.occurrences.length === 1 ? "place" : "places"}
        </span>
        <span className="issue__chev" aria-hidden>
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M3 4.5L6 7.5 9 4.5" />
          </svg>
        </span>
      </button>
      <div className="issue__body" id={id} hidden={!open}>
        <p className="issue__what">{issue.note ?? issue.what}</p>
        {issue.note && issue.what && issue.note !== issue.what && !issue.publicByDesign && <p className="issue__what issue__what--sub">{issue.what}</p>}
        <div className="issue__grid">
          <section>
            <h5 className="eyebrow">Where it is</h5>
            <ul className="occ-list">
              {occ.map((o, i) => (
                <OccurrenceRow key={i} o={o} />
              ))}
            </ul>
            {issue.occurrences.length > 4 && (
              <button className="linkbtn" onClick={() => setAll((v) => !v)}>
                {all ? "Show fewer" : `Show all ${issue.occurrences.length}`}
              </button>
            )}
          </section>
          <section>
            <h5 className="eyebrow">What to do</h5>
            <ol className="steps">
              {steps.map((s, i) => (
                <li key={i}>
                  <strong>{s.title}.</strong> {s.body}
                  {s.code && (
                    <span className="steps__code">
                      <code className="mono">{s.code}</code>
                      <CopyButton text={s.code} className="copy-mini" />
                    </span>
                  )}
                  {s.link && (
                    <a className="steps__link" href={s.link.href} target="_blank" rel="noreferrer">
                      {s.link.label} ↗
                    </a>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </article>
  );
}

const VERDICT = {
  block: { title: "Don't make this public yet.", cls: "verdict--block" },
  check: { title: "Check these before you go public.", cls: "verdict--check" },
  clear: { title: "Nothing found. Ship it.", cls: "verdict--clear" },
} as const;

export function Verdict({ report }: { report: Report & SiteExtras }) {
  const problems = report.issues.filter(isProblem);
  const toRevoke = problems.filter((i) => i.severity === "critical" || i.severity === "high").length;
  const inHist = report.issues.filter((i) => i.historyOnly).length;
  const pub = report.issues.filter((i) => i.publicByDesign).length;
  const v = VERDICT[report.verdict];
  const s = report.stats;
  const where = report.source === "site" ? "on our server, redacted before it reached you" : "in this tab. Nothing was uploaded";
  const read = [
    s.files ? `${s.files.toLocaleString("en-IN")} file${s.files === 1 ? "" : "s"}` : "",
    s.scripts ? `${s.scripts} script${s.scripts === 1 ? "" : "s"}` : "",
    s.commits ? `${s.commits.toLocaleString("en-IN")} commit${s.commits === 1 ? "" : "s"}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <header className={`verdict ${v.cls}`}>
      <div className="verdict__top">
        <span className="eyebrow">
          <span className="dot" /> {report.target}
          {report.project.isPublic && report.verdict === "block" ? " · this repo is already public" : ""}
        </span>
        <h2 className="display verdict__title">{v.title}</h2>
      </div>
      <dl className="verdict__stats">
        <div>
          <dt>To revoke</dt>
          <dd>{toRevoke}</dd>
        </div>
        <div>
          <dt>Deleted, still in history</dt>
          <dd>{inHist}</dd>
        </div>
        <div>
          <dt>Public by design</dt>
          <dd>{pub}</dd>
        </div>
        <div>
          <dt>Findings</dt>
          <dd>{report.issues.length}</dd>
        </div>
      </dl>
      <p className="verdict__meta">
        Read {read || "the input"} in {s.ms < 1000 ? `${s.ms} ms` : `${(s.ms / 1000).toFixed(1)} s`}, {where}.
        {report.project.isPublic && toRevoke > 0 && " Bots watch public GitHub pushes, so revoke first, then fix."}
      </p>
      {report.checks && (
        <ul className="checks">
          {report.checks.map((c) => (
            <li key={c.label} className={`check check--${c.status}`}>
              <span className="check__mark" aria-hidden>
                {c.status === "ok" ? "✓" : c.status === "bad" ? "✕" : "!"}
              </span>
              <span className="mono">{c.label}</span>
              <span>{c.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

type Filter = "all" | "revoke" | "history" | "public";

export function ReportView({ report, onReset }: { report: Report & SiteExtras; onReset?: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const counts = {
    all: report.issues.length,
    revoke: report.issues.filter((i) => isProblem(i) && (i.severity === "critical" || i.severity === "high")).length,
    history: report.issues.filter((i) => i.inHistory).length,
    public: report.issues.filter((i) => i.publicByDesign || i.onlyIgnored).length,
  };
  const shown = report.issues.filter((i) =>
    filter === "all" ? true : filter === "revoke" ? isProblem(i) && (i.severity === "critical" || i.severity === "high") : filter === "history" ? i.inHistory : i.publicByDesign || i.onlyIgnored,
  );

  return (
    <div className="report">
      <Verdict report={report} />
      <div className="report__layout">
        <div className="report__main">
          {report.issues.length > 0 && (
            <div className="filters" role="tablist" aria-label="Filter findings">
              {(
                [
                  ["all", "All"],
                  ["revoke", "Revoke now"],
                  ["history", "In history"],
                  ["public", "Public or safe"],
                ] as Array<[Filter, string]>
              ).map(([f, label]) => (
                <button key={f} role="tab" aria-selected={filter === f} className={`filter${filter === f ? " is-on" : ""}`} onClick={() => setFilter(f)} disabled={!counts[f] && f !== "all"}>
                  {label} <span className="mono">{counts[f]}</span>
                </button>
              ))}
            </div>
          )}
          {report.issues.length === 0 ? (
            <div className="empty card">
              <p className="display">Clean.</p>
              <p>No keys, tokens or passwords matched any of Hush&apos;s rules. That is not a guarantee: custom secrets with no known shape can slip past any scanner. Keep secrets in .env and keep .env in .gitignore.</p>
            </div>
          ) : (
            <div className="issues">
              {shown.map((i, n) => (
                <IssueCard key={i.key} issue={i} report={report} defaultOpen={n === 0 && filter === "all"} />
              ))}
            </div>
          )}
          {report.notes.length > 0 && (
            <ul className="notes">
              {report.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </div>
        <FixKit report={report} onReset={onReset} />
      </div>
    </div>
  );
}

export function FixKit({ report, onReset }: { report: Report; onReset?: () => void }) {
  const prompt = useMemo(() => oxcodePrompt(report), [report]);
  const gi = useMemo(() => gitignorePatch(report), [report]);
  const envEx = useMemo(() => envExample(report), [report]);
  const repl = useMemo(() => replacementsFile(report.issues), [report]);
  const hist = useMemo(() => historyCommands(report), [report]);
  const needsHistory = report.issues.some((i) => i.inHistory && isProblem(i));
  const cli = 'oxcode "Follow the plan in hush-fix.md"';
  const slug = report.target.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "project";

  return (
    <aside className="kit" aria-label="Fix kit">
      <div className="kit__head">
        <span className="eyebrow">Fix kit</span>
        <p>Everything Hush wrote for you. Nothing here contains a key unless it says so.</p>
      </div>

      {prompt && (
        <section className="kit__sec kit__sec--ox">
          <h4>
            <span className="kit__n mono">01</span> Fix it with OxCode
          </h4>
          <p>A plan for the OxCode agent: every file and line, no secret values. Save it in your project, then run:</p>
          <div className="cmd">
            <code className="mono">{cli}</code>
            <CopyButton text={cli} className="copy-mini" />
          </div>
          <details className="kit__peek">
            <summary>Read the plan</summary>
            <pre className="mono">{prompt}</pre>
          </details>
          <div className="kit__row">
            <button className="btn btn--signal btn--sm" onClick={() => download("hush-fix.md", prompt, "text/markdown")}>
              Download hush-fix.md
            </button>
            <CopyButton text={prompt} label="Copy plan" />
          </div>
        </section>
      )}

      {gi && (
        <section className="kit__sec">
          <h4>
            <span className="kit__n mono">02</span> Add to .gitignore
          </h4>
          <pre className="mono">{gi.trim()}</pre>
          <CopyButton text={gi} />
        </section>
      )}

      {envEx && (
        <section className="kit__sec">
          <h4>
            <span className="kit__n mono">03</span> .env.example
          </h4>
          <p>Commit this instead of .env, so teammates know which keys to set.</p>
          <pre className="mono">{envEx.trim()}</pre>
          <div className="kit__row">
            <CopyButton text={envEx} />
            <button className="btn btn--ghost btn--sm" onClick={() => download(".env.example", envEx)}>
              Download
            </button>
          </div>
        </section>
      )}

      {needsHistory && (
        <section className="kit__sec">
          <h4>
            <span className="kit__n mono">04</span> Clean the history
          </h4>
          <p>Only after revoking. This rewrites every commit and needs a force push.</p>
          <pre className="mono">{hist}</pre>
          <div className="kit__row">
            <CopyButton text={hist} label="Copy commands" />
            {repl && (
              <button className="btn btn--ghost btn--sm" onClick={() => download("hush-replacements.txt", repl)}>
                Replacements file
              </button>
            )}
          </div>
          {repl && <p className="kit__warn">The replacements file contains your real keys so git can find them. Delete it when you are done.</p>}
        </section>
      )}

      <section className="kit__sec">
        <h4>
          <span className="kit__n mono">{needsHistory ? "05" : "04"}</span> Export
        </h4>
        <p>A Markdown report for your team. Values are redacted.</p>
        <div className="kit__row">
          <button className="btn btn--ghost btn--sm" onClick={() => download(`hush-report-${slug}.md`, markdownReport(report), "text/markdown")}>
            Download report
          </button>
          {onReset && (
            <button className="btn btn--ghost btn--sm" onClick={onReset}>
              New scan
            </button>
          )}
        </div>
      </section>
    </aside>
  );
}
