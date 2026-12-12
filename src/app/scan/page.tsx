import type { Metadata } from "next";
import { Scanner } from "@/components/Scanner";

export const metadata: Metadata = {
  title: "Scan",
  description: "Scan a folder, a public GitHub repo, a live site or a pasted .env for leaked keys.",
};

export default function ScanPage() {
  return (
    <div className="wrap">
      <header className="page-head scan-head">
        <span className="eyebrow">
          <span className="dot" /> Scan
        </span>
        <h1 className="display">What are you about to publish?</h1>
        <p className="lede">Pick what to check. Folder scans happen entirely in this tab, so your code and your keys stay on your laptop.</p>
      </header>
      <Scanner />
    </div>
  );
}
