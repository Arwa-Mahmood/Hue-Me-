"use client";

// Try on (US17): upload a photo once, then try what Hue&Me recommended for you: lipsticks
// matched to your palette, frames for your face shape, your colours, your wardrobe and your
// saved outfits. Other pages link here with something already picked (lib/tryOnLink.ts).
// Every successful preview is saved to your try-on history (what you tried, never the photo).
import { ChangeEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ApiError } from "@/lib/api";
import { SavedOutfit, TryOnKind, outfitMainPiece, outfitsApi, pieceName } from "@/lib/activity";
import { colourApi, type AllRecommendations, type Glasses, type ShadeMatch } from "@/lib/colour";
import { FRAME_STYLES, FrameStyle, MAX_PHOTO_BYTES, PHOTO_TYPES, previewApi } from "@/lib/preview";
import { preferencesApi } from "@/lib/preferences";
import { getSelfie, loadSelfie, setSelfie } from "@/lib/selfie";
import { frameStyleFor, readTryOnPick } from "@/lib/tryOnLink";
import { WardrobeItem, wardrobeApi } from "@/lib/wardrobe";
import "./TryOnPreview.css";

interface Swatch {
  name: string;
  hex: string;
}

interface Group {
  label: string;
  swatches: Swatch[];
}

// Only used when the user has no analysis yet, so there is nothing personal to offer
const LIP_FALLBACK: Swatch[] = [
  { name: "Nude", hex: "#C48A7A" },
  { name: "Rose", hex: "#B5485D" },
  { name: "Coral", hex: "#E9736B" },
  { name: "Red", hex: "#C0392B" },
  { name: "Berry", hex: "#8A1F4B" },
];
const FRAME_FALLBACK: Swatch[] = [
  { name: "Black", hex: "#2B2B2B" },
  { name: "Tortoise", hex: "#6B4226" },
  { name: "Gold", hex: "#B8860B" },
  { name: "Silver", hex: "#C0C0C0" },
];

const TABS: { id: TryOnKind; label: string }[] = [
  { id: "lipstick", label: "Lipstick" },
  { id: "glasses", label: "Glasses" },
  { id: "clothes", label: "Clothes" },
];

// Red / pink / coral / berry palette colours make sense as lip colours; greens and blues don't
function isLipColour(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 0.15) return false; // too grey
  let h: number;
  if (max === r) h = ((g - b) / (max - min) + 6) % 6;
  else if (max === g) h = (b - r) / (max - min) + 2;
  else h = (r - g) / (max - min) + 4;
  const deg = h * 60;
  return deg <= 25 || deg >= 315;
}

// Same colour = same pick (a colour sent from another page may carry a slightly different name)
const sameSwatch = (a: Swatch, b: Swatch) => a.hex.toUpperCase() === b.hex.toUpperCase();

