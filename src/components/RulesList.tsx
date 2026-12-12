"use client";

import { useMemo, useState } from "react";

type R = { id: string; name: string; provider: string; category: string; severity: string; what: string; rotate?: string; shape: string };
type F = { id: string; name: string; severity: string; what: string };

const ORDER = ["AI", "Payments", "Cloud", "Database", "Code & CI", "Messaging", "Auth", "Generic"];
const SEV: Record<string, string> = { critical: "chip--signal", high: "chip--signal", medium: "chip--amber", info: "chip--info" };
const SEV_LABEL: Record<string, string> = { critical: "Critical", high: "High", medium: "Check", info: "Public" };

export function RulesList({ rules, files }: { rules: R[]; files: F[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rules.filter((r) => `${r.name} ${r.provider} ${r.category} ${r.what}`.toLowerCase().includes(s)) : rules;
  }, [q, rules]);
  const groups = ORDER.map((c) => ({ c, items: shown.filter((r) => r.category === c) })).filter((g) => g.items.length);

  return (
    <div>
      <div className="rules-tools">
        <input className="input" placeholder="Search: razorpay, gemini, database…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search rules" />
        <span className="mono" style={{ color: "var(--muted)", fontSize: 13 }}>
          {shown.length} of {rules.length}
        </span>
      </div>
      {groups.map((g) => (
        <section className="rules-group" key={g.c}>
          <h2>
            {g.c} <span className="mono">{g.items.length}</span>
          </h2>
          <div className="rules-table">
            {g.items.map((r) => (
              <div className="rule" key={r.id}>
                <div className="rule__name">
                  <strong>{r.name}</strong>
                  <span>{r.provider}</span>
                  <div style={{ marginTop: 8 }}>
                    <span className={`chip ${SEV[r.severity]}`}>{SEV_LABEL[r.severity]}</span>
                  </div>
                </div>
                <code className="rule__shape mono">{r.shape}</code>
                <p className="rule__what">{r.what}</p>
                {r.rotate ? (
                  <a className="rule__link" href={r.rotate} target="_blank" rel="noreferrer">
                    Revoke ↗
                  </a>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
      {!q && (
        <section className="rules-group">
          <h2>
            Files <span className="mono">{files.length}</span>
          </h2>
          <div className="rules-table">
            {files.map((f) => (
              <div className="rule" key={f.id}>
                <div className="rule__name">
                  <strong>{f.name}</strong>
                  <div style={{ marginTop: 8 }}>
                    <span className={`chip ${SEV[f.severity]}`}>{SEV_LABEL[f.severity]}</span>
                  </div>
                </div>
                <span />
                <p className="rule__what">{f.what}</p>
                <span />
              </div>
            ))}
          </div>
        </section>
      )}
      {!groups.length && <p style={{ color: "var(--muted)" }}>No rule matches “{q}”. Hush also flags anything named like a secret that looks random.</p>}
    </div>
  );
}
