"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ApiError, clearSession, getToken } from "@/lib/api";
import type { Category } from "@/lib/colour";
import { HistoryDetail, PastResults, SOURCE_TEXT, formatDate, historyApi } from "@/lib/history";
import { tryOnHref } from "@/lib/tryOnLink";
import { DEPTH_TEXT, Depth, SEASON_TEXT, confidenceLabel } from "@/lib/profile";
import AppShell from "@/components/AppShell";
import "../../dashboard/dashboard.css";
import "../history.css";

type Load = "loading" | "ready" | "missing" | "offline";

// The id comes from the URL, which is only known when the page is opened, so with
// Cache Components the part that reads it must sit inside <Suspense>.
export default function HistoryDetailPage() {
  return (
    <Suspense fallback={<div className="app-page" />}>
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
  const [results, setResults] = useState<PastResults | null>(null);
  const [category, setCategory] = useState<Category>("foundation");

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
    // The colours and products for this analysis (optional: the page works without them)
    historyApi.results(id).then(setResults).catch(() => setResults(null));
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
    <AppShell current="/history">
        <Link href="/history" className="app-link hs-back">‹ All analyses</Link>

        {load === "loading" && <p className="app-card app-pad app-muted" role="status">Loading…</p>}
        {load === "missing" && (
          <p className="app-card app-pad app-error" role="alert">This analysis doesn&apos;t exist or was deleted.</p>
        )}
        {load === "offline" && (
          <p className="app-card app-pad app-error" role="alert">
            Can&apos;t reach the server right now. Try again in a moment.
          </p>
        )}

        {load === "ready" && entry && (
          <div className="app-grid">
            <section className="app-card app-pad" aria-labelledby="hs-season">
              <p className="app-label">{formatDate(entry.created_at)}</p>
              <div className="db-season">
                <span className="db-skin" style={{ backgroundColor: entry.skin_hex }} aria-hidden="true" />
                <div>
                  <h1 className="app-h2" id="hs-season">{entry.season}</h1>
                  <p className="app-muted app-small">Skin shade {entry.skin_hex}</p>
                </div>
              </div>
              <ul className="db-facts">
                <li><span>Undertone</span>{entry.undertone}</li>
                <li><span>Depth</span>{depth ? DEPTH_TEXT[depth] || depth : "—"}</li>
              </ul>
              {SEASON_TEXT[entry.season] && <p className="app-text">{SEASON_TEXT[entry.season]}</p>}
            </section>

            <section className="app-card app-pad" aria-labelledby="hs-details">
              <p className="app-label" id="hs-details">Details</p>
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
                    <span className="app-small">Delete this analysis?</span>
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

        {load === "ready" && results && <PastResultsView results={results} category={category} onCategory={setCategory} />}
      </AppShell>
  );
}

const CATEGORIES: { id: Category; label: string }[] = [
  { id: "foundation", label: "Foundation" },
  { id: "concealer", label: "Concealer" },
  { id: "lipstick", label: "Lipstick" },
  { id: "blush", label: "Blush" },
];

// What this analysis recommended: colours to wear and avoid, makeup matches and frame colours,
// each with a way to try it on.
function PastResultsView({ results, category, onCategory }: {
  results: PastResults;
  category: Category;
  onCategory: (c: Category) => void;
}) {
  const match = results.matches[category];
  return (
    <>
      <section className="app-card app-pad" aria-labelledby="hs-wear">
        <p className="app-label" id="hs-wear">Colours to wear</p>
        <p className="app-muted app-small">{results.wear_note}</p>
        <ul className="hs-swatches">
          {results.wear.map((c) => (
            <li key={c.name}>
              <span className="app-dot" style={{ backgroundColor: c.base_hex }} aria-hidden="true" />
              <span>{c.name}</span>
              <Link className="hs-btn" href={tryOnHref({ kind: "clothes", hex: c.base_hex, name: c.name })}>Try on</Link>
            </li>
          ))}
        </ul>
        <p className="app-label hs-sub">Colours to avoid</p>
        <ul className="hs-swatches">
          {results.avoid.map((c) => (
            <li key={c.name} title={c.reason}>
              <span className="app-dot" style={{ backgroundColor: c.hex }} aria-hidden="true" />
              <span>{c.name}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="app-card app-pad" aria-labelledby="hs-makeup">
        <p className="app-label" id="hs-makeup">Makeup matches</p>
        <div className="app-segment" role="radiogroup" aria-label="Makeup type">
          {CATEGORIES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={category === c.id} onClick={() => onCategory(c.id)}>
              {c.label} ({results.matches[c.id]?.results.length ?? 0})
            </button>
          ))}
        </div>
        {match && match.results.length ? (
          <ol className="hs-list hs-products">
            {match.results.map((r) => (
              <li key={r.shade_id} className="hs-row">
                <span className="hs-skin" style={{ backgroundColor: r.shade_hex }} aria-hidden="true" />
                <span className="hs-main">
                  <strong>{r.brand} · {r.product_name}</strong>
                  <span className="app-muted app-small">Shade {r.shade_name} · {Math.round(r.match_score)}% match</span>
                </span>
                <span className="hs-actions">
                  {category === "lipstick" && (
                    <Link className="hs-btn" href={tryOnHref({
                      kind: "lipstick", hex: r.shade_hex, name: `${r.product_name} (${r.shade_name})`,
                    })}>Try on</Link>
                  )}
                  {r.buy_link && <a className="hs-btn" href={r.buy_link} target="_blank" rel="noopener noreferrer">Buy</a>}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="app-muted app-small">No {category} products in the catalogue yet.</p>
        )}
        <p className="app-muted app-small">Products are ranked for this analysis from today&apos;s catalogue.</p>
      </section>

      <section className="app-card app-pad" aria-labelledby="hs-frames">
        <p className="app-label" id="hs-frames">Frame colours</p>
        <ul className="hs-swatches">
          {results.frame_colours.map((c) => (
            <li key={c.name}>
              <span className="app-dot" style={{ backgroundColor: c.hex }} aria-hidden="true" />
              <span>{c.name}</span>
              <Link className="hs-btn" href={tryOnHref({ kind: "glasses", hex: c.hex, name: c.name })}>Try on</Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
