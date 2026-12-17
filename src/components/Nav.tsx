"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";

const LINKS = [
  { href: "/scan", label: "Scan" },
  { href: "/rules", label: "What it finds" },
  { href: "/agents", label: "For AI agents" },
  { href: "/playbook", label: "Leaked a key?" },
  { href: "/how", label: "How it works" },
];

export function Nav() {
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    document.documentElement.classList.add("js");
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);

  return (
    <header className={`nav${scrolled ? " is-scrolled" : ""}`}>
      <div className="wrap nav__in">
        <Link href="/" className="logo" aria-label="Hush, home">
          hush<span className="bar" aria-hidden />
        </Link>
        <nav className={`nav__links${open ? " is-open" : ""}`} aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="nav__right">
          <ThemeToggle />
          <button className="theme-btn menu-btn" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              {open ? <path d="M3 3l10 10M13 3L3 13" /> : <path d="M2 5h12M2 11h12" />}
            </svg>
          </button>
          <Link href="/scan" className="btn btn--sm nav__cta">
            Scan now <span className="arrow">→</span>
          </Link>
        </div>
      </div>
    </header>
  );
}
