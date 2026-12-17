// One-click examples for the paste scanner: real-world situations, made-up keys.
// Keys are assembled at runtime from pieces (like demo.ts), so this file contains no
// complete key pattern and other scanners stay quiet. None of these keys are real.

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const rand = rng(20261217);
const pick = (chars: string, n: number) => Array.from({ length: n }, () => chars[Math.floor(rand() * chars.length)]).join("");
const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const az = "abcdefghijklmnopqrstuvwxyz";
const D = "0123456789";
const ALNUM = AZ + az + D;
const URLSAFE = ALNUM + "-_";

export interface Example {
  id: string;
  label: string;
  who: string;
  /** Where the text would live; decides the context checks (client code, .env, MCP config). */
  path: string;
  text: string;
}

let cache: Example[] | null = null;

export function examples(): Example[] {
  if (cache) return cache;
  const gemini = ["AI", "za", "Sy", pick(URLSAFE, 33)].join("");
  const openai = ["sk", "proj", pick(URLSAFE, 28) + ["T3", "Blbk", "FJ"].join("") + pick(URLSAFE, 28)].join("-");
  const gh = ["gh", "p_", pick(ALNUM, 36)].join("");
  const notion = ["nt", "n_", pick(ALNUM, 46)].join("");
  const rzpId = ["rzp", "live", pick(ALNUM, 14)].join("_");
  const rzpSecret = pick(ALNUM, 24);
  const msg91 = pick(D, 6) + pick(ALNUM, 18);
  const awsId = ["AK", "IA", pick(AZ + "234567", 16)].join("");
  const awsSecret = pick(ALNUM + "/+", 40);
  const flaskSecret = pick(ALNUM, 32);
  const mongoPass = pick(ALNUM, 14);
  const fbKey = ["AI", "za", "Sy", pick(URLSAFE, 33)].join("");

  cache = [
    {
      id: "vibe",
      label: "Vibe-coded Next.js app",
      who: "AI wrote it, it works, it's about to go public",
      path: "app/chat/page.tsx",
      text: `"use client";
import { GoogleGenerativeAI } from "@google/generative-ai";
import OpenAI from "openai";

// the agent said this was fine for now
const genAI = new GoogleGenerativeAI("${gemini}");
const openai = new OpenAI({ apiKey: "${openai}", dangerouslyAllowBrowser: true });

export default function Chat() {
  return <main>Ask me anything</main>;
}
`,
    },
    {
      id: "mcp",
      label: "Cursor MCP config",
      who: "Committed so the whole team gets the same AI tools",
      path: ".cursor/mcp.json",
      text: `{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": { "GITHUB_PERSONAL_ACCESS_TOKEN": "${gh}" }
    },
    "notion": {
      "command": "npx",
      "args": ["-y", "@notionhq/notion-mcp-server"],
      "env": { "NOTION_TOKEN": "${notion}" }
    },
    "supabase": {
      "command": "npx",
      "args": ["-y", "@supabase/mcp-server-supabase"],
      "env": { "SUPABASE_ACCESS_TOKEN": "\${env:SUPABASE_ACCESS_TOKEN}" }
    }
  }
}
`,
    },
    {
      id: "razorpay",
      label: "Razorpay checkout + OTP",
      who: "A small Indian business taking payments",
      path: "server/payments.js",
      text: `const Razorpay = require("razorpay");

const razorpay = new Razorpay({
  key_id: "${rzpId}",
  key_secret: "${rzpSecret}",
});

// send the order OTP over SMS
const MSG91_AUTH_KEY = "${msg91}";
`,
    },
    {
      id: "flask",
      label: "College project (Flask)",
      who: "A final-year project going on the CV",
      path: "app.py",
      text: `from flask import Flask
import boto3
from pymongo import MongoClient

app = Flask(__name__)
app.config["SECRET_KEY"] = "${flaskSecret}"

db = MongoClient("mongodb+srv://admin:${mongoPass}@cluster0.campus.mongodb.net/attendance")

s3 = boto3.client(
    "s3",
    aws_access_key_id="${awsId}",
    aws_secret_access_key="${awsSecret}",
)
`,
    },
    {
      id: "firebase",
      label: "Firebase config (safe)",
      who: "Hush doesn't cry wolf",
      path: "src/lib/firebase.ts",
      text: `import { initializeApp } from "firebase/app";

// Firebase web keys are meant to be public. Security comes from your rules.
export const app = initializeApp({
  apiKey: "${fbKey}",
  authDomain: "attendance-app.firebaseapp.com",
  projectId: "attendance-app",
  storageBucket: "attendance-app.appspot.com",
});
`,
    },
  ];
  return cache;
}
