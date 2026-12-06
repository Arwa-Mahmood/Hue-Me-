"use client";

// Makeup matches: foundation & concealer by ΔE to your skin (FR13, FR14), lipstick & blush by
// your seasonal palette (FR15), with buy links (FR17) and edge states (UC10). Wireframes 10, 11, 12.
// All four tabs load together in ONE call; switching tabs never reloads.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Category, MatchResult, colourApi } from "@/lib/colour";
import { tryOnHref } from "@/lib/tryOnLink";
import ColourShell, { Segment, errorText, handleAuthError } from "../ColourShell";

const TAB_TEXT: Record<Category, string> = {
  foundation: "Foundation",
  concealer: "Concealer",
  lipstick: "Lipstick",
  blush: "Blush",
};

export default function MakeupPage() {
  const [tab, setTab] = useState<Category>("foundation");
  const [all, setAll] = useState<Record<Category, MatchResult> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noAnalysis, setNoAnalysis] = useState(false);

  useEffect(() => {
    colourApi.matchAll()
      .then(setAll)
      .catch((err) => {
        if (handleAuthError(err)) return;
        if (err?.status === 404) setNoAnalysis(true);
        else setError(errorText(err));
      })
      .finally(() => setLoading(false));
  }, []);

  const data: MatchResult | null = all ? all[tab] : null;

  const bySkin = data?.method === "skin";

  return (
    <ColourShell title="Makeup matches" intro="Shades from our catalogue, ranked for you, each with the reason it was picked.">
      {noAnalysis ? (
        <section className="app-card app-pad">
          <h2 className="app-h2">No analysis yet</h2>
          <p className="app-muted">We need your skin shade before we can match makeup.</p>
          <Link href="/colour/analyse" className="app-button">Analyse my skin</Link>
        </section>
      ) : (
        <section className="app-card app-pad cl-stack">
          <Segment<Category> label="Product type" options={["foundation", "concealer", "lipstick", "blush"]}
            value={tab} onChange={setTab}
            labels={all
              ? (Object.fromEntries(Object.entries(TAB_TEXT).map(([k, v]) =>
                  [k, `${v} (${all[k as Category].results.length})`])) as Record<Category, string>)
              : TAB_TEXT} />

          {data && !loading && (
            <p className="app-muted app-small" style={{ margin: 0 }}>
              {bySkin
                ? <>Matched to your skin <span className="app-dot" style={{ display: "inline-block", verticalAlign: "-2px", backgroundColor: data.skin_hex }} /> {data.skin_hex}. Lower ΔE means a closer match; {data.threshold.toFixed(1)} or less is a close match.</>
                : <>Ranked by how well each shade fits your {data.season} palette.</>}
            </p>
          )}

          {loading && <p className="app-muted" role="status">Finding matches for all four tabs…</p>}
          {error && <p className="cl-error" role="alert">{error}</p>}

          {data && !loading && (
            data.message ? (
              <p className="cl-note">{data.message} The admin can add some from the admin page.</p>
            ) : (
              <>
                {!data.close_matches_found && (
                  <p className="cl-note">
                    {bySkin
                      ? `No shade within ΔE ${data.threshold.toFixed(1)} of your skin yet, so here are the closest ones instead. Swatch before buying.`
                      : `Nothing in stock sits close to your ${data.season} palette yet, so here are the nearest shades.`}
                  </p>
                )}
                <ul className="cl-products">
                  {data.results.map((r) => (
                    <li key={r.shade_id} className="cl-product">
                      <span className="cl-rank" aria-label={`Rank ${r.rank}`}>{r.rank}</span>
                      <span className="cl-product-dot" style={{ backgroundColor: r.shade_hex }} aria-hidden="true" />
                      <div>
                        <h3>{r.brand} · {r.product_name}</h3>
                        <p>Shade {r.shade_name} · {r.shade_hex}{r.nearest_palette_colour ? ` · near ${r.nearest_palette_colour}` : ""}</p>
                        <div className="cl-meter">
                          <span>ΔE {r.delta_e.toFixed(1)}</span>
                          <div className="db-bar" role="meter" aria-label="Match score" aria-valuemin={0}
                            aria-valuemax={100} aria-valuenow={r.match_score}>
                            <span style={{ width: `${r.match_score}%` }} />
                          </div>
                          <span>{Math.round(r.match_score)}% match</span>
                        </div>
                        <details className="cl-why">
                          <summary>Why?</summary>
                          <p>{r.reason}</p>
                        </details>
                      </div>
                      <div className="cl-product-actions">
                        {r.category.toLowerCase() === "lipstick" && (
                          <Link className="cl-button-ghost" href={tryOnHref({
                            kind: "lipstick", hex: r.shade_hex, name: `${r.product_name} (${r.shade_name})`,
                          })}>Try on</Link>
                        )}
                        {r.buy_link && (
                          <a className="cl-button-ghost" href={r.buy_link} target="_blank" rel="noopener noreferrer">Buy</a>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )
          )}
        </section>
      )}
    </ColourShell>
  );
}
