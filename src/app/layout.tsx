import type { Metadata, Viewport } from "next";
import "@fontsource/redaction/400.css";
import "@fontsource/redaction/400-italic.css";
import "@fontsource/redaction-35/400.css";
import "@fontsource/redaction-100/400.css";
import "@fontsource-variable/host-grotesk";
import "@fontsource/commit-mono/400.css";
import "@fontsource/commit-mono/500.css";
import "./globals.css";
import "./ui.css";
import { Nav } from "@/components/Nav";
import { Footer } from "@/components/Footer";

export const metadata: Metadata = {
  title: { default: "Hush: find leaked keys before you go public", template: "%s · Hush" },
  description:
    "Hush checks your project and every commit in its git history for API keys, passwords and tokens, then writes the fix. It runs in your browser, so your code never leaves your laptop.",
  openGraph: {
    title: "Hush: find leaked keys before you go public",
    description: "Scan a folder, a GitHub repo or a live site for leaked secrets. Free, in your browser.",
    type: "website",
  },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0a" },
    { media: "(prefers-color-scheme: light)", color: "#f4f2ec" },
  ],
};

// Set the theme before first paint so there is no flash.
const themeScript = `(function(){try{var t=localStorage.getItem('hush-theme');if(t!=='light'&&t!=='dark'){t='dark'}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Nav />
        <main id="main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
