"use client";

// Shared frame for the colour pages (Analyse, My colours, Makeup): top bar, nav and login check.
// Re-uses the dashboard look (db- classes) so these pages match the rest of the app.
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ApiError, clearSession, getToken } from "@/lib/api";
import "../dashboard/dashboard.css";
import "./colour.css";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/colour/analyse", label: "Analyse" },
  { href: "/colour/results", label: "My colours" },
  { href: "/colour/makeup", label: "Makeup" },
  { href: "/me", label: "My profile" },
];

export function logout() {
  clearSession();
  window.location.replace("/login"); // static page in public/auth, so a full navigation
}

// Expired or missing login -> back to the login page. Returns true when it redirected.
export function handleAuthError(err: unknown): boolean {
  if (err instanceof ApiError && err.status === 401) {
    logout();
    return true;
  }
  return false;
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong. Try again.";
}

export default function ColourShell({ title, intro, children }: {
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  const path = usePathname();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    setReady(true);
  }, []);

  return (
    <div className="db-page">
      <header className="db-topbar">
        <span className="db-logo">Hue&amp;Me</span>
        <nav className="db-nav" aria-label="Main">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
              {l.label}
            </Link>
          ))}
          <button type="button" onClick={logout}>Log out</button>
        </nav>
      </header>

      <main className="db-container">
        <section className="db-card db-hero">
          <div>
            <h1 className="db-h1">{title}</h1>
            <p className="db-muted">{intro}</p>
          </div>
        </section>
        {ready && children}
      </main>
    </div>
  );
}

// Small shared pieces --------------------------------------------------------------------------

// Pill buttons for picking one option (undertone, depth, time of day...)
export function Segment<T extends string>({ label, options, value, onChange, labels }: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
  labels?: Partial<Record<T, string>>;
}) {
  return (
    <div className="cl-segment" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          className={value === o ? "active" : ""}
          onClick={() => onChange(o)}
        >
          {labels?.[o] ?? o}
        </button>
      ))}
    </div>
  );
}

// A colour with its name, hex and an optional "Why?" reason (text label next to every swatch)
export function SwatchCard({ name, hex, reason, before, topPick }: {
  name: string;
  hex: string;
  reason?: string; // shown as a "Why?" toggle; leave out when the section has one shared note
  before?: string; // original colour, shown small when the time/season shift changed it
  topPick?: boolean;
}) {
  return (
    <li className={`cl-swatch${topPick ? " cl-top" : ""}`}>
      {topPick && <span className="cl-top-badge">Top pick</span>}
      <span className="cl-swatch-circle" style={{ backgroundColor: hex }} aria-hidden="true">
        {before && before.toUpperCase() !== hex.toUpperCase() && (
          <span className="cl-swatch-before" style={{ backgroundColor: before }} title={`Palette colour ${before}`} />
        )}
      </span>
      <span className="cl-swatch-name">{name}</span>
      <span className="cl-swatch-hex">{hex}</span>
      {reason && (
        <details className="cl-why">
          <summary>Why?</summary>
          <p>{reason}</p>
        </details>
      )}
    </li>
  );
}
