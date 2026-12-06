"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import ProfileGate from "@/components/ProfileGate";
import { useProfile } from "@/components/useProfile";
import { useAccessibility } from "@/components/accessibility/AccessibilityProvider";
import { DEPTH_TEXT, Profile, SEASON_TEXT, confidenceLabel, explainSeason } from "@/lib/profile";
import { analysisApi } from "@/lib/recommendations";
import "./dashboard.css";

const EXPLORE = [
  { href: "/colour/results", title: "My colours", text: "What to wear and avoid, for day or night, in any season." },
  { href: "/colour/makeup", title: "Makeup", text: "Makeup shades from our catalogue, ranked for you." },
  { href: "/outfits", title: "Outfit Builder", text: "Put an outfit together and see which pieces suit you." },
  { href: "/wardrobe", title: "Wardrobe", text: "Browse clothes and build your own wardrobe." },
  { href: "/preview", title: "Try on", text: "Try lipstick, glasses or a clothing colour on your photo." },
  { href: "/history", title: "History", text: "Look back at your past skin analyses." },
];

// The page users land on after logging in: their season, why they got it, and their colours.
export default function DashboardPage() {
  const { name, profile, status } = useProfile();
  const { settings, update } = useAccessibility();
  const night = settings.theme === "night";

  return (
    <AppShell current="/dashboard">
      <section className="app-card db-hero">
        <div>
          <h1 className="app-h1">{name ? `Hi, ${name}` : "Welcome"}</h1>
          <p className="app-muted">Your colours at a glance.</p>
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

      <ProfileGate status={status} profile={profile}>
        {(p) => <Overview profile={p} />}
      </ProfileGate>

      <section aria-labelledby="db-explore">
        <p className="app-label db-label-out" id="db-explore">Explore</p>
        <div className="db-explore">
          {EXPLORE.map((item) => (
            <Link key={item.href} href={item.href} className="app-card app-pad db-tile">
              <h2 className="app-h3">{item.title}</h2>
              <p className="app-muted app-small">{item.text}</p>
            </Link>
          ))}
        </div>
      </section>
    </AppShell>
  );
}

function Overview({ profile }: { profile: Profile }) {
  // The full explanation from the colour analysis (hue angle, ITA); the short one until it loads
  const [summary, setSummary] = useState<string | null>(null);
  useEffect(() => {
    analysisApi
      .me()
      .then((a) => setSummary(a.summary))
      .catch(() => {});
  }, []);

  return (
    <div className="app-grid">
      <section className="app-card app-pad" aria-labelledby="db-season">
        <p className="app-label">Your season</p>
        <div className="db-season">
          <span className="db-skin" style={{ backgroundColor: profile.skin_hex }} aria-hidden="true" />
          <div>
            <h2 className="app-h2" id="db-season">{profile.season}</h2>
            <p className="app-muted app-small">Skin shade {profile.skin_hex}</p>
          </div>
        </div>
        <ul className="db-facts">
          <li><span>Undertone</span>{profile.undertone}</li>
          <li><span>Depth</span>{DEPTH_TEXT[profile.depth]}</li>
        </ul>
        <p className="app-text">{SEASON_TEXT[profile.season]}</p>
      </section>

      <section className="app-card app-pad" aria-labelledby="db-why">
        <p className="app-label" id="db-why">Why this season?</p>
        <p className="app-text db-first">{summary ?? explainSeason(profile)}</p>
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
          <p className="app-muted app-small">
            Your shade sits between two undertones. If the result feels wrong, choose your undertone yourself in your
            profile.
          </p>
        )}
        <Link href="/me" className="app-link">Change my shade or undertone</Link>
      </section>

      <section className="app-card app-pad app-wide" aria-labelledby="db-colours">
        <div className="app-row">
          <p className="app-label" id="db-colours">Colours that look good on me</p>
          <Link href="/me" className="app-link">Edit</Link>
        </div>
        {profile.saved_colours.length ? (
          <ul className="app-chips">
            {profile.saved_colours.map((c, i) => (
              <li key={`${c.hex}-${i}`} className="app-chip">
                <span className="app-dot" style={{ backgroundColor: c.hex }} aria-hidden="true" />
                {c.name}
              </li>
            ))}
          </ul>
        ) : (
          <p className="app-muted">No colours saved yet. Add the ones you love in your profile.</p>
        )}
      </section>
    </div>
  );
}
