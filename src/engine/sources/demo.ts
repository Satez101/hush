// A made-up project with made-up keys, so anyone can see a full report in one click.
// The keys are assembled at runtime from pieces, so this source file contains no
// complete key pattern (GitHub push protection and other scanners stay quiet).
// None of these keys are real or have ever been valid.

import { buildReport, Collector, emptyStats } from "../collect.ts";
import { gitignoreGaps } from "../fixes.ts";
import { fileRuleFor, scanText } from "../scan.ts";
import type { CommitInfo, Report } from "../types.ts";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const rand = rng(20261211);
const pick = (chars: string, n: number) => Array.from({ length: n }, () => chars[Math.floor(rand() * chars.length)]).join("");
const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const az = "abcdefghijklmnopqrstuvwxyz";
const D = "0123456789";
const ALNUM = AZ + az + D;
const URLSAFE = ALNUM + "-_";
const b64url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function demoKeys() {
  const T3 = ["T3", "Blbk", "FJ"].join("");
  return {
    openai: ["sk", "proj", pick(URLSAFE, 28) + T3 + pick(URLSAFE, 28)].join("-"),
    gemini: ["AI", "za", "Sy", pick(URLSAFE, 33)].join(""),
    firebase: ["AI", "za", "Sy", pick(URLSAFE, 33)].join(""),
    rzpId: ["rzp", "live", pick(ALNUM, 14)].join("_"),
    rzpSecret: pick(ALNUM, 24),
    supabaseService: [b64url('{"alg":"HS256","typ":"JWT"}'), b64url(`{"iss":"supabase","ref":"chaichat${pick(az, 8)}","role":"service_role","iat":1765400000,"exp":2080976000}`), pick(URLSAFE, 43)].join("."),
    supabaseAnon: [b64url('{"alg":"HS256","typ":"JWT"}'), b64url(`{"iss":"supabase","ref":"chaichat${pick(az, 8)}","role":"anon","iat":1765400000,"exp":2080976000}`), pick(URLSAFE, 43)].join("."),
    mongoPass: pick(ALNUM, 16),
    github: ["gh", "p_", pick(ALNUM, 36)].join(""),
    telegram: `${pick(D, 10)}:${["A", "A"].join("")}${pick(URLSAFE, 33)}`,
    linear: ["lin", "api", pick(ALNUM, 40)].join("_"),
    mcpInternal: pick(ALNUM, 32),
  };
}

interface DemoCommit {
  info: CommitInfo;
  files: Record<string, string>;
}

export function demoProject() {
  const k = demoKeys();
  const day = (d: number, h: number) => new Date(Date.UTC(2026, 11, 11, 12 + h, d * 7)).toISOString();
  const c = (sha: string, message: string, date: string): CommitInfo => ({ sha, message, date, author: "team-chaichat" });

  const aiV1 = `import OpenAI from "openai";

// TODO move this somewhere safe before demo
const client = new OpenAI({ apiKey: "${k.openai}" });

export async function reply(question: string) {
  const res = await client.chat.completions.create({
    model: "gpt-4.1-mini",
    messages: [{ role: "user", content: question }],
  });
  return res.choices[0].message.content;
}
`;
  const aiV2 = aiV1.replace(`"${k.openai}"`, "process.env.OPENAI_API_KEY").replace("// TODO move this somewhere safe before demo\n", "");

  const commits: DemoCommit[] = [
    {
      info: c("3f9c2a17be41d0c6a8e2f5b19d7c03e4a6b8f210", "init: chai chat bot for the tea stall", day(0, 0)),
      files: {
        "package.json": `{\n  "name": "chai-chat",\n  "private": true,\n  "scripts": { "dev": "next dev" }\n}\n`,
        "src/lib/ai.ts": aiV1,
        "README.md": "# Chai Chat\nOrder chai on WhatsApp-style chat. Built at Rack It Up 2026.\n",
      },
    },
    {
      info: c("8a41d6e09c3b7f25e1d84a6c2b90f3e7d15a4c88", "add razorpay checkout", day(0, 5)),
      files: {
        "src/lib/payments.ts": `import Razorpay from "razorpay";

export const razorpay = new Razorpay({
  key_id: "${k.rzpId}",
  key_secret: "${k.rzpSecret}",
});
`,
        "scripts/deploy.sh": `#!/bin/sh
# push build to the team repo
GITHUB_TOKEN="${k.github}"
git push https://$GITHUB_TOKEN@github.com/team-chaichat/chai-chat.git main
`,
      },
    },
    {
      info: c("c27e5b9a14f80d3e6b2a9c71f4d08e5b3a6c9d12", "supabase + env", day(1, 2)),
      files: {
        ".env": `OPENAI_API_KEY=${k.openai}
NEXT_PUBLIC_SUPABASE_URL=https://chaichat.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=${k.supabaseAnon}
SUPABASE_SERVICE_ROLE_KEY=${k.supabaseService}
TELEGRAM_BOT_TOKEN=${k.telegram}
`,
      },
    },
    {
      info: c("e5d18f3b6a29c47e0b1d95a3f6c2e8b47d0a1f63", "move openai key to env", day(1, 4)),
      files: { "src/lib/ai.ts": aiV2, "scripts/deploy.sh": "" },
    },
  ];

  const current: Record<string, string> = {
    "package.json": commits[0].files["package.json"],
    "README.md": commits[0].files["README.md"],
    "src/lib/ai.ts": aiV2,
    "src/lib/payments.ts": commits[1].files["src/lib/payments.ts"],
    ".env": commits[2].files[".env"],
    ".gitignore": "node_modules\n.next\n",
    ".mcp.json": `{
  "mcpServers": {
    "linear": {
      "type": "http",
      "url": "https://mcp.linear.app/mcp",
      "headers": { "Authorization": "Bearer ${k.linear}" }
    },
    "menu-db": {
      "command": "npx",
      "args": ["-y", "chai-menu-mcp"],
      "env": { "MENU_ADMIN_TOKEN": "${k.mcpInternal}" }
    }
  }
}
`,
    "src/app/page.tsx": `"use client";
import { GoogleGenerativeAI } from "@google/generative-ai";

// quick hack for the demo, the model answers menu questions
const genAI = new GoogleGenerativeAI("${k.gemini}");

export default function Page() {
  return <main>Chai Chat</main>;
}
`,
    "src/lib/firebase.ts": `import { initializeApp } from "firebase/app";

export const app = initializeApp({
  apiKey: "${k.firebase}",
  authDomain: "chai-chat-demo.firebaseapp.com",
  projectId: "chai-chat-demo",
  storageBucket: "chai-chat-demo.appspot.com",
});
`,
    "scripts/seed.js": `const { MongoClient } = require("mongodb");
const uri = "mongodb+srv://admin:${k.mongoPass}@cluster0.chai1.mongodb.net/menu";
new MongoClient(uri).connect().then(() => console.log("seeded"));
`,
  };
  return { commits, current };
}