function SwatchGroups({
  legend, groups, value, onChange, empty,
}: {
  legend: string;
  groups: Group[];
  value: Swatch;
  onChange: (s: Swatch) => void;
  empty?: React.ReactNode;
}) {
  const shown = groups.filter((g) => g.swatches.length);
  const listed = shown.some((g) => g.swatches.some((s) => sameSwatch(s, value)));
  return (
    <fieldset className="to-group">
      <legend>{legend}</legend>
      {!shown.length && empty}
      {shown.map((g) => (
        <div key={g.label} className="to-subgroup">
          <p className="to-subhead">{g.label}</p>
          <div className="to-swatches" role="radiogroup" aria-label={g.label}>
            {g.swatches.map((s, i) => (
              <button
                key={`${s.hex}-${s.name}-${i}`}
                type="button"
                role="radio"
                aria-checked={sameSwatch(s, value)}
                className="to-swatch"
                onClick={() => onChange(s)}
                title={`${s.name} ${s.hex}`}
              >
                <span className="to-dot" style={{ backgroundColor: s.hex }} aria-hidden="true" />
                <span className="to-swatch-name">{s.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="to-subgroup">
        <p className="to-subhead">Or any colour</p>
        <label className={`to-swatch to-custom${!listed ? " is-on" : ""}`} title="Pick any colour">
          <input
            type="color"
            value={value.hex}
            onChange={(e) => onChange({ name: `Colour ${e.target.value.toUpperCase()}`, hex: e.target.value.toUpperCase() })}
            aria-label={`${legend}: custom colour`}
          />
          <span className="to-swatch-name">{!listed ? value.name : "Custom"}</span>
        </label>
      </div>
    </fieldset>
  );
}

export default function TryOnPreview() {
  // Something picked on another page (My colours, Makeup, Glasses, Wardrobe, Outfits)?
  const pick = readTryOnPick(useSearchParams());

  const [tab, setTab] = useState<TryOnKind>(pick?.kind ?? "lipstick");
  // Reuse the selfie from Analyse (or an earlier try-on) kept on this device, instead of asking again
  const [photo, setPhoto] = useState<File | null>(getSelfie);
  const photoRef = useRef<File | null>(photo); // so a late load never replaces a photo just chosen
  const [photoUrl, setPhotoUrl] = useState<string | null>(() => {
    const f = getSelfie();
    return f ? URL.createObjectURL(f) : null;
  });
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultLabel, setResultLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // what's picked on each tab
  const fromLink = (kind: TryOnKind) => (pick?.kind === kind ? { name: pick.name, hex: pick.hex } : null);
  const [lip, setLip] = useState<Swatch>(fromLink("lipstick") ?? LIP_FALLBACK[1]);
  const [intensity, setIntensity] = useState(70);
  const [frameStyle, setFrameStyle] = useState<FrameStyle>(pick?.style ?? "round");
  const [frame, setFrame] = useState<Swatch>(fromLink("glasses") ?? FRAME_FALLBACK[0]);
  const [cloth, setCloth] = useState<Swatch>(fromLink("clothes") ?? { name: "Camel", hex: "#C19A6B" });

  // everything recommended for this user (each one optional: the try-on works without it)
  const [recs, setRecs] = useState<AllRecommendations | null>(null);
  const [lipMatches, setLipMatches] = useState<ShadeMatch[]>([]);
  const [glasses, setGlasses] = useState<Glasses | null>(null);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);
  const [outfits, setOutfits] = useState<SavedOutfit[]>([]);
  const [lipFavs, setLipFavs] = useState<Swatch[]>([]);
  const [frameFavs, setFrameFavs] = useState<Swatch[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Not loaded on this page yet? Read it from this device's storage
  useEffect(() => {
    loadSelfie().then((f) => {
      if (!f || photoRef.current) return;
      setPhoto(f);
      setPhotoUrl(URL.createObjectURL(f));
    });
  }, []);

  const forgetPhoto = () => {
    photoRef.current = null;
    setSelfie(null);
    setPhoto(null);
    setPhotoUrl(null);
    setResultUrl(null);
  };

  useEffect(() => {
    const quiet = <T,>(p: Promise<T>) => p.catch(() => null);
    const picked = pick !== null;
    Promise.all([
      quiet(colourApi.allRecommendations()),
      quiet(colourApi.match("lipstick", 8)),
      quiet(colourApi.glasses()),
      quiet(wardrobeApi.list()),
      quiet(outfitsApi.list()),
      quiet(preferencesApi.get()),
    ]).then(([r, lips, g, items, saved, prefs]) => {
      setRecs(r);
      const matches = lips?.results ?? [];
      setLipMatches(matches);
      setGlasses(g);
      setWardrobe(items ?? []);
      setOutfits(saved ?? []);
      setLipFavs(prefs?.favourite_lip_colours ?? []);
      setFrameFavs(prefs?.frame_colours ?? []);
      // Start on the best recommendation, unless another page already picked something
      if (!picked) {
        if (matches.length) setLip({ name: `${matches[0].product_name} (${matches[0].shade_name})`, hex: matches[0].shade_hex });
        const firstFrame = g && !g.needs_face_shape ? g.frames.map((f) => frameStyleFor(f.shape)).find(Boolean) : null;
        if (firstFrame) setFrameStyle(firstFrame);
        else if (prefs?.frame_styles.length) setFrameStyle(prefs.frame_styles[0]);
        if (g?.colours.length) setFrame({ name: g.colours[0].name, hex: g.colours[0].hex });
        const wear = r?.palette.wear[0];
        if (wear) setCloth({ name: wear.name, hex: wear.base_hex });
      }
      setLoaded(true);
    });
    // runs once: `pick` comes from the URL the page was opened with
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // free the browser memory used by old images
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);
  useEffect(() => () => { if (resultUrl) URL.revokeObjectURL(resultUrl); }, [resultUrl]);

  const choosePhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so choosing the same file again still triggers a change
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return setError("Choose a JPG, PNG or WEBP photo.");
    if (file.size > MAX_PHOTO_BYTES) return setError("That photo is over 8 MB. Choose a smaller one.");
    setError(null);
    setResultUrl(null);
    photoRef.current = file;
    setPhoto(file);
    setSelfie(file);
    setPhotoUrl(URL.createObjectURL(file));
  };

  const tryOn = async () => {
    if (!photo) return;
    setBusy(true);
    setError(null);
    try {
      let url: string;
      let label: string;
      if (tab === "lipstick") {
        label = `Lipstick: ${lip.name}`;
        url = await previewApi.lipstick(photo, lip.hex, intensity / 100, label);
      } else if (tab === "glasses") {
        label = `${frameStyle} frames in ${frame.name}`;
        url = await previewApi.glasses(photo, frameStyle, frame.hex, label);
      } else {
        label = cloth.name;
        url = await previewApi.clothes(photo, cloth.hex, label);
      }
      setResultUrl(url);
      setResultLabel(label);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  // ----- what each tab offers -----
  const personal = recs !== null;
  const lipGroups: Group[] = [
    { label: "Matched for you (makeup)", swatches: lipMatches.map((m) => ({ name: `${m.product_name} (${m.shade_name})`, hex: m.shade_hex })) },
    {
      label: "From your colours",
      swatches: recs
        ? [...recs.palette.wear.map((c) => ({ name: c.name, hex: c.base_hex })), ...recs.now.accents.map((c) => ({ name: c.name, hex: c.hex }))]
            .filter((s) => isLipColour(s.hex))
        : [],
    },
    { label: "Your favourites", swatches: lipFavs },
    { label: "Popular shades", swatches: personal ? [] : LIP_FALLBACK },
  ];

  const recommendedStyles = glasses && !glasses.needs_face_shape
    ? glasses.frames.flatMap((f) => {
        const style = frameStyleFor(f.shape);
        return style ? [{ style, name: f.shape }] : [];
      }).filter((r, i, all) => all.findIndex((o) => o.style === r.style) === i) // e.g. Square + Wayfarer draw the same
    : [];
  const avoidStyles = new Set(
    glasses && !glasses.needs_face_shape ? glasses.avoid.map((f) => frameStyleFor(f.shape)).filter(Boolean) : [],
  );
  const recommendedSet = new Set(recommendedStyles.map((r) => r.style));
  const frameGroups: Group[] = [
    { label: glasses ? "Frame colours for your season" : "Frame colours", swatches: glasses?.colours.map((c) => ({ name: c.name, hex: c.hex })) ?? [] },
    { label: "Your favourites", swatches: frameFavs },
    { label: "Classic colours", swatches: glasses?.colours.length ? [] : FRAME_FALLBACK },
  ];

  const outfitSwatches: Swatch[] = outfits.flatMap((o) => {
    const main = outfitMainPiece(o.pieces);
    return main ? [{ name: `Outfit: ${o.pieces.map(pieceName).join(", ")}`, hex: main.hex }] : [];
  });
  const clothGroups: Group[] = [
    { label: "Your colours", swatches: recs?.palette.wear.map((c) => ({ name: c.name, hex: c.base_hex })) ?? [] },
    { label: "Saved outfits (tries the top or dress)", swatches: outfitSwatches },
    {
      label: "From your wardrobe",
      swatches: wardrobe.map((w) => ({ name: w.colour_name ? `${w.name} (${w.colour_name})` : w.name, hex: w.colour_hex })),
    },
  ];

  return (
    <section className="to-card" aria-labelledby="to-title">
      <div className="to-head">
        <div>
          <h2 className="to-title" id="to-title">Try it on</h2>
          <p className="to-muted">
            Try what we recommended for you on your own photo: matched lipsticks, frames for your face, your colours
            and your outfits.
          </p>
        </div>
        {photo && (
          <div className="to-photo-actions">
            <button type="button" className="to-ghost" onClick={() => fileInput.current?.click()}>
              Change photo
            </button>
            <button type="button" className="to-ghost" onClick={forgetPhoto}>
              Forget my photo
            </button>
          </div>
        )}
      </div>

      {loaded && !personal && (
        <p className="to-note to-muted">
          <Link href="/colour/analyse">Analyse your skin</Link> first to get colours, lipsticks and frames picked for
          you. Until then you can try the general shades below.
        </p>
      )}
      {pick && (
        <p className="to-note to-muted">
          Ready to try: <strong>{pick.name}</strong>
          {photo ? "." : ". Upload a photo to see it on you."}
        </p>
      )}

      <input
        ref={fileInput}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        onChange={choosePhoto}
        className="to-hidden"
        aria-label="Choose a photo"
      />

      {!photo ? (
        <button type="button" className="to-drop" onClick={() => fileInput.current?.click()}>
          <span className="to-drop-title">Upload a selfie</span>
          <span className="to-muted">
            Front-facing, good light, from the chest up so your top shows. JPG, PNG or WEBP up to 8 MB.
          </span>
        </button>
      ) : (
        <>
          <div className="to-tabs" role="tablist" aria-label="What to try on">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`to-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls="to-panel"
                className="to-tab"
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="to-layout">
            <div className="to-options" role="tabpanel" id="to-panel" aria-labelledby={`to-tab-${tab}`}>
              {tab === "lipstick" && (
                <>
                  <SwatchGroups legend="Shade" groups={lipGroups} value={lip} onChange={setLip} />
                  <label className="to-group to-range">
                    <span>Intensity <strong>{intensity}%</strong></span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={intensity}
                      onChange={(e) => setIntensity(Number(e.target.value))}
                    />
                  </label>
                </>
              )}

              {tab === "glasses" && (
                <>
                  <fieldset className="to-group">
                    <legend>Frame style</legend>
                    {glasses?.needs_face_shape && (
                      <p className="to-muted to-small">
                        Pick your face shape on <Link href="/colour/results">My colours</Link> to see which frames suit you.
                      </p>
                    )}
                    {recommendedStyles.length > 0 && glasses && !glasses.needs_face_shape && (
                      <>
                        <p className="to-subhead">Suit your {glasses.face_shape} face</p>
                        <div className="to-chips">
                          {recommendedStyles.map((r) => (
                            <button
                              key={r.name}
                              type="button"
                              className="to-chip"
                              aria-pressed={frameStyle === r.style}
                              onClick={() => setFrameStyle(r.style)}
                            >
                              {r.name}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <p className="to-subhead">{recommendedStyles.length ? "Other styles" : "Styles"}</p>
                    <div className="to-chips">
                      {FRAME_STYLES.filter((s) => !recommendedSet.has(s)).map((s) => (
                        <button
                          key={s}
                          type="button"
                          className="to-chip"
                          aria-pressed={frameStyle === s}
                          onClick={() => setFrameStyle(s)}
                        >
                          {s}{avoidStyles.has(s) ? " (not ideal)" : ""}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <SwatchGroups legend="Frame colour" groups={frameGroups} value={frame} onChange={setFrame} />
                </>
              )}

              {tab === "clothes" && (
                <>
                  <SwatchGroups
                    legend="Colour"
                    groups={clothGroups}
                    value={cloth}
                    onChange={setCloth}
                    empty={
                      <p className="to-muted to-note">
                        Nothing saved yet. <Link href="/wardrobe">Add wardrobe pieces</Link> or{" "}
                        <Link href="/outfits">build an outfit</Link> to try them here.
                      </p>
                    }
                  />
                  <p className="to-muted to-small">
                    Recolours the top you&apos;re wearing in the photo, so use one that shows you from the chest up.
                  </p>
                </>
              )}

              <button type="button" className="to-primary" onClick={tryOn} disabled={busy}>
                {busy ? "Creating preview…" : "Try it on"}
              </button>
              {error && <p className="to-error" role="alert">{error}</p>}
              <p className="to-muted to-small">
                Your photo stays on this device until you log out or forget it, and is never saved on our server.
                What you try is added to your{" "}
                <Link href="/history">history</Link>.
              </p>
            </div>

            <div className="to-images">
              <figure className="to-figure">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL, next/image can't optimise it */}
                {photoUrl && <img src={photoUrl} alt="Your photo" />}
                <figcaption>Before</figcaption>
              </figure>
              <figure className="to-figure" aria-live="polite" aria-busy={busy}>
                {resultUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- blob URL from the backend
                  <img src={resultUrl} alt={`Your photo with ${resultLabel}`} />
                ) : (
                  <div className="to-placeholder">{busy ? "Working on it…" : "Your preview appears here"}</div>
                )}
                <figcaption>
                  {resultUrl ? (
                    <>
                      {resultLabel}
                      <a className="to-download" href={resultUrl} download="hueme-try-on.png">Download</a>
                    </>
                  ) : (
                    "After"
                  )}
                </figcaption>
              </figure>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
