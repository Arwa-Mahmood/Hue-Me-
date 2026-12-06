"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ApiError, clearSession, getToken } from "@/lib/api";
import { HistoryDetail, SOURCE_TEXT, formatDate, historyApi } from "@/lib/history";
import { DEPTH_TEXT, Depth, SEASON_TEXT, confidenceLabel } from "@/lib/profile";
import AppTopBar from "@/components/AppTopBar";
import "../../dashboard/dashboard.css";
import "../history.css";

type Load = "loading" | "ready" | "missing" | "offline";

// The id comes from the URL, which is only known when the page is opened, so with
// Cache Components the part that reads it must sit inside <Suspense>.
export default function HistoryDetailPage() {
  return (
    <Suspense fallback={<div className="db-page" />}>
      <HistoryDetailContent />
    </Suspense>
  );
}

// One past analysis in full.
function HistoryDetailContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [load, setLoad] = useState<Load>("loading");
  const [entry, setEntry] = useState<HistoryDetail | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    historyApi
      .get(id)
      .then((e) => {
        setEntry(e);
        setLoad("ready");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
          window.location.replace("/login");
          return;
        }
        setLoad(err instanceof ApiError && (err.status === 404 || err.status === 422) ? "missing" : "offline");
      });
  }, [id]);

  const remove = async () => {
    if (!entry) return;
    setDeleting(true);
    try {
      await historyApi.remove(entry.history_id);
      router.push("/history");
    } catch {
      setDeleting(false);
      setConfirming(false);
      setLoad("offline");
    }
  };

  const depth = entry?.depth as Depth | null | undefined;

  return (
    <div className="db-page">
      <AppTopBar current="/history" />

      <main className="db-container">
        <Link href="/history" className="db-link hs-back">‹ All analyses</Link>

        {load === "loading" && <p className="db-card db-pad db-muted" role="status">Loading…</p>}
        {load === "missing" && (
          <p className="db-card db-pad db-error" role="alert">This analysis doesn&apos;t exist or was deleted.</p>
        )}
        {load === "offline" && (
          <p className="db-card db-pad db-error" role="alert">
            Can&apos;t reach the server right now. Try again in a moment.
          </p>
        )}

        {load === "ready" && entry && (
          <div className="db-grid">
            <section className="db-card db-pad" aria-labelledby="hs-season">
              <p className="db-label">{formatDate(entry.created_at)}</p>
              <div className="db-season">
                <span className="db-skin" style={{ backgroundColor: entry.skin_hex }} aria-hidden="true" />
                <div>
                  <h1 className="db-h2" id="hs-season">{entry.season}</h1>
                  <p className="db-muted db-small">Skin shade {entry.skin_hex}</p>
                </div>
              </div>
              <ul className="db-facts">
                <li><span>Undertone</span>{entry.undertone}</li>
                <li><span>Depth</span>{depth ? DEPTH_TEXT[depth] || depth : "—"}</li>
              </ul>
              {SEASON_TEXT[entry.season] && <p className="db-text">{SEASON_TEXT[entry.season]}</p>}
            </section>

            <section className="db-card db-pad" aria-labelledby="hs-details">
              <p className="db-label" id="hs-details">Details</p>
              <dl className="hs-dl">
                <div><dt>Method</dt><dd>{SOURCE_TEXT[entry.source] || entry.source}</dd></div>
                {entry.detected_undertone && entry.detected_undertone !== entry.undertone && (
                  <div><dt>Detected undertone</dt><dd>{entry.detected_undertone} (you chose {entry.undertone})</dd></div>
                )}
                {entry.confidence != null && (
                  <div>
                    <dt>Confidence</dt>
                    <dd>{confidenceLabel(entry.confidence)} ({Math.round(entry.confidence * 100)}%)</dd>
                  </div>
                )}
                {entry.lab_l != null && entry.lab_a != null && entry.lab_b != null && (
                  <div>
                    <dt>LAB</dt>
                    <dd>L {entry.lab_l.toFixed(1)} · a {entry.lab_a.toFixed(1)} · b {entry.lab_b.toFixed(1)}</dd>
                  </div>
                )}
                {entry.ita != null && <div><dt>ITA°</dt><dd>{entry.ita.toFixed(1)}°</dd></div>}
              </dl>

              <div className="hs-delete">
                {confirming ? (
                  <>
                    <span className="db-small">Delete this analysis?</span>
                    <button type="button" className="hs-danger" onClick={remove} disabled={deleting}>
                      {deleting ? "Deleting…" : "Yes, delete"}
                    </button>
                    <button type="button" className="hs-plain" onClick={() => setConfirming(false)} disabled={deleting}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" className="hs-plain" onClick={() => setConfirming(true)}>
                    Delete from history
                  </button>
                )}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