export async function scanDemo(onProgress: (p: { phase: string; detail?: string; done?: number; total?: number }) => void, opts: { fast?: boolean } = {}): Promise<Report> {
  const t0 = performance.now();
  const { commits, current } = demoProject();
  const collector = new Collector(true);
  const stats = emptyStats();
  const envNames: string[] = [];
  const paths = Object.keys(current);
  for (let i = 0; i < paths.length; i++) {
    const p = paths[i];
    onProgress({ phase: "Reading files", detail: p, done: i + 1, total: paths.length });
    if (!opts.fast) await new Promise((r) => setTimeout(r, 70));
    const fr = fileRuleFor(p);
    if (fr) collector.addFile(fr.id, p, { where: "file" });
    const { hits, envNames: n } = scanText(current[p], p);
    envNames.push(...n);
    stats.files++;
    stats.bytes += current[p].length;
    for (const h of hits) collector.addHit(h, { where: "file", path: p });
  }
  for (let i = 0; i < commits.length; i++) {
    const cm = commits[i];
    onProgress({ phase: "Reading every commit", detail: cm.info.message, done: i + 1, total: commits.length });
    if (!opts.fast) await new Promise((r) => setTimeout(r, 160));
    for (const [p, text] of Object.entries(cm.files)) {
      const fr = fileRuleFor(p);
      if (fr) collector.addFile(fr.id, p, { where: "history", commit: cm.info, change: "added" });
      for (const h of scanText(text, p).hits) collector.addHit(h, { where: "history", path: p, commit: cm.info, change: "added" });
      stats.blobs++;
    }
  }
  stats.commits = commits.length;
  stats.ms = Math.round(performance.now() - t0);
  return buildReport("demo", "chai-chat (demo project)", collector.finish(true), stats, ["This is a made-up project. Every key in it is fake."], {
    envFilesTracked: [".env"],
    gitignoreMissing: gitignoreGaps(current[".gitignore"]),
    hasGitignore: true,
    historyScanned: true,
    isPublic: false,
    envNames,
  });
}

export async function scanPaste(text: string, name = "pasted text"): Promise<Report> {
  const collector = new Collector(true);
  const path = /^\s*[A-Z_][A-Z0-9_]*\s*=/m.test(text) && !/[;{}()]/.test(text.slice(0, 400)) ? ".env" : name;
  const { hits, envNames } = scanText(text, path);
  for (const h of hits) collector.addHit(h, { where: "file", path });
  const stats = { ...emptyStats(), files: 1, bytes: text.length };
  return buildReport("paste", path === ".env" ? "pasted .env" : "pasted text", collector.finish(false), stats, [], { envNames, hasGitignore: true });
}
