"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, auth, clearSession, getToken } from "@/lib/api";
import {
  DEPTH_TEXT,
  Profile,
  SEASON_TEXT,
  confidenceLabel,
  explainSeason,
  profileApi,
} from "@/lib/profile";
import { useAccessibility } from "@/components/accessibility/AccessibilityProvider";
import "./dashboard.css";

type Load = "loading" | "ready" | "offline";

// Coming next: shown so users know what's planned, not clickable yet
const COMING_SOON = [
  { title: "Outfit Builder", text: "Mix clothes from your wardrobe in colours that suit you." },
  { title: "Try-on preview", text: "See a lipstick or outfit colour on your own photo." },
];

// The page users land on after logging in: their season, why they got it, and their colours.
export default function DashboardPage() {
  const [name, setName] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [load, setLoad] = useState<Load>("loading");
  const { settings, update } = useAccessibility();

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login"); // static page in public/auth, so a full navigation
      return;
    }
    Promise.all([auth.me(), profileApi.get()])
      .then(([me, saved]) => {
        setName(localStorage.getItem("user_name") || me.email.split("@")[0]);
        setProfile(saved);
        setLoad("ready");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
          window.location.replace("/login");
          return;
        }
        setName(localStorage.getItem("user_name") || "");
        setLoad("offline");
      });
  }, []);

  const logout = () => {
    clearSession();
    window.location.replace("/login");
  };

  const night = settings.theme === "night";

  return (
    <div className="db-page">
      <header className="db-topbar">
        <span className="db-logo">Hue&amp;Me</span>
        <nav className="db-nav" aria-label="Main">
          <Link href="/dashboard" aria-current="page">Dashboard</Link>
          <Link href="/me">My profile</Link>
          <button type="button" onClick={logout}>Log out</button>
        </nav>
      </header>

      <main className="db-container">
        <section className="db-card db-hero">
          <div>
            <h1 className="db-h1">{name ? `Hi, ${name}` : "Welcome"}</h1>
            <p className="db-muted">Your colours at a glance.</p>
          </div>
          <button
            type="button"
            className="db-theme"
            aria-pressed={night}
            onClick={() => update({ theme: night ? "day" : "night" })}
          >
            {night ? "Switch to day" : "Switch to night"}
          </button>
        </section>

        {load === "loading" && <p className="db-card db-pad db-muted" role="status">Loading your profile…</p>}

        {load === "offline" && (
          <p className="db-card db-pad db-error" role="alert">
            Can&apos;t reach the server right now, so your profile can&apos;t be shown. Try again in a moment.
          </p>
        )}

        {load === "ready" && !profile && (
          <section className="db-card db-pad db-setup">
            <h2 className="db-h2">Find your colour season</h2>
            <p className="db-muted">
              Pick your skin shade and undertone, and we&apos;ll work out which colours suit you best.
            </p>
            <Link href="/me" className="db-button">Set up my profile</Link>
          </section>
        )}

        {load === "ready" && profile && (
          <div className="db-grid">
            <section className="db-card db-pad" aria-labelledby="db-season">
              <p className="db-label">Your season</p>
              <div className="db-season">
                <span className="db-skin" style={{ backgroundColor: profile.skin_hex }} aria-hidden="true" />
                <div>
                  <h2 className="db-h2" id="db-season">{profile.season}</h2>
                  <p className="db-muted db-small">Skin shade {profile.skin_hex}</p>
                </div>
              </div>
              <ul className="db-facts">
                <li><span>Undertone</span>{profile.undertone}</li>
                <li><span>Depth</span>{DEPTH_TEXT[profile.depth]}</li>
              </ul>
              <p className="db-text">{SEASON_TEXT[profile.season]}</p>
            </section>

            <section className="db-card db-pad" aria-labelledby="db-why">
              <p className="db-label" id="db-why">Why this season?</p>
              <p className="db-text">{explainSeason(profile)}</p>
              <div className="db-confidence">
                <div className="db-confidence-head">
                  <span>How sure we are</span>
                  <strong>{confidenceLabel(profile.confidence)}</strong>
                </div>
                <div
                  className="db-bar"
                  role="meter"
                  aria-label="How sure we are"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(profile.confidence * 100)}
                >
                  <span style={{ width: `${profile.confidence * 100}%` }} />
                </div>
              </div>
              {profile.confidence < 0.65 && (
                <p className="db-muted db-small">
                  Your shade sits between two undertones. If the result feels wrong, choose your undertone
                  yourself in your profile.
                </p>
              )}
              <Link href="/me" className="db-link">Change my shade or undertone</Link>
            </section>

            <section className="db-card db-pad db-wide" aria-labelledby="db-colours">
              <div className="db-row">
                <p className="db-label" id="db-colours">Colours that look good on me</p>
                <Link href="/me" className="db-link">Edit</Link>
              </div>
              {profile.saved_colours.length ? (
                <ul className="db-chips">
                  {profile.saved_colours.map((c, i) => (
                    <li key={`${c.hex}-${i}`} className="db-chip">
                      <span className="db-dot" style={{ backgroundColor: c.hex }} aria-hidden="true" />
                      {c.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="db-muted">No colours saved yet. Add the ones you love in your profile.</p>
              )}
            </section>
          </div>
        )}

        <section aria-labelledby="db-soon">
          <p className="db-label db-label-out" id="db-soon">Coming soon</p>
          <div className="db-grid">
            {COMING_SOON.map((item) => (
              <div key={item.title} className="db-card db-pad db-soon">
                <h3 className="db-h3">{item.title}</h3>
                <p className="db-muted db-small">{item.text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
