"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Report } from "@/engine/types.ts";
import { IssueCard } from "./ReportView";

/** Three real cards from the demo report, produced by the same engine as a real scan. */
export function DemoPreview() {
  const [report, setReport] = useState<Report | null>(null);
  useEffect(() => {
    import("@/engine/sources/demo.ts").then((m) => m.scanDemo(() => {}, { fast: true })).then(setReport);
  }, []);
  if (!report) return <div className="demo-preview demo-preview--loading card" aria-busy="true" />;
  const pick = [
    report.issues.find((i) => i.historyOnly),
    report.issues.find((i) => i.clientSide && !i.publicByDesign),
    report.issues.find((i) => i.publicByDesign && i.severity === "medium"),
  ].filter(Boolean) as Report["issues"];
  return (
    <div className="demo-preview">
      <div className="demo-preview__bar">
        <span className="mono">chai-chat · demo project · {report.issues.length} findings</span>
        <Link href="/scan?demo=1" className="btn btn--sm btn--ghost">
          Open the full report <span className="arrow">→</span>
        </Link>
      </div>
      <div className="issues">
        {pick.map((i, n) => (
          <IssueCard key={i.key} issue={i} report={report} defaultOpen={n === 0} />
        ))}
      </div>
    </div>
  );
}
