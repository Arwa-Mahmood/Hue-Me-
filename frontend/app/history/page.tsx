"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, clearSession, getToken } from "@/lib/api";
import { HistoryItem, SOURCE_TEXT, formatDate, historyApi } from "@/lib/history";
import { confidenceLabel } from "@/lib/profile";
import AppShell from "@/components/AppShell";
import "../dashboard/dashboard.css";
import "./history.css";

type Load = "loading" | "ready" | "offline";

// Analysis History (US18): every past analysis with its date. Click one for the details.
export default function HistoryPage() {
  const [load, setLoad] = useState<Load>("loading");
  const [items, setItems] = useState<HistoryItem[]>([]);

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    historyApi
      .list()
      .then((list) => {
        setItems(list);
        setLoad("ready");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
          window.location.replace("/login");
          return;
        }
        setLoad("offline");
      });
  }, []);

  return (
    <AppShell current="/history">
        <section className="app-card db-hero">
          <div>
            <h1 className="app-h1">Analysis history</h1>
            <p className="app-muted">Every colour analysis you&apos;ve run, newest first.</p>
          </div>
        </section>

        {load === "loading" && <p className="app-card app-pad app-muted" role="status">Loading your history…</p>}
        {load === "offline" && (
          <p className="app-card app-pad app-error" role="alert">
            Can&apos;t reach the server right now. Try again in a moment.
          </p>
        )}

        {load === "ready" && !items.length && (
          <section className="app-card app-pad">
            <h2 className="app-h2">No analyses yet</h2>
            <p className="app-muted">Save your skin shade in your profile and your first analysis will show up here.</p>
            <Link href="/me" className="app-button">Go to my profile</Link>
          </section>
        )}

        {load === "ready" && items.length > 0 && (
          <section className="app-card app-pad" aria-labelledby="hs-list">
            <p className="app-label" id="hs-list">{items.length} {items.length === 1 ? "analysis" : "analyses"}</p>
            <ol className="hs-list">
              {items.map((h) => (
                <li key={h.history_id}>
                  <Link href={`/history/${h.history_id}`} className="hs-item">
                    <span className="hs-skin" style={{ backgroundColor: h.skin_hex }} aria-hidden="true" />
                    <span className="hs-main">
                      <strong>{h.season}</strong>
                      <span className="app-muted app-small">
                        {h.undertone} undertone · {SOURCE_TEXT[h.source] || h.source}
                      </span>
                    </span>
                    <span className="hs-side">
                      <time dateTime={h.created_at}>{formatDate(h.created_at)}</time>
                      {h.confidence != null && (
                        <span className="app-muted app-small">{confidenceLabel(h.confidence)} confidence</span>
                      )}
                    </span>
                    <span className="hs-arrow" aria-hidden="true">›</span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        )}
      </AppShell>
  );
}
