"use client";

// Top bar for logged-in pages (Wardrobe, Try on, History). Uses the dashboard's db- styles,
// so pages using it must import "@/app/dashboard/dashboard.css".
import Link from "next/link";
import { clearSession } from "@/lib/api";

const LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/wardrobe", label: "Wardrobe" },
  { href: "/preview", label: "Try on" },
  { href: "/history", label: "History" },
  { href: "/me", label: "My profile" },
];

export default function AppTopBar({ current }: { current: string }) {
  const logout = () => {
    clearSession();
    window.location.replace("/login"); // static page in public/auth, so a full navigation
  };

  return (
    <header className="db-topbar">
      <span className="db-logo">Hue&amp;Me</span>
      <nav className="db-nav" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={current === l.href ? "page" : undefined}>
            {l.label}
          </Link>
        ))}
        <button type="button" onClick={logout}>Log out</button>
      </nav>
    </header>
  );
}
