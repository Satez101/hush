"use client";

import { examples, type Example } from "@/engine/sources/examples.ts";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Report } from "@/engine/types.ts";
import { ReportView } from "./ReportView";

type Tab = "folder" | "repo" | "site" | "paste";
type P = { phase: string; detail?: string; done?: number; total?: number };

const TABS: Array<{ id: Tab; label: string; hint: string }> = [
  { id: "folder", label: "Folder", hint: "Your project and its full git history. Offline." },
  { id: "repo", label: "GitHub repo", hint: "Any public repo: files and recent commits." },
  { id: "site", label: "Live site", hint: "What your visitors' browsers download." },
  { id: "paste", label: "Paste", hint: "A .env file or a snippet. Instant." },
];

export function Scanner() {
  const [tab, setTab] = useState<Tab>("folder");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<P | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [drag, setDrag] = useState(false);
  const [repo, setRepo] = useState("");
  const [history, setHistory] = useState(true);
  const [site, setSite] = useState("");
  const [consent, setConsent] = useState(false);
  const [paste, setPaste] = useState("");
  const [example, setExample] = useState<Example | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);
  const lastPhase = useRef("");

  const onProgress = useCallback((p: P) => {
    setProgress(p);
    if (p.phase !== lastPhase.current) {
      lastPhase.current = p.phase;
      setLog((l) => [...l.slice(-6), p.phase]);
    }
  }, []);

  const run = useCallback(
    async (job: () => Promise<Report>) => {
      setBusy(true);
      setError(null);
      setReport(null);
      setLog([]);
      lastPhase.current = "";
      setProgress({ phase: "Starting" });
      try {
        const r = await job();
        setReport(r);
        requestAnimationFrame(() => reportRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      } catch (e) {
        setError((e as Error).message || "Something went wrong.");
      } finally {
        setBusy(false);
        setProgress(null);
      }
    },
    [],
  );

  const runDemo = useCallback(() => {
    run(async () => (await import("@/engine/sources/demo.ts")).scanDemo(onProgress));
  }, [run, onProgress]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const t = q.get("tab") as Tab | null;
    if (t && TABS.some((x) => x.id === t)) setTab(t);
    if (q.get("demo") === "1") runDemo();
    const ex = examples().find((x) => x.id === q.get("example"));
    if (ex) loadExample(ex);
    const r = q.get("repo");
    if (r) {
      setTab("repo");
      setRepo(r);
    }
  }, [runDemo]);

  const scanFiles = (getFiles: () => Promise<import("@/engine/sources/folder.ts").VFile[]>) =>
    run(async () => {
      const mod = await import("@/engine/sources/folder.ts");
      onProgress({ phase: "Listing files" });
      const files = await getFiles();
      if (!files.length) throw new Error("That folder looks empty.");
      return mod.scanFolder(files, onProgress);
    });

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    if (busy) return;
    const items = e.dataTransfer.items;
    scanFiles(async () => (await import("@/engine/sources/folder.ts")).filesFromDrop(items));
  };

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files;
    if (!list?.length) return;
    scanFiles(async () => (await import("@/engine/sources/folder.ts")).filesFromInput(list));
    e.target.value = "";
  };

  const scanRepo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repo.trim()) return;
    run(async () => (await import("@/engine/sources/github.ts")).scanGitHub(repo, onProgress, { history }));
  };

  const scanSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!site.trim() || !consent) return;
    run(async () => {
      onProgress({ phase: "Downloading the page and its scripts" });
      const r = await fetch("/api/site", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: site, consent }) });
      const j = await r.json().catch(() => ({ error: "The scan failed." }));
      if (!r.ok) throw new Error(j.error ?? "The scan failed.");
      return j as Report;
    });
  };

  // Paste: scan as you type.
  useEffect(() => {
    if (tab !== "paste") return;
    if (!paste.trim()) {
      setReport(null);
      return;
    }
    const t = setTimeout(async () => {
      const { scanPaste } = await import("@/engine/sources/demo.ts");
      setError(null);
      const ex = example && example.text === paste ? example : null;
      const r = await scanPaste(paste, ex ? ex.path : undefined);
      setReport(ex ? { ...r, target: `${ex.label} · ${ex.path}` } : r);
    }, 220);
    return () => clearTimeout(t);
  }, [paste, tab, example]);

  const loadExample = (ex: Example) => {
    setTab("paste");
    setExample(ex);
    setPaste(ex.text);
  };

  const pct = progress?.total ? Math.round(((progress.done ?? 0) / progress.total) * 100) : null;

  return (
    <div className="scanner">
      <div className="tabs" role="tablist" aria-label="What to scan">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            className={`tab${tab === t.id ? " is-on" : ""}`}
            onClick={() => {
              setTab(t.id);
              setError(null);
              if (t.id === "paste" || tab === "paste") setReport(null);
            }}
            disabled={busy}
          >
            <span className="tab__label">{t.label}</span>
            <span className="tab__hint">{t.hint}</span>
          </button>
        ))}
      </div>

      <div className="panel card">
        {tab === "folder" && (
          <div
            className={`drop${drag ? " is-drag" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
          >
            <div className="drop__art" aria-hidden>
              <span className="drop__sheet" />
              <span className="drop__sheet" />
              <span className="drop__sheet" />
            </div>
            <p className="display drop__title">Drop your project folder</p>
            <p className="drop__sub">
              Include the hidden <code className="inline">.git</code> folder and Hush reads every commit too. <code className="inline">node_modules</code> is skipped. Nothing is uploaded: this works with your Wi-Fi off.
            </p>
            <label className="btn">
              Choose a folder
              <input type="file" className="sr-only" onChange={onPick} disabled={busy} {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} />
            </label>
          </div>
        )}

        {tab === "repo" && (
          <form className="form" onSubmit={scanRepo}>
            <label className="field">
              <span className="field__label">Public GitHub repo</span>
              <input className="input mono" placeholder="github.com/owner/repo" value={repo} onChange={(e) => setRepo(e.target.value)} disabled={busy} spellCheck={false} autoComplete="off" />
            </label>
            <label className="check-row">
              <input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} />
              <span>Read the newest 200 commits too, not just the current files</span>
            </label>
            <div className="form__row">
              <button className="btn btn--signal" disabled={busy || !repo.trim()}>
                Scan repo <span className="arrow">→</span>
              </button>
              <span className="form__note">Files come straight from GitHub to this tab. Private repo? Use the folder scan.</span>
            </div>
          </form>
        )}

        {tab === "site" && (
          <form className="form" onSubmit={scanSite}>
            <label className="field">
              <span className="field__label">Your live site</span>
              <input className="input mono" placeholder="https://your-project.vercel.app" value={site} onChange={(e) => setSite(e.target.value)} disabled={busy} spellCheck={false} autoComplete="off" inputMode="url" />
            </label>
            <label className="check-row">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>This is my site, or I have permission to test it.</span>
            </label>
            <div className="form__row">
              <button className="btn btn--signal" disabled={busy || !site.trim() || !consent}>
                Scan site <span className="arrow">→</span>
              </button>
              <span className="form__note">Reads the page, its scripts, and checks /.env and /.git. Results are redacted on the server. Nothing is stored.</span>
            </div>
          </form>
        )}

        {tab === "paste" && (
          <div className="form">
            <div className="examples" role="group" aria-label="Real-world examples">
              <span className="examples__label mono">Try a real-world example</span>
              <div className="examples__row">
                {examples().map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    className={`example${example?.id === ex.id && example.text === paste ? " is-on" : ""}`}
                    onClick={() => loadExample(ex)}
                  >
                    <span className="example__name">{ex.label}</span>
                    <span className="example__who">{ex.who}</span>
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span className="field__label">Paste a .env file or any code</span>
              <textarea
                className="input input--area mono"
                placeholder={"OPENAI_API_KEY=…\nDATABASE_URL=postgres://…"}
                value={paste}
                onChange={(e) => setPaste(e.target.value)}
                spellCheck={false}
                rows={8}
              />
            </label>
            <p className="form__note">Checked as you type, in this tab. Clear the box when you are done.</p>
          </div>
        )}

        <div className="panel__foot">
          <span>No project handy?</span>
          <button className="linkbtn" onClick={runDemo} disabled={busy}>
            Scan the demo project
          </button>
          <span className="panel__foot-note">a made-up chat app full of fake leaks</span>
        </div>
      </div>

      {busy && progress && (
        <div className="console card" role="status" aria-live="polite">
          <div className="console__top">
            <span className="console__pulse" aria-hidden />
            <strong>{progress.phase}</strong>
            {pct !== null && (
              <span className="mono console__count">
                {progress.done?.toLocaleString("en-IN")} / {progress.total?.toLocaleString("en-IN")}
              </span>
            )}
          </div>
          <div className="console__bar">
            <div className="console__fill" style={{ width: pct !== null ? `${pct}%` : "35%" }} data-indeterminate={pct === null || undefined} />
          </div>
          <div className="console__log mono">
            {log.slice(0, -1).map((l) => (
              <div key={l} className="console__done">
                ✓ {l}
              </div>
            ))}
            {progress.detail && <div className="console__detail">{progress.detail}</div>}
          </div>
        </div>
      )}

      {error && (
        <div className="error card" role="alert">
          <strong>Couldn&apos;t finish the scan.</strong> {error}
        </div>
      )}

      <div ref={reportRef} className="report-anchor">
        {report && !busy && <ReportView report={report} onReset={tab === "paste" ? () => setPaste("") : () => setReport(null)} />}
      </div>
    </div>
  );
}
