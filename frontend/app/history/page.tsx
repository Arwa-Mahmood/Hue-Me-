"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, clearSession, getToken } from "@/lib/api";
import {
  SavedOutfit, TryOnRecord, outfitMainPiece, outfitsApi, pieceName, tryonsApi,
} from "@/lib/activity";
import { HistoryItem, SOURCE_TEXT, formatDate, historyApi } from "@/lib/history";
import { confidenceLabel } from "@/lib/profile";
import { frameStyleFor, tryOnHref } from "@/lib/tryOnLink";
import AppShell from "@/components/AppShell";
import "../dashboard/dashboard.css";
import "./history.css";

type Load = "loading" | "ready" | "offline";
type Tab = "analyses" | "outfits" | "tryons";

const KIND_TEXT: Record<string, string> = { lipstick: "Lipstick", glasses: "Glasses", clothes: "Clothes" };

// History (US18): past skin analyses (click one for the details), saved outfits, and everything
// tried on in Try on (what was tried, never the photo). Newest first.
export default function HistoryPage() {
  const [load, setLoad] = useState<Load>("loading");
  const [tab, setTab] = useState<Tab>("analyses");
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [outfits, setOutfits] = useState<SavedOutfit[]>([]);
  const [tryons, setTryons] = useState<TryOnRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    Promise.all([historyApi.list(), outfitsApi.list(), tryonsApi.list()])
      .then(([list, saved, tried]) => {
        setItems(list);
        setOutfits(saved);
        setTryons(tried);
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

  const removeOutfit = (id: number) =>
    outfitsApi.remove(id)
      .then(() => setOutfits((l) => l.filter((o) => o.outfit_id !== id)))
      .catch((err: Error) => setError(`Couldn't delete: ${err.message}`));
  const removeTryon = (id: number) =>
    tryonsApi.remove(id)
      .then(() => setTryons((l) => l.filter((t) => t.tryon_id !== id)))
      .catch((err: Error) => setError(`Couldn't delete: ${err.message}`));

  const TABS: { id: Tab; label: string }[] = [
    { id: "analyses", label: `Analyses (${items.length})` },
    { id: "outfits", label: `Outfits (${outfits.length})` },
    { id: "tryons", label: `Try-ons (${tryons.length})` },
  ];

  return (
    <AppShell current="/history">
      <section className="app-card db-hero">
        <div>
          <h1 className="app-h1">History</h1>
          <p className="app-muted">Your past analyses, saved outfits and everything you&apos;ve tried on, newest first.</p>
          {load === "ready" && (
            <div className="app-segment hs-tabs" role="radiogroup" aria-label="Show">
              {TABS.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={tab === t.id} onClick={() => setTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {load === "loading" && <p className="app-card app-pad app-muted" role="status">Loading your history…</p>}
      {load === "offline" && (
        <p className="app-card app-pad app-error" role="alert">
          Can&apos;t reach the server right now. Try again in a moment.
        </p>
      )}
      {error && <p className="app-card app-pad app-error" role="alert">{error}</p>}

      {load === "ready" && tab === "analyses" && (
        items.length ? (
          <section className="app-card app-pad" aria-label="Analyses">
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
        ) : (
          <Empty title="No analyses yet" text="Analyse your skin and your first result will show up here."
            href="/colour/analyse" cta="Analyse my skin" />
        )
      )}

      {load === "ready" && tab === "outfits" && (
        outfits.length ? (
          <section className="app-card app-pad" aria-label="Saved outfits">
            <ol className="hs-list">
              {outfits.map((o) => {
                const main = outfitMainPiece(o.pieces);
                const names = o.pieces.map(pieceName).join(", ");
                return (
                  <li key={o.outfit_id} className="hs-row">
                    <span className="hs-dots" aria-hidden="true">
                      {o.pieces.map((p) => <span key={p.key} className="app-dot" style={{ backgroundColor: p.hex }} />)}
                    </span>
                    <span className="hs-main">
                      <strong>{names}</strong>
                      <time className="app-muted app-small" dateTime={o.created_at}>{formatDate(o.created_at)}</time>
                    </span>
                    <span className="hs-actions">
                      {main && (
                        <Link className="hs-btn" href={tryOnHref({ kind: "clothes", hex: main.hex, name: `Outfit: ${names}` })}>
                          Try on
                        </Link>
                      )}
                      <button type="button" className="hs-btn hs-btn-danger" onClick={() => removeOutfit(o.outfit_id)}>Delete</button>
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : (
          <Empty title="No saved outfits yet" text="Put an outfit together in the Outfit Builder and save it."
            href="/outfits" cta="Build an outfit" />
        )
      )}

      {load === "ready" && tab === "tryons" && (
        tryons.length ? (
          <section className="app-card app-pad" aria-label="Try-ons">
            <ol className="hs-list">
              {tryons.map((t) => {
                const style = t.style ? frameStyleFor(t.style) ?? undefined : undefined;
                // the picked thing's own name: "Lipstick: X" -> X, "cat-eye frames in Bronze" -> Bronze
                const name = t.label.replace(/^Lipstick: /, "").replace(/^.+ frames in /, "");
                return (
                  <li key={t.tryon_id} className="hs-row">
                    <span className="hs-skin" style={{ backgroundColor: t.hex }} aria-hidden="true" />
                    <span className="hs-main">
                      <strong>{t.label}</strong>
                      <span className="app-muted app-small">
                        {KIND_TEXT[t.kind] || t.kind} · <time dateTime={t.created_at}>{formatDate(t.created_at)}</time>
                      </span>
                    </span>
                    <span className="hs-actions">
                      <Link className="hs-btn" href={tryOnHref({ kind: t.kind, hex: t.hex, name, style })}>
                        Try again
                      </Link>
                      <button type="button" className="hs-btn hs-btn-danger" onClick={() => removeTryon(t.tryon_id)}>Delete</button>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className="app-muted app-small">Only what you tried is kept. Your photos are never saved.</p>
          </section>
        ) : (
          <Empty title="Nothing tried on yet" text="Try your recommended lipsticks, frames and colours on your own photo."
            href="/preview" cta="Go to Try on" />
        )
      )}
    </AppShell>
  );
}

function Empty({ title, text, href, cta }: { title: string; text: string; href: string; cta: string }) {
  return (
    <section className="app-card app-pad">
      <h2 className="app-h2">{title}</h2>
      <p className="app-muted">{text}</p>
      <Link href={href} className="app-button">{cta}</Link>
    </section>
  );
}
