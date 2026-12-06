"use client";

// Shared frame for the colour pages (Analyse, My colours, Makeup): the app's top bar, a title
// card and the login check.
import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import AppShell from "@/components/AppShell";
import { ApiError, clearSession, getToken } from "@/lib/api";
import "../dashboard/dashboard.css";
import "./colour.css";

const noSubscribe = () => () => {};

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
  // Logged in? Read from the browser only (false while the page is built on the server)
  const ready = useSyncExternalStore(noSubscribe, () => !!getToken(), () => false);

  useEffect(() => {
    if (!getToken()) window.location.replace("/login");
  }, []);

  return (
    <AppShell current={path}>
      <section className="app-card db-hero">
        <div>
          <h1 className="app-h1">{title}</h1>
          <p className="app-muted">{intro}</p>
        </div>
      </section>
      {ready && children}
    </AppShell>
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
export function SwatchCard({ name, hex, reason, before, topPick, tryHref }: {
  name: string;
  hex: string;
  reason?: string; // shown as a "Why?" toggle; leave out when the section has one shared note
  before?: string; // original colour, shown small when the time/season shift changed it
  topPick?: boolean;
  tryHref?: string; // link to the Try on page with this colour picked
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
      {tryHref && <Link href={tryHref} className="cl-try">Try on</Link>}
    </li>
  );
}
