// What Hush looks for. Each rule names the provider, says in plain words what a
// stranger can do with the key, and links to the page where you revoke it.
// Shapes are written already redacted, so this file never contains a full key.

import type { Refined, Rule, RuleContext } from "./types.ts";
import { decodeJwt, entropy, isPlaceholder, toEnvName } from "./util.ts";

const near = (ctx: RuleContext, re: RegExp) => re.test(ctx.around);

/** Config files of AI coding agents and MCP clients (Claude Code, Cursor, VS Code, Windsurf, Cline, Gemini CLI, Kiro, Roo). */
export const AI_CONFIG =
  /(^|\/)(\.?mcp\.json|mcp_config\.json|mcp_settings\.json|cline_mcp_settings\.json|claude_desktop_config\.json|\.claude\/settings(\.local)?\.json|\.gemini\/settings\.json|\.kiro\/settings\/mcp\.json|\.continue\/config\.json)$/i;

const dbRefine = (secret: string, ctx: RuleContext): Refined | false | undefined => {
  if (isPlaceholder(secret)) return false;
  if (/^(password|pass|pwd|root|admin|user|postgres|secret)$/i.test(secret)) return { severity: "medium", note: "A default password. Fine for local Docker, never for a real database." };
  if (/@(localhost|127\.0\.0\.1|0\.0\.0\.0|host\.docker\.internal|db|database|postgres|mysql|mongo|redis)(:\d+)?[/"'\s?]/i.test(ctx.around)) {
    return { severity: "medium", note: "Points at a local or Docker database, so the risk is lower. Still keep it out of git." };
  }
  return;
};

export const RULES: Rule[] = [
  // ───────────────────────────── AI ─────────────────────────────
  {
    id: "openai",
    name: "OpenAI API key",
    provider: "OpenAI",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>sk-(?:(?:proj|svcacct|admin)-)?[A-Za-z0-9_-]{16,}T3BlbkFJ[A-Za-z0-9_-]{16,})/g,
    keywords: ["t3blbkfj"],
    what: "Anyone can call GPT models on your account. Bots search public code for keys like this, and the bill is yours.",
    rotate: "https://platform.openai.com/api-keys",
    envName: "OPENAI_API_KEY",
    shape: "sk-proj-Ab••••••••T3Bl••••••••wXyZ",
  },
  {
    id: "openai-project",
    name: "OpenAI project key",
    provider: "OpenAI",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>sk-(?:proj|svcacct|admin)-[A-Za-z0-9_-]{40,})/g,
    keywords: ["sk-proj-", "sk-svcacct-", "sk-admin-"],
    minEntropy: 4,
    what: "Anyone can call GPT models on your account and spend your credits.",
    rotate: "https://platform.openai.com/api-keys",
    envName: "OPENAI_API_KEY",
    shape: "sk-proj-Ab••••••••wXyZ",
  },
  {
    id: "anthropic",
    name: "Anthropic API key",
    provider: "Anthropic",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>sk-ant-(?:api|admin)\d{2}-[A-Za-z0-9_-]{60,})/g,
    keywords: ["sk-ant-"],
    what: "Anyone can call Claude models on your account and spend your credits.",
    rotate: "https://console.anthropic.com/settings/keys",
    envName: "ANTHROPIC_API_KEY",
    shape: "sk-ant-api03-Ab••••••••wXyZ",
  },
  {
    id: "google-api",
    name: "Google API key",
    provider: "Google Cloud / Gemini",
    category: "AI",
    severity: "high",
    pattern: /\b(?<s>AIza[0-9A-Za-z_-]{35})(?![0-9A-Za-z_-])/g,
    keywords: ["aiza"],
    what: "A Google Cloud key. If the Gemini (Generative Language) API is turned on in the same project, anyone can run Gemini on your bill with it.",
    rotate: "https://console.cloud.google.com/apis/credentials",
    envName: "GEMINI_API_KEY",
    shape: "AIzaSy••••••••wXyZ",
    refine: (_s, ctx) => {
      if (near(ctx, /gemini|generativelanguage|genai|google[_-]?ai|GoogleGenerativeAI/i)) {
        return { severity: "critical", name: "Gemini API key", provider: "Google Gemini", envName: "GEMINI_API_KEY" };
      }
      if (near(ctx, /firebase|authDomain|messagingSenderId|storageBucket|appId/i)) {
        return {
          severity: "medium",
          name: "Firebase web config key",
          provider: "Firebase",
          publicByDesign: true,
          envName: "NEXT_PUBLIC_FIREBASE_API_KEY",
          note: "Firebase web keys are meant to be public; your Security Rules protect the data. Two checks: restrict this key to the Firebase APIs in Google Cloud (so nobody can call Gemini or Maps with it), and make sure your Firestore/Storage rules are not open.",
        };
      }
      if (near(ctx, /maps\.googleapis|google\.maps|places|geocod/i)) {
        return { severity: "medium", name: "Google Maps key", provider: "Google Maps", publicByDesign: true, envName: "NEXT_PUBLIC_GOOGLE_MAPS_KEY", note: "Maps keys run in the browser. Restrict it to your website's address (HTTP referrer) in Google Cloud so nobody else can bill you." };
      }
      return;
    },
  },
  {
    id: "groq",
    name: "Groq API key",
    provider: "Groq",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>gsk_[A-Za-z0-9]{48,56})\b/g,
    keywords: ["gsk_"],
    what: "Anyone can run models on your Groq account.",
    rotate: "https://console.groq.com/keys",
    envName: "GROQ_API_KEY",
    shape: "gsk_Ab••••••••wXyZ",
  },
  {
    id: "openrouter",
    name: "OpenRouter API key",
    provider: "OpenRouter",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>sk-or-v1-[a-f0-9]{64})\b/g,
    keywords: ["sk-or-v1-"],
    what: "Anyone can spend your OpenRouter credits on any model.",
    rotate: "https://openrouter.ai/settings/keys",
    envName: "OPENROUTER_API_KEY",
    shape: "sk-or-v1-ab••••••••9f3c",
  },
  {
    id: "huggingface",
    name: "Hugging Face token",
    provider: "Hugging Face",
    category: "AI",
    severity: "high",
    pattern: /\b(?<s>hf_[A-Za-z0-9]{34,40})\b/g,
    keywords: ["hf_"],
    minEntropy: 3.8,
    what: "Read (or write) access to your Hugging Face models, datasets and paid inference.",
    rotate: "https://huggingface.co/settings/tokens",
    envName: "HF_TOKEN",
    shape: "hf_Ab••••••••wXyZ",
  },
  {
    id: "replicate",
    name: "Replicate API token",
    provider: "Replicate",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>r8_[A-Za-z0-9]{37})\b/g,
    keywords: ["r8_"],
    what: "Anyone can run paid models on your Replicate account.",
    rotate: "https://replicate.com/account/api-tokens",
    envName: "REPLICATE_API_TOKEN",
    shape: "r8_Ab••••••••wXyZ",
  },
  {
    id: "xai",
    name: "xAI API key",
    provider: "xAI",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>xai-[A-Za-z0-9]{70,90})\b/g,
    keywords: ["xai-"],
    what: "Anyone can call Grok models on your account.",
    rotate: "https://console.x.ai",
    envName: "XAI_API_KEY",
    shape: "xai-Ab••••••••wXyZ",
  },
  {
    id: "perplexity",
    name: "Perplexity API key",
    provider: "Perplexity",
    category: "AI",
    severity: "critical",
    pattern: /\b(?<s>pplx-[A-Za-z0-9]{40,56})\b/g,
    keywords: ["pplx-"],
    what: "Anyone can spend your Perplexity API credits.",
    rotate: "https://www.perplexity.ai/settings/api",
    envName: "PERPLEXITY_API_KEY",
    shape: "pplx-Ab••••••••wXyZ",
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs API key",
    provider: "ElevenLabs",
    category: "AI",
    severity: "high",
    pattern: /\b(?<s>sk_[a-f0-9]{48})\b/g,
    keywords: ["sk_"],
    what: "Anyone can generate voice on your ElevenLabs plan and use up your characters.",
    rotate: "https://elevenlabs.io/app/settings/api-keys",
    envName: "ELEVENLABS_API_KEY",
    shape: "sk_ab••••••••9f3c",
  },

  // ───────────────────────────── Cloud ─────────────────────────────
  {
    id: "aws-access-key",
    name: "AWS access key ID",
    provider: "AWS",
    category: "Cloud",
    severity: "critical",
    pattern: /\b(?<s>(?:AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16})\b/g,
    keywords: ["akia", "asia", "abia", "acca"],
    what: "Half of an AWS login. With the matching secret key, anyone can run servers on your account. Crypto miners look for exactly this.",
    rotate: "https://console.aws.amazon.com/iam/home#/security_credentials",
    envName: "AWS_ACCESS_KEY_ID",
    shape: "AKIA••••••••WXYZ",
    refine: (s) => (/EXAMPLE$/.test(s) ? false : undefined),
  },
  {
    id: "aws-secret-key",
    name: "AWS secret access key",
    provider: "AWS",
    category: "Cloud",
    severity: "critical",
    pattern: /(?<k>aws_?secret_?(?:access_?)?key)["']?\s*[:=]\s*["']?(?<s>[A-Za-z0-9/+]{40})(?![A-Za-z0-9/+])/gi,
    keywords: ["aws"],
    minEntropy: 4,
    what: "The secret half of an AWS login. Full access to whatever that user can do on your AWS account.",
    rotate: "https://console.aws.amazon.com/iam/home#/security_credentials",
    envName: "AWS_SECRET_ACCESS_KEY",
    shape: "wJalr••••••••EKEY",
    refine: (s) => (/EXAMPLEKEY$/.test(s) ? false : undefined),
  },
  {
    id: "private-key",
    name: "Private key",
    provider: "Crypto key",
    category: "Cloud",
    severity: "critical",
    pattern: /(?<s>-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----)/g,
    keywords: ["private key"],
    what: "A private key is a password that can't be guessed or changed. Whoever has it can log in to your servers or sign as you.",
    envName: "PRIVATE_KEY",
    shape: "BEGIN PRIVATE KEY block",
    refine: (_s, ctx) => {
      if (/"type"\s*:\s*"service_account"|client_email|firebase-adminsdk|gserviceaccount\.com/.test(ctx.around)) {
        return {
          name: "Google service account key",
          provider: "Google Cloud / Firebase Admin",
          rotate: "https://console.cloud.google.com/iam-admin/serviceaccounts",
          envName: "GOOGLE_APPLICATION_CREDENTIALS",
          note: "A service account key gives admin access to your Firebase or Google Cloud project, skipping every security rule. Delete the key in Google Cloud and create a new one.",
        };
      }
      if (/ENCRYPTED/.test(ctx.line)) return { severity: "medium", note: "This private key is encrypted with a passphrase. Lower risk, still don't publish it." };
      return;
    },
  },
  {
    id: "azure-storage",
    name: "Azure Storage connection string",
    provider: "Microsoft Azure",
    category: "Cloud",
    severity: "critical",
    pattern: /AccountKey=(?<s>[A-Za-z0-9+/]{86}==)/g,
    keywords: ["accountkey="],
    what: "Full read and write access to the storage account: every file, every blob.",
    rotate: "https://portal.azure.com/#view/HubsExtension/BrowseResource/resourceType/Microsoft.Storage%2FStorageAccounts",
    envName: "AZURE_STORAGE_CONNECTION_STRING",
    shape: "AccountKey=Ab••••••••wX==",
  },
  {
    id: "digitalocean",
    name: "DigitalOcean token",
    provider: "DigitalOcean",
    category: "Cloud",
    severity: "critical",
    pattern: /\b(?<s>do[po]_v1_[a-f0-9]{64})\b/g,
    keywords: ["dop_v1_", "doo_v1_"],
    what: "Anyone can create and destroy droplets on your account.",
    rotate: "https://cloud.digitalocean.com/account/api/tokens",
    envName: "DIGITALOCEAN_TOKEN",
    shape: "dop_v1_ab••••••••9f3c",
  },
  {
    id: "supabase-secret",
    name: "Supabase secret key",
    provider: "Supabase",
    category: "Database",
    severity: "critical",
    pattern: /\b(?<s>sb_secret_[A-Za-z0-9_-]{20,})/g,
    keywords: ["sb_secret_"],
    what: "Skips Row Level Security. Anyone with it can read, change or delete every row in your database.",
    rotate: "https://supabase.com/dashboard/project/_/settings/api-keys",
    envName: "SUPABASE_SECRET_KEY",
    shape: "sb_secret_Ab••••••••wXyZ",
  },
  {
    id: "supabase-publishable",
    name: "Supabase publishable key",
    provider: "Supabase",
    category: "Database",
    severity: "info",
    pattern: /\b(?<s>sb_publishable_[A-Za-z0-9_-]{20,})/g,
    keywords: ["sb_publishable_"],
    what: "Meant to be public. Your data is only safe if Row Level Security is on for every table.",
    envName: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    shape: "sb_publishable_Ab••••••••wXyZ",
    refine: () => ({ publicByDesign: true }),
  },
  {
    id: "jwt",
    name: "Signed token (JWT)",
    provider: "JWT",
    category: "Auth",
    severity: "medium",
    pattern: /\b(?<s>eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{16,})/g,
    keywords: ["eyj"],
    what: "A signed login token. Depending on what it says inside, it can act as a user or as an admin.",
    envName: "SERVICE_TOKEN",
    shape: "eyJhbGci••••••••.eyJ•••.Ab••wXyZ",
    refine: (s, ctx) => {
      const jwt = decodeJwt(s);
      if (!jwt) return false;
      const p = jwt.payload;
      const role = typeof p.role === "string" ? p.role : undefined;
      const iss = typeof p.iss === "string" ? p.iss : "";
      const isSupabase = iss.includes("supabase") || typeof p.ref === "string" || /supabase/i.test(ctx.around);
      if (isSupabase && role === "service_role") {
        return {
          severity: "critical",
          name: "Supabase service_role key",
          provider: "Supabase",
          rotate: "https://supabase.com/dashboard/project/_/settings/api-keys",
          envName: "SUPABASE_SERVICE_ROLE_KEY",
          note: "The token itself says role: service_role. It skips Row Level Security, so anyone with it can read, change or delete every row in your database.",
        };
      }
      if (isSupabase && role === "anon") {
        return {
          severity: "info",
          name: "Supabase anon key",
          provider: "Supabase",
          publicByDesign: true,
          envName: "NEXT_PUBLIC_SUPABASE_ANON_KEY",
          note: "The anon key is meant to be public. Your data is only safe if Row Level Security is on for every table.",
        };
      }
      const exp = typeof p.exp === "number" ? p.exp : undefined;
      if (exp && exp * 1000 < Date.now() - 86400000 * 365) return false; // long expired test token
      if (!exp) return { note: "This token never expires, so it works until its signing key changes." };
      return;
    },
  },
  {
    id: "mongodb",
    name: "MongoDB connection string",
    provider: "MongoDB",
    category: "Database",
    severity: "critical",
    pattern: /mongodb(?:\+srv)?:\/\/[^:\s/"'@]+:(?<s>[^@\s"'`]{3,})@[^\s"'`/]+/g,
    keywords: ["mongodb"],
    what: "The full address and password of your database. Anyone can read, change or wipe it. Open MongoDB databases get ransomed by bots.",
    rotate: "https://cloud.mongodb.com",
    envName: "MONGODB_URI",
    shape: "mongodb+srv://user:Ab••••@cluster0…",
    refine: dbRefine,
  },
  {
    id: "sql-url",
    name: "Database URL with password",
    provider: "Postgres / MySQL / Redis",
    category: "Database",
    severity: "critical",
    pattern: /\b(?:postgres(?:ql)?|mysql|mariadb|rediss?|amqps?):\/\/[^:\s/"'@]+:(?<s>[^@\s"'`]{3,})@[^\s"'`/]+/g,
    keywords: ["postgres", "mysql", "mariadb", "redis", "amqp"],
    what: "The address and password of your database. Anyone can connect, read every row and delete them.",
    envName: "DATABASE_URL",
    shape: "postgresql://user:Ab••••@db.host:5432/app",
    refine: (s, ctx) => {
      const r = dbRefine(s, ctx);
      if (r === false) return false;
      if (/neon\.tech/.test(ctx.around)) return { ...r, provider: "Neon Postgres", rotate: "https://console.neon.tech" };
      if (/supabase\.(co|com)/.test(ctx.around)) return { ...r, provider: "Supabase Postgres", rotate: "https://supabase.com/dashboard/project/_/settings/database" };
      if (/upstash\.io/.test(ctx.around)) return { ...r, provider: "Upstash Redis", rotate: "https://console.upstash.com" };
      return r;
    },
  },

  // ───────────────────────────── Payments ─────────────────────────────
  {
    id: "razorpay-secret",
    name: "Razorpay key secret",
    provider: "Razorpay",
    category: "Payments",
    severity: "critical",
    pattern: /(?<k>razorpay[_-]?(?:key[_-]?)?secret|key_secret|RAZORPAY_SECRET)["']?\s*[:=]\s*["'`]?(?<s>[A-Za-z0-9]{20,32})(?![A-Za-z0-9])/gi,
    keywords: ["razorpay", "key_secret"],
    minEntropy: 3.6,
    what: "With your Razorpay secret, anyone can create orders, issue refunds and read your customers' payment details through the API.",
    rotate: "https://dashboard.razorpay.com/app/website-app-settings/api-keys",
    envName: "RAZORPAY_KEY_SECRET",
    shape: "Ab••••••••wXyZ",
  },
  {
    id: "razorpay-key-id",
    name: "Razorpay key ID",
    provider: "Razorpay",
    category: "Payments",
    severity: "info",
    pattern: /\b(?<s>rzp_(?:live|test)_[A-Za-z0-9]{14})\b/g,
    keywords: ["rzp_"],
    what: "The public half of your Razorpay keys. It is used in checkout, so it is fine in the browser. The matching key secret is not.",
    envName: "NEXT_PUBLIC_RAZORPAY_KEY_ID",
    shape: "rzp_live_Ab••••wXyZ",
    refine: (s) => ({ publicByDesign: true, note: s.startsWith("rzp_live") ? "This is a live-mode key ID. Make sure the key secret is never next to it in code." : undefined }),
  },
  {
    id: "stripe-secret",
    name: "Stripe secret key",
    provider: "Stripe",
    category: "Payments",
    severity: "critical",
    pattern: /\b(?<s>(?:sk|rk)_live_[A-Za-z0-9]{20,})\b/g,
    keywords: ["sk_live_", "rk_live_"],
    what: "Full control of your Stripe account: charges, refunds, payouts and customer data.",
    rotate: "https://dashboard.stripe.com/apikeys",
    envName: "STRIPE_SECRET_KEY",
    shape: "sk_live_Ab••••••••wXyZ",
    refine: (_s, ctx) =>
      /clerk/i.test(ctx.around)
        ? { name: "Clerk secret key", provider: "Clerk", rotate: "https://dashboard.clerk.com", envName: "CLERK_SECRET_KEY", what: "Lets anyone manage your users, sessions and sign-ins." }
        : undefined,
  },
  {
    id: "stripe-test",
    name: "Test-mode secret key",
    provider: "Stripe / Clerk",
    category: "Payments",
    severity: "medium",
    pattern: /\b(?<s>(?:sk|rk)_test_[A-Za-z0-9]{20,})\b/g,
    keywords: ["sk_test_", "rk_test_"],
    what: "A test-mode key cannot move real money, but it can read and change your test data. Keep it out of public code anyway.",
    rotate: "https://dashboard.stripe.com/test/apikeys",
    envName: "STRIPE_SECRET_KEY",
    shape: "sk_test_Ab••••••••wXyZ",
    refine: (_s, ctx) => (/clerk/i.test(ctx.around) ? { name: "Clerk secret key (dev)", provider: "Clerk", rotate: "https://dashboard.clerk.com", envName: "CLERK_SECRET_KEY" } : undefined),
  },
  {
    id: "stripe-webhook",
    name: "Stripe webhook secret",
    provider: "Stripe",
    category: "Payments",
    severity: "high",
    pattern: /\b(?<s>whsec_[A-Za-z0-9]{24,})\b/g,
    keywords: ["whsec_"],
    what: "Lets someone forge 'payment succeeded' events to your server and unlock paid features for free.",
    rotate: "https://dashboard.stripe.com/webhooks",
    envName: "STRIPE_WEBHOOK_SECRET",
    shape: "whsec_Ab••••••••wXyZ",
  },
  {
    id: "cashfree",
    name: "Cashfree secret key",
    provider: "Cashfree",
    category: "Payments",
    severity: "critical",
    pattern: /\b(?<s>cfsk_ma_(?:prod|test)_[A-Za-z0-9_]{20,})/g,
    keywords: ["cfsk_"],
    what: "Lets anyone create payment links, refunds and payouts on your Cashfree account.",
    rotate: "https://merchant.cashfree.com/merchants/pg/developers/api-keys",
    envName: "CASHFREE_SECRET_KEY",
    shape: "cfsk_ma_prod_Ab••••••••wXyZ",
  },
  {
    id: "upi-merchant",
    name: "Payment gateway salt / merchant key",
    provider: "PhonePe / Paytm / PayU",
    category: "Payments",
    severity: "critical",
    pattern: /(?<k>(?:phonepe|paytm|payu|ccavenue|billdesk)[\w-]{0,20}?(?:salt|merchant[_-]?key|secret|working[_-]?key)[\w-]{0,10})["']?\s*[:=]\s*["'`](?<s>[A-Za-z0-9@#!&%_\-]{12,64})["'`]/gi,
    keywords: ["phonepe", "paytm", "payu", "ccavenue", "billdesk"],
    minEntropy: 3.2,
    what: "This value signs payment requests. With it, someone can fake payment callbacks or create requests as your shop.",
    envName: "PAYMENT_SALT_KEY",
    shape: "Ab••••••••wXyZ",
  },

  // ───────────────────────────── Code & CI ─────────────────────────────
  {
    id: "github-token",
    name: "GitHub token",
    provider: "GitHub",
    category: "Code & CI",
    severity: "critical",
    pattern: /\b(?<s>(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{70,90})\b/g,
    keywords: ["ghp_", "gho_", "ghu_", "ghs_", "ghr_", "github_pat_"],
    what: "Access to your GitHub account: private repos, and the power to push code into them.",
    rotate: "https://github.com/settings/tokens",
    envName: "GITHUB_TOKEN",
    shape: "ghp_Ab••••••••wXyZ",
  },
  {
    id: "gitlab-token",
    name: "GitLab token",
    provider: "GitLab",
    category: "Code & CI",
    severity: "critical",
    pattern: /\b(?<s>glpat-[A-Za-z0-9_-]{20,})\b/g,
    keywords: ["glpat-"],
    what: "Access to your GitLab account and repositories.",
    rotate: "https://gitlab.com/-/user_settings/personal_access_tokens",
    envName: "GITLAB_TOKEN",
    shape: "glpat-Ab••••••••wXyZ",
  },
  {
    id: "npm-token",
    name: "npm token",
    provider: "npm",
    category: "Code & CI",
    severity: "critical",
    pattern: /\b(?<s>npm_[A-Za-z0-9]{36})\b/g,
    keywords: ["npm_"],
    what: "Lets someone publish packages as you. That is how supply-chain attacks start.",
    rotate: "https://www.npmjs.com/settings/~/tokens",
    envName: "NPM_TOKEN",
    shape: "npm_Ab••••••••wXyZ",
  },
  {
    id: "pypi-token",
    name: "PyPI token",
    provider: "PyPI",
    category: "Code & CI",
    severity: "critical",
    pattern: /\b(?<s>pypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,})/g,
    keywords: ["pypi-ageichlwas5vcmc"],
    what: "Lets someone publish Python packages as you.",
    rotate: "https://pypi.org/manage/account/token/",
    envName: "PYPI_TOKEN",
    shape: "pypi-AgEI••••••••wXyZ",
  },
  {
    id: "vercel-token",
    name: "Vercel token",
    provider: "Vercel",
    category: "Code & CI",
    severity: "high",
    pattern: /(?<k>vercel[_-]?(?:api[_-]?)?token)["']?\s*[:=]\s*["'`]?(?<s>[A-Za-z0-9]{24})(?![A-Za-z0-9])/gi,
    keywords: ["vercel"],
    minEntropy: 3.8,
    what: "Lets someone deploy to, read env vars from, or delete your Vercel projects.",
    rotate: "https://vercel.com/account/tokens",
    envName: "VERCEL_TOKEN",
    shape: "Ab••••••••wXyZ",
  },

  {
    id: "npmrc-auth",
    name: "npm auth token in .npmrc",
    provider: "npm",
    category: "Code & CI",
    severity: "critical",
    pattern: /_authToken\s*=\s*(?<s>[A-Za-z0-9_-]{20,})/g,
    keywords: ["_authtoken"],
    what: "Lets someone publish packages as you.",
    rotate: "https://www.npmjs.com/settings/~/tokens",
    envName: "NPM_TOKEN",
    shape: "_authToken=Ab••••wXyZ",
    refine: (s) => (isPlaceholder(s) ? false : undefined),
  },

  // ───────────────────────────── Messaging ─────────────────────────────
  {
    id: "telegram-bot",
    name: "Telegram bot token",
    provider: "Telegram",
    category: "Messaging",
    severity: "high",
    pattern: /\b(?<s>\d{8,10}:AA[A-Za-z0-9_-]{33})\b/g,
    keywords: [":aa"],
    what: "Full control of your bot: read every message sent to it and post as it.",
    rotate: "https://t.me/BotFather",
    envName: "TELEGRAM_BOT_TOKEN",
    shape: "12345678:AA••••••••wXyZ",
  },
  {
    id: "discord-webhook",
    name: "Discord webhook URL",
    provider: "Discord",
    category: "Messaging",
    severity: "medium",
    pattern: /(?<s>https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]{50,})/g,
    keywords: ["discord"],
    what: "Anyone can post messages into your Discord channel, including scam links.",
    rotate: "https://support.discord.com/hc/en-us/articles/228383668",
    envName: "DISCORD_WEBHOOK_URL",
    shape: "https://discord.com/api/webhooks/123…/Ab••wXyZ",
  },
  {
    id: "discord-bot",
    name: "Discord bot token",
    provider: "Discord",
    category: "Messaging",
    severity: "high",
    pattern: /\b(?<s>[MNO][A-Za-z\d_-]{23,25}\.[A-Za-z\d_-]{6}\.[A-Za-z\d_-]{27,38})\b/g,
    keywords: ["discord", "bot", "token"],
    minEntropy: 4,
    what: "Full control of your Discord bot in every server it is in.",
    rotate: "https://discord.com/developers/applications",
    envName: "DISCORD_BOT_TOKEN",
    shape: "MTA••••.Ab••••.wXyZ",
  },
  {
    id: "slack-token",
    name: "Slack token",
    provider: "Slack",
    category: "Messaging",
    severity: "high",
    pattern: /\b(?<s>xox[baprs]-[A-Za-z0-9-]{20,})/g,
    keywords: ["xoxb-", "xoxp-", "xoxa-", "xoxr-", "xoxs-"],
    what: "Read messages and post as your Slack bot or user.",
    rotate: "https://api.slack.com/apps",
    envName: "SLACK_BOT_TOKEN",
    shape: "xoxb-12••••••••wXyZ",
  },
  {
    id: "slack-webhook",
    name: "Slack webhook URL",
    provider: "Slack",
    category: "Messaging",
    severity: "medium",
    pattern: /(?<s>https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]{20,})/g,
    keywords: ["hooks.slack.com"],
    what: "Anyone can post messages into that Slack channel.",
    rotate: "https://api.slack.com/apps",
    envName: "SLACK_WEBHOOK_URL",
    shape: "https://hooks.slack.com/services/T…/B…/Ab••wXyZ",
  },
  {
    id: "twilio-key",
    name: "Twilio API key",
    provider: "Twilio",
    category: "Messaging",
    severity: "high",
    pattern: /\b(?<s>SK[a-f0-9]{32})\b/g,
    keywords: ["sk"],
    minEntropy: 3.5,
    what: "Send SMS and calls on your Twilio balance. SMS fraud can cost thousands in a night.",
    rotate: "https://console.twilio.com/us1/account/keys-credentials/api-keys",
    envName: "TWILIO_API_KEY",
    shape: "SKab••••••••9f3c",
    refine: (_s, ctx) => (/twilio/i.test(ctx.around) ? undefined : false),
  },
  {
    id: "twilio-auth",
    name: "Twilio auth token",
    provider: "Twilio",
    category: "Messaging",
    severity: "critical",
    pattern: /(?<k>twilio[_-]?auth[_-]?token|authToken)["']?\s*[:=]\s*["'`]?(?<s>[a-f0-9]{32})(?![a-f0-9])/gi,
    keywords: ["twilio", "authtoken"],
    what: "The master password of your Twilio account: SMS, calls, numbers and billing.",
    rotate: "https://console.twilio.com",
    envName: "TWILIO_AUTH_TOKEN",
    shape: "ab••••••••9f3c",
  },
  {
    id: "sendgrid",
    name: "SendGrid API key",
    provider: "SendGrid",
    category: "Messaging",
    severity: "high",
    pattern: /\b(?<s>SG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43})\b/g,
    keywords: ["sg."],
    what: "Send email from your domain. Spammers love these: your domain gets blacklisted.",
    rotate: "https://app.sendgrid.com/settings/api_keys",
    envName: "SENDGRID_API_KEY",
    shape: "SG.Ab••••••••wXyZ",
  },
  {
    id: "resend",
    name: "Resend API key",
    provider: "Resend",
    category: "Messaging",
    severity: "high",
    pattern: /\b(?<s>re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{16,})\b/g,
    keywords: ["re_"],
    minEntropy: 3.8,
    what: "Send email from your domain through your Resend account.",
    rotate: "https://resend.com/api-keys",
    envName: "RESEND_API_KEY",
    shape: "re_Ab••••••••wXyZ",
  },
  {
    id: "mailgun",
    name: "Mailgun API key",
    provider: "Mailgun",
    category: "Messaging",
    severity: "high",
    pattern: /\b(?<s>key-[a-f0-9]{32})\b/g,
    keywords: ["key-"],
    what: "Send email from your domain through Mailgun.",
    rotate: "https://app.mailgun.com/settings/api_security",
    envName: "MAILGUN_API_KEY",
    shape: "key-ab••••••••9f3c",
  },
  {
    id: "msg91",
    name: "MSG91 auth key",
    provider: "MSG91",
    category: "Messaging",
    severity: "high",
    pattern: /(?<k>msg91[_-]?auth[_-]?key|authkey)["']?\s*[:=]\s*["'`]?(?<s>\d{6}[A-Za-z0-9]{18,})(?![A-Za-z0-9])/gi,
    keywords: ["msg91", "authkey"],
    what: "Send OTPs and SMS on your MSG91 balance. OTP pumping fraud empties wallets fast.",
    rotate: "https://control.msg91.com/app/#/authkey",
    envName: "MSG91_AUTH_KEY",
    shape: "123456Ab••••••••wXyZ",
  },

  // ───────────────────────────── Auth & SaaS ─────────────────────────────
  {
    id: "app-secret",
    name: "App signing secret",
    provider: "Your app",
    category: "Auth",
    severity: "high",
    pattern: /(?<k>NEXTAUTH_SECRET|AUTH_SECRET|JWT_SECRET|JWT_KEY|SESSION_SECRET|COOKIE_SECRET|SECRET_KEY_BASE|APP_KEY|SECRET_KEY|FLASK_SECRET_KEY|DJANGO_SECRET_KEY)["']?\s*[:=]\s*["'`]?(?<s>[^\s"'`#;,)]{8,})/g,
    keywords: ["secret", "app_key", "jwt_key"],
    what: "This secret signs your users' logins. With it, anyone can forge a session and log in as any user, including admins.",
    envName: "AUTH_SECRET",
    shape: "Ab••••••••wXyZ",
    refine: (s, ctx) => {
      if (isPlaceholder(s)) return false;
      if (/^(process|os|env|config|settings|import)\b/.test(s)) return false;
      return { envName: ctx.keyName ?? "AUTH_SECRET" };
    },
  },
  {
    id: "cloudinary",
    name: "Cloudinary URL",
    provider: "Cloudinary",
    category: "Auth",
    severity: "high",
    pattern: /cloudinary:\/\/\d+:(?<s>[A-Za-z0-9_-]{20,})@[a-z0-9-]+/g,
    keywords: ["cloudinary://"],
    what: "Upload, replace or delete every image and video in your Cloudinary account.",
    rotate: "https://console.cloudinary.com/settings/api-keys",
    envName: "CLOUDINARY_URL",
    shape: "cloudinary://123:Ab••••wXyZ@cloud",
  },
  {
    id: "mapbox-secret",
    name: "Mapbox secret token",
    provider: "Mapbox",
    category: "Auth",
    severity: "high",
    pattern: /\b(?<s>sk\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})/g,
    keywords: ["sk.eyj"],
    what: "Secret Mapbox scopes: manage your tokens, styles and uploads.",
    rotate: "https://account.mapbox.com/access-tokens/",
    envName: "MAPBOX_SECRET_TOKEN",
    shape: "sk.eyJ1••••••••wXyZ",
  },
  {
    id: "shopify",
    name: "Shopify access token",
    provider: "Shopify",
    category: "Auth",
    severity: "critical",
    pattern: /\b(?<s>shp(?:at|ca|pa|ss)_[a-fA-F0-9]{32})\b/g,
    keywords: ["shpat_", "shpca_", "shppa_", "shpss_"],
    what: "Admin access to a Shopify store: orders, customers, products.",
    rotate: "https://admin.shopify.com",
    envName: "SHOPIFY_ACCESS_TOKEN",
    shape: "shpat_ab••••••••9f3c",
  },
  {
    id: "notion",
    name: "Notion integration token",
    provider: "Notion",
    category: "Auth",
    severity: "high",
    pattern: /\b(?<s>(?:secret_[A-Za-z0-9]{43}|ntn_[A-Za-z0-9]{40,50}))\b/g,
    keywords: ["secret_", "ntn_"],
    minEntropy: 4,
    what: "Read and edit every Notion page that integration can see.",
    rotate: "https://www.notion.so/my-integrations",
    envName: "NOTION_TOKEN",
    shape: "ntn_Ab••••••••wXyZ",
  },
  {
    id: "airtable",
    name: "Airtable token",
    provider: "Airtable",
    category: "Auth",
    severity: "high",
    pattern: /\b(?<s>pat[A-Za-z0-9]{14}\.[a-f0-9]{64})\b/g,
    keywords: ["pat"],
    what: "Read and change the Airtable bases the token can access.",
    rotate: "https://airtable.com/create/tokens",
    envName: "AIRTABLE_TOKEN",
    shape: "patAb••••.ab••9f3c",
  },
  {
    id: "linear",
    name: "Linear API key",
    provider: "Linear",
    category: "Auth",
    severity: "high",
    pattern: /\b(?<s>lin_api_[A-Za-z0-9]{40})\b/g,
    keywords: ["lin_api_"],
    what: "Read and edit your team's Linear issues.",
    rotate: "https://linear.app/settings/account/security",
    envName: "LINEAR_API_KEY",
    shape: "lin_api_Ab••••••••wXyZ",
  },

  // ───────────────────────────── Generic ─────────────────────────────
  {
    id: "password",
    name: "Hard-coded password",
    provider: "Password",
    category: "Generic",
    severity: "medium",
    pattern: /(?<k>(?:db_?|admin_?|smtp_?|mail_?|email_?|root_?|user_?)?(?:password|passwd|pwd))["']?\s*[:=]\s*["'`](?<s>[^"'`\s]{6,64})["'`]/gi,
    keywords: ["password", "passwd", "pwd"],
    what: "A real password in code. Anyone who reads the repo can log in where it is used.",
    envName: "PASSWORD",
    shape: "Ab••••yZ",
    refine: (s, ctx) => {
      if (isPlaceholder(s)) return false;
      if (/^(password|passw0rd|123456|12345678|qwerty|test1234|secret)$/i.test(s)) return { severity: "medium", note: "A well-known weak password. If it is used anywhere real, change it." };
      if (/\.(test|spec)\.|__tests__|fixtures?\//i.test(ctx.path)) return false;
      if (/type=["']?password|placeholder|label|i18n|t\(/i.test(ctx.line)) return false;
      return { envName: ctx.keyName ? undefined : "PASSWORD" };
    },
  },
  // ───────────────────── AI agents and MCP configs ─────────────────────
  // Teams commit .mcp.json and agent settings so everyone gets the same tools,
  // and the token in the "env" or "headers" block goes along with it.
  {
    id: "mcp-config-secret",
    name: "Token in an AI agent / MCP config",
    provider: "AI agent config",
    category: "AI",
    severity: "high",
    pattern: /"(?<k>[A-Za-z0-9_.-]{2,60})"\s*:\s*"(?<s>[^"\s]{12,400})"/g,
    keywords: ['"env"', "headers", "mcpservers", '"servers"'],
    what: "MCP and agent config files get committed so the whole team shares the same tools, and the token goes with them. Anyone who reads the repo can use it, often with the same access your AI agent has.",
    envName: "MCP_TOKEN",
    shape: '"GITHUB_TOKEN": "gh••••••••wXyZ"',
    refine: (s, ctx) => {
      if (!AI_CONFIG.test(ctx.path)) return false;
      const k = ctx.keyName ?? "";
      if (!/(key|token|secret|password|passwd|pass$|pat$|auth|credential|bearer|cookie|session)/i.test(k)) return false;
      if (/^\$|^env:|\{\{/.test(s) || isPlaceholder(s)) return false;
      if (/^(https?:)?\/\//.test(s) || /^[./~]/.test(s)) return false;
      if (/(public|publishable|anon)/i.test(k)) return { severity: "info", publicByDesign: true };
      return {
        envName: /^[A-Z][A-Z0-9_]+$/.test(k) ? k : toEnvName(k),
        note: `Found in ${ctx.path.split("/").pop()}. Reference an environment variable instead of the value: "\${${/^[A-Z][A-Z0-9_]+$/.test(k) ? k : toEnvName(k)}}" in Claude Code, "\${env:${/^[A-Z][A-Z0-9_]+$/.test(k) ? k : toEnvName(k)}}" in Cursor and VS Code.`,
      };
    },
  },
  {
    id: "auth-header",
    name: "Hard-coded Authorization header",
    provider: "Unknown service",
    category: "Auth",
    severity: "high",
    pattern: /["']?(?<k>Authorization|X-Api-Key|Api-Key|X-Auth-Token)["']?\s*:\s*["'`](?:Bearer|Token|Basic)?\s*(?<s>[A-Za-z0-9_\-.=+/]{20,400})["'`]/gi,
    keywords: ["authorization", "api-key", "x-auth-token"],
    minEntropy: 3.5,
    what: "A login token written straight into a request header. Anyone who reads the code can call the service as you.",
    envName: "API_TOKEN",
    shape: '"Authorization": "Bearer Ab••••••••wXyZ"',
    refine: (s, ctx) => {
      if (isPlaceholder(s)) return false;
      if (/\.(test|spec)\.|__tests__|fixtures?\/|(^|\/)(docs?|examples?)\/|\.mdx?$/i.test(ctx.path)) return false;
      if (AI_CONFIG.test(ctx.path)) {
        return { name: "Token in an AI agent / MCP config", provider: "AI agent config", note: `Found in the headers of ${ctx.path.split("/").pop()}. Load it from an environment variable instead.` };
      }
      return;
    },
  },
  {
    id: "generic-secret",
    name: "Possible secret",
    provider: "Unknown service",
    category: "Generic",
    severity: "medium",
    pattern: /(?<k>[A-Za-z0-9_.-]{0,30}(?:api[_-]?key|apikey|secret|token|access[_-]?key|auth[_-]?key|client[_-]?secret|private[_-]?key)[A-Za-z0-9_-]{0,20})["']?\s*[:=]\s*["'`](?<s>[A-Za-z0-9_\-/+=.]{20,120})["'`]/gi,
    keywords: ["key", "secret", "token"],
    minEntropy: 3.7,
    what: "It is named like a secret and looks random. If it is a real key, treat it like a password.",
    envName: "API_KEY",
    shape: "Ab••••••••wXyZ",
    refine: (s, ctx) => {
      if (isPlaceholder(s)) return false;
      if (/^[a-f0-9]{40}$/.test(s) && /commit|sha|hash|integrity/i.test(ctx.line)) return false;
      if (/^sha(256|384|512)-/.test(s) || /integrity/i.test(ctx.keyName ?? "")) return false;
      if (/^(https?:)?\/\//.test(s) || s.includes("/") && !/[A-Z]/.test(s)) return false;
      if (/(public|publishable|anon|site)[_-]?key/i.test(ctx.keyName ?? "")) return { severity: "info", publicByDesign: true, note: "Named as a public or publishable key, so it is probably meant to be visible." };
      if (/token[_-]?(type|url|endpoint|name|expir)/i.test(ctx.keyName ?? "")) return false;
      if (entropy(s) < 4 && !/\d/.test(s)) return false;
      return;
    },
  },
];

export const RULES_BY_ID = new Map(RULES.map((r) => [r.id, r]));

/** File-level checks: files that should never be in a public repo, whatever is inside. */
export interface FileRule {
  id: string;
  test: RegExp;
  name: string;
  severity: "critical" | "high" | "medium";
  what: string;
}

export const FILE_RULES: FileRule[] = [
  {
    id: "file-env",
    test: /(^|\/)\.env(\.(?!example$|sample$|template$|defaults?$|dist$|schema$)[\w.-]+)?$/,
    name: ".env file",
    severity: "high",
    what: "Your .env file holds every key the app uses. It should never be committed. Add it to .gitignore.",
  },
  {
    id: "file-private-key",
    test: /(^|\/)(id_(rsa|dsa|ecdsa|ed25519)|.*\.(pem|key|p12|pfx|jks|keystore|ppk))$/i,
    name: "Private key file",
    severity: "critical",
    what: "A key or certificate file. If it holds a private key, it can be used to log in to servers or sign as you.",
  },
  {
    id: "file-service-account",
    test: /(^|\/)(.*firebase-adminsdk.*\.json|service[-_]?account.*\.json|gcp[-_]?key.*\.json|credentials\.json|client_secret.*\.json)$/i,
    name: "Cloud credentials file",
    severity: "critical",
    what: "Cloud credentials files give admin access to your project. Keep them out of git and load them from the environment.",
  },
  {
    id: "file-netrc",
    test: /(^|\/)(\.netrc|\.git-credentials|\.pypirc|\.dockercfg|\.docker\/config\.json|\.aws\/credentials)$/,
    name: "Credentials config",
    severity: "high",
    what: "Tool config files like this often hold login tokens for npm, PyPI, Docker or Git.",
  },
  {
    id: "file-ai-personal",
    test: /(^|\/)(\.claude\/settings\.local\.json|claude_desktop_config\.json|cline_mcp_settings\.json|\.codeium\/windsurf\/mcp_config\.json|\.aider\.conf\.yml|\.aider\.chat\.history\.md)$/,
    name: "Personal AI agent file",
    severity: "medium",
    what: "A personal settings or chat-history file from an AI coding tool. These often hold tokens, local paths and pasted keys, and are not meant to be shared. Add it to .gitignore.",
  },
  {
    id: "file-database",
    test: /\.(sqlite3?|db|sql\.gz|dump)$/i,
    name: "Database file",
    severity: "medium",
    what: "A database file in the repo can contain your users' real data: emails, phone numbers, password hashes.",
  },
];
