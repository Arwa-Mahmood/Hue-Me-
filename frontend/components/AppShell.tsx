"use client";

import Link from "next/link";
import { clearSession } from "@/lib/api";
import "./AppShell.css";

const PAGES = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/colour/results", label: "My colours" },
  { href: "/colour/analyse", label: "Analyse" },
  { href: "/colour/makeup", label: "Makeup" },
  { href: "/outfits", label: "Outfits" },
  { href: "/wardrobe", label: "Wardrobe" },
  { href: "/preview", label: "Try on" },
  { href: "/history", label: "History" },
  { href: "/me", label: "My profile" },
] as const;

// Top bar + page frame shared by every logged-in page. `current` is the page's path; the link
// for it (if it is in the bar) is marked as the current page.
export default function AppShell({ current, children }: { current: string; children: React.ReactNode }) {
  const logout = () => {
    clearSession();
    window.location.replace("/login"); // static page in public/auth, so a full navigation
  };

  return (
    <div className="app-page">
      <header className="app-topbar">
        <Link href="/dashboard" className="app-logo">Hue&amp;Me</Link>
        <nav className="app-nav" aria-label="Main">
          {PAGES.map((page) => (
            <Link key={page.href} href={page.href} aria-current={page.href === current ? "page" : undefined}>
              {page.label}
            </Link>
          ))}
          <button type="button" onClick={logout}>Log out</button>
        </nav>
      </header>
      <main className="app-container">{children}</main>
    </div>
  );
}
