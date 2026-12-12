import type { Metadata } from "next";
import { RulesList } from "@/components/RulesList";
import { FILE_RULES, RULES } from "@/engine/rules.ts";

export const metadata: Metadata = {
  title: "What it finds",
  description: "Every kind of key, token and file Hush looks for, what a stranger can do with each, and where to revoke it.",
};

export default function RulesPage() {
  const rules = RULES.map((r) => ({ id: r.id, name: r.name, provider: r.provider, category: r.category, severity: r.severity, what: r.what, rotate: r.rotate, shape: r.shape }));
  const files = FILE_RULES.map((f) => ({ id: f.id, name: f.name, severity: f.severity, what: f.what }));
  return (
    <div className="wrap">
      <header className="page-head">
        <span className="eyebrow">
          <span className="dot" /> {RULES.length + FILE_RULES.length} rules
        </span>
        <h1 className="display">What Hush looks for.</h1>
        <p className="lede">
          Each rule knows a key&apos;s shape, checks that the match is random enough to be real, and reads the code around it. A Firebase key next to <code className="inline">authDomain</code> is public by design. The same key next to <code className="inline">GoogleGenerativeAI</code> is a Gemini key on your bill.
        </p>
      </header>
      <RulesList rules={rules} files={files} />
    </div>
  );
}
