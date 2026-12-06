"use client";

// My colours: colour type (FR8), "This looks wrong?" correction (FR9), wear / avoid with the
// palette / right now / choose switch (FR10 + time & season logic) and glasses (FR11).
// Wireframes 7, 8, 9. Every view comes back in ONE call, so switching is instant.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { confidenceLabel, DEPTH_TEXT } from "@/lib/profile";
import {
  AllRecommendations, Analysis, DEPTHS, Depth, FACE_SHAPES, FaceShape, Glasses, TIMES, TimeOfDay,
  UNDERTONES, Undertone, WEATHERS, Weather, WearView, colourApi,
} from "@/lib/colour";
import { frameStyleFor, tryOnHref } from "@/lib/tryOnLink";
import ColourShell, { Segment, SwatchCard, errorText, handleAuthError } from "../ColourShell";

type View = "palette" | "now" | "pick";

const VIEW_LABELS: Record<View, string> = { palette: "My palette", now: "Right now", pick: "Choose" };

function clockText(d: Date) {
  return d.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit", month: "long" });
}

export default function ResultsPage() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [recs, setRecs] = useState<AllRecommendations | null>(null);
  const [glasses, setGlasses] = useState<Glasses | null>(null);
  const [glassesError, setGlassesError] = useState<string | null>(null);
  const [load, setLoad] = useState<"loading" | "ready" | "empty" | "error">("loading");
  const [error, setError] = useState<string | null>(null);

  // "This looks wrong?" panel
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [undertone, setUndertone] = useState<Undertone | null>(null);
  const [depth, setDepth] = useState<Depth | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);

  // Palette view switch (no network: all views are already loaded)
  const [view, setView] = useState<View>("palette");
  const [time, setTime] = useState<TimeOfDay>("day");
  const [weather, setWeather] = useState<Weather>("summer");
  // Read in the browser once the data arrives (a clock read during the build would break it)
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const fail = useCallback((err: unknown) => {
    if (!handleAuthError(err)) setError(errorText(err));
  }, []);

  const loadGlasses = useCallback(() => {
    return colourApi.glasses().then((g) => {
      setGlasses(g);
      setGlassesError(null);
    }).catch((err) => {
      if (!handleAuthError(err)) setGlassesError(errorText(err));
    });
  }, []);

  // Everything at once: analysis, all colour views and glasses
  useEffect(() => {
    Promise.all([colourApi.me(), colourApi.allRecommendations().catch(() => null)])
      .then(([a, r]) => {
        if (!a) { setLoad("empty"); return; }
        setAnalysis(a);
        setUndertone(a.undertone);
        setDepth(a.depth);
        setRecs(r);
        setLoadedAt(new Date());
        setLoad("ready");
      })
      .catch((err) => { setLoad("error"); fail(err); });
    loadGlasses();
  }, [fail, loadGlasses]);

  const recalculate = async (reset = false) => {
    setSaving(true);
    setSaved(null);
    setError(null);
    try {
      const out = await colourApi.correct(reset ? { reset: true } : { undertone: undertone!, depth: depth! });
      setAnalysis({ ...out, face_shape: analysis?.face_shape });
      setUndertone(out.undertone);
      setDepth(out.depth);
      const [r] = await Promise.all([colourApi.allRecommendations(), loadGlasses()]);
      setRecs(r);
      setSaved(reset ? "Back to what we detected." : `Recalculated: you're now ${out.season}.`);
    } catch (err) {
      fail(err);
    } finally {
      setSaving(false);
    }
  };

  const chooseFaceShape = (shape: FaceShape) => {
    setGlassesError(null);
    colourApi.pickFaceShape(shape).then(setGlasses).catch((err) => {
      if (!handleAuthError(err)) setGlassesError(errorText(err));
    });
  };

  const shown: WearView | null = !recs ? null
    : view === "palette" ? recs.palette
    : view === "now" ? recs.now
    : recs.options[`${weather}-${time}`];
  const sorted = view !== "palette";

  return (
    <ColourShell title="My colours" intro="Your colour type, what to wear and avoid, and frames that suit you.">
      {load === "loading" && <p className="app-card app-pad app-muted" role="status">Loading your colours…</p>}

      {load === "empty" && (
        <section className="app-card app-pad">
          <h2 className="app-h2">No analysis yet</h2>
          <p className="app-muted">Upload a selfie or enter your shade to find your colours.</p>
          <Link href="/colour/analyse" className="app-button">Analyse my skin</Link>
        </section>
      )}

      {error && <p className="cl-error" role="alert">{error}</p>}

      {analysis && (
        <>
          {/* Colour type (FR8) */}
          <div className="app-grid">
            <section className="app-card app-pad" aria-labelledby="cl-type">
              <p className="app-label">Your colour type</p>
              <div className="db-season">
                <span className="db-skin" style={{ backgroundColor: analysis.skin_hex }} aria-hidden="true" />
                <div>
                  <h2 className="app-h2" id="cl-type">
                    {analysis.season}
                    {analysis.corrected && <span className="cl-badge">Corrected</span>}
                  </h2>
                  <p className="app-muted app-small">Skin shade {analysis.skin_hex}</p>
                </div>
              </div>
              <ul className="db-facts">
                <li><span>Undertone</span>{analysis.undertone}</li>
                <li><span>Depth</span>{DEPTH_TEXT[analysis.depth]}</li>
                <li><span>ITA°</span>{analysis.ita}</li>
                <li><span>Hue angle</span>{analysis.hue_angle}°</li>
              </ul>
              <div className="db-confidence">
                <div className="db-confidence-head">
                  <span>How sure we are</span>
                  <strong>{confidenceLabel(analysis.confidence)}</strong>
                </div>
                <div className="db-bar" role="meter" aria-label="How sure we are" aria-valuemin={0}
                  aria-valuemax={100} aria-valuenow={Math.round(analysis.confidence * 100)}>
                  <span style={{ width: `${analysis.confidence * 100}%` }} />
                </div>
              </div>
            </section>

            <section className="app-card app-pad" aria-labelledby="cl-how">
              <p className="app-label" id="cl-how">How we got this</p>
              <p className="app-text" style={{ marginTop: 0 }}>{analysis.summary}</p>
              <button type="button" className="cl-button-ghost" style={{ marginTop: 18 }}
                aria-expanded={adjustOpen} onClick={() => setAdjustOpen((o) => !o)}>
                {adjustOpen ? "Close" : "This looks wrong?"}
              </button>
            </section>
          </div>

          {/* Adjust result (FR9) */}
          {adjustOpen && (
            <section className="app-card app-pad cl-stack" aria-labelledby="cl-adjust">
              <p className="app-label" id="cl-adjust">Adjust your result</p>
              <p className="app-muted" style={{ margin: 0 }}>
                Lighting can fool the camera. Pick what matches your real skin and we&apos;ll redo your palette.
              </p>
              <div className="cl-row">
                <span className="cl-field-label">Undertone</span>
                <Segment label="Undertone" options={UNDERTONES} value={undertone} onChange={setUndertone} />
              </div>
              <div className="cl-row">
                <span className="cl-field-label">Depth</span>
                <Segment label="Depth" options={DEPTHS} value={depth} onChange={setDepth} labels={{ tan: "medium" }} />
              </div>
              <div className="cl-row">
                <button type="button" className="cl-button" disabled={saving} onClick={() => recalculate()}>
                  {saving ? "Recalculating…" : "Recalculate"}
                </button>
                {analysis.corrected && (
                  <button type="button" className="cl-button-ghost" disabled={saving} onClick={() => recalculate(true)}>
                    Reset to detected ({analysis.detected_undertone}, {DEPTH_TEXT[analysis.detected_depth]})
                  </button>
                )}
              </div>
              {saved && <p className="cl-success" role="status">{saved}</p>}
            </section>
          )}

          {/* Wear (FR10 + time & season) */}
          <section className="app-card app-pad cl-stack" aria-labelledby="cl-wear">
            <p className="app-label" id="cl-wear" style={{ margin: 0 }}>Colours to wear</p>
            <Segment<View> label="Show" options={["palette", "now", "pick"]} value={view} onChange={setView} labels={VIEW_LABELS} />

            {view === "now" && recs?.now.context && (
              <p className="cl-clock">
                Based on your device clock{loadedAt && ` (${clockText(loadedAt)})`}: <strong>{recs.now.context.label}</strong>
              </p>
            )}
            {view === "pick" && (
              <>
                <div className="cl-row">
                  <span className="cl-field-label">Time</span>
                  <Segment<TimeOfDay> label="Time of day" options={TIMES} value={time} onChange={setTime} />
                </div>
                <div className="cl-row">
                  <span className="cl-field-label">Time of year</span>
                  <Segment<Weather> label="Time of year" options={WEATHERS} value={weather} onChange={setWeather} />
                </div>
              </>
            )}

            {!recs && <p className="cl-error">Couldn&apos;t load your colours. Refresh to try again.</p>}

            {shown && recs && (
              <>
                <ul className={`cl-swatches${sorted ? " cl-has-top" : ""}`}>
                  {shown.wear.map((c) => (
                    <SwatchCard key={c.name} name={c.name} hex={c.hex} before={c.base_hex} topPick={c.top_pick}
                      tryHref={tryOnHref({ kind: "clothes", hex: c.hex, name: c.name })} />
                  ))}
                </ul>

                {shown.accents.length > 0 && (
                  <>
                    <p className="app-label" style={{ margin: "10px 0 0" }}>
                      {shown.accents[0].kind === "jewel" ? "Jewel tones" : "Seasonal extras"}
                    </p>
                    <ul className="cl-swatches">
                      {shown.accents.map((c) => <SwatchCard key={c.name} name={c.name} hex={c.hex}
                        tryHref={tryOnHref({ kind: "clothes", hex: c.hex, name: c.name })} />)}
                    </ul>
                  </>
                )}

                <div className="cl-notes">
                  <p><strong>Why these?</strong> {recs.wear_note}</p>
                  <p>{shown.context_note}</p>
                  {shown.accent_note && <p>{shown.accent_note}</p>}
                  {sorted && <p>The small dot on a swatch is the original palette shade before it was adjusted.</p>}
                </div>
              </>
            )}
          </section>

          {/* Avoid (FR10) */}
          {recs && (
            <section className="app-card app-pad cl-stack" aria-labelledby="cl-avoid">
              <p className="app-label" id="cl-avoid" style={{ margin: 0 }}>Colours to avoid</p>
              <ul className="cl-swatches">
                {recs.avoid.map((c) => <SwatchCard key={c.name} name={c.name} hex={c.hex} />)}
              </ul>
              <div className="cl-notes">
                <p><strong>Why avoid these?</strong></p>
                <ul>{recs.avoid_notes.map((n) => <li key={n}>{n}</li>)}</ul>
              </div>
            </section>
          )}

          {/* Glasses (FR11) */}
          <section className="app-card app-pad cl-stack" aria-labelledby="cl-glasses">
            <p className="app-label" id="cl-glasses" style={{ margin: 0 }}>Glasses</p>
            {glassesError && <p className="cl-error" role="alert">Glasses: {glassesError}</p>}
            {glasses?.needs_face_shape && <p className="cl-note">{glasses.message}</p>}
            <div className="cl-row">
              <span className="cl-field-label">Face shape</span>
              <Segment<FaceShape> label="Face shape" options={FACE_SHAPES}
                value={glasses && !glasses.needs_face_shape ? glasses.face_shape : null}
                onChange={chooseFaceShape} />
            </div>
            {glasses && !glasses.needs_face_shape && (
              <>
                <p className="app-muted" style={{ margin: 0 }}>
                  {analysis.face_shape === glasses.face_shape ? "Detected from your selfie. " : ""}
                  {glasses.summary} Not right? Pick another shape above.
                </p>
                <div className="app-grid">
                  <div>
                    <p className="app-label">Frames to try</p>
                    <ul className="cl-list">
                      {glasses.frames.map((f) => (
                        <li key={f.shape}>
                          <strong>{f.shape}</strong><p>{f.reason.replace(glasses.summary, "").trim()}</p>
                          {frameStyleFor(f.shape) && glasses.colours[0] && (
                            <Link className="cl-try" href={tryOnHref({
                              kind: "glasses", hex: glasses.colours[0].hex, name: glasses.colours[0].name,
                              style: frameStyleFor(f.shape) ?? undefined,
                            })}>Try on</Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="app-label">Frames to skip</p>
                    <ul className="cl-list cl-list-avoid">
                      {glasses.avoid.map((f) => (
                        <li key={f.shape}><strong>{f.shape}</strong><p>{f.reason}</p></li>
                      ))}
                    </ul>
                  </div>
                </div>
              </>
            )}
            {glasses && (
              <>
                <p className="app-label" style={{ margin: "6px 0 0" }}>Frame colours for {analysis.season}</p>
                <ul className="cl-swatches">
                  {glasses.colours.map((c) => <SwatchCard key={c.name} name={c.name} hex={c.hex}
                    tryHref={tryOnHref({
                      kind: "glasses", hex: c.hex, name: c.name,
                      style: !glasses.needs_face_shape
                        ? glasses.frames.map((f) => frameStyleFor(f.shape)).find(Boolean) ?? undefined : undefined,
                    })} />)}
                </ul>
              </>
            )}
          </section>

          <div className="cl-row">
            <Link href="/colour/makeup" className="cl-button">See makeup matches</Link>
            <Link href="/preview" className="cl-button">Try it on</Link>
            <Link href="/colour/analyse" className="cl-button-ghost">Start a new analysis</Link>
          </div>
        </>
      )}
    </ColourShell>
  );
}
