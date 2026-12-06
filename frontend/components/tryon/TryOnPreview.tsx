"use client";

// Static try-on (US17): upload a photo once, then try lipstick, glasses or a clothing colour.
// Self-contained so it can go on its own page (/preview) or straight into the dashboard:
//   import TryOnPreview from "@/components/tryon/TryOnPreview";
//   <TryOnPreview />                      or   <TryOnPreview defaultTab="glasses" />
import { ChangeEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ApiError } from "@/lib/api";
import { FRAME_STYLES, FrameStyle, MAX_PHOTO_BYTES, Neckline, PHOTO_TYPES, previewApi } from "@/lib/preview";
import { preferencesApi } from "@/lib/preferences";
import { WardrobeItem, wardrobeApi } from "@/lib/wardrobe";
import "./TryOnPreview.css";

export type TryOnTab = "lipstick" | "glasses" | "wardrobe";

interface Swatch {
  name: string;
  hex: string;
}

const LIP_SHADES: Swatch[] = [
  { name: "Nude", hex: "#C48A7A" },
  { name: "Rose", hex: "#B5485D" },
  { name: "Coral", hex: "#E9736B" },
  { name: "Red", hex: "#C0392B" },
  { name: "Berry", hex: "#8A1F4B" },
  { name: "Plum", hex: "#6E2C4F" },
];

const FRAME_COLOURS: Swatch[] = [
  { name: "Black", hex: "#2B2B2B" },
  { name: "Tortoise", hex: "#6B4226" },
  { name: "Gold", hex: "#B8860B" },
  { name: "Silver", hex: "#C0C0C0" },
  { name: "Navy", hex: "#1F3A5F" },
  { name: "Burgundy", hex: "#8B1A1A" },
];

const TABS: { id: TryOnTab; label: string }[] = [
  { id: "lipstick", label: "Lipstick" },
  { id: "glasses", label: "Glasses" },
  { id: "wardrobe", label: "Wardrobe colour" },
];

function SwatchPicker({
  label, swatches, value, onChange,
}: { label: string; swatches: Swatch[]; value: string; onChange: (hex: string) => void }) {
  const custom = !swatches.some((s) => s.hex.toUpperCase() === value.toUpperCase());
  return (
    <fieldset className="to-group">
      <legend>{label}</legend>
      <div className="to-swatches" role="radiogroup" aria-label={label}>
        {swatches.map((s, i) => (
          <button
            key={`${s.hex}-${i}`}
            type="button"
            role="radio"
            aria-checked={s.hex.toUpperCase() === value.toUpperCase()}
            className="to-swatch"
            onClick={() => onChange(s.hex)}
            title={s.name}
          >
            <span className="to-dot" style={{ backgroundColor: s.hex }} aria-hidden="true" />
            <span className="to-swatch-name">{s.name}</span>
          </button>
        ))}
        <label className={`to-swatch to-custom${custom ? " is-on" : ""}`} title="Pick any colour">
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value.toUpperCase())}
            aria-label={`${label}: custom colour`}
          />
          <span className="to-swatch-name">Custom</span>
        </label>
      </div>
    </fieldset>
  );
}

export default function TryOnPreview({ defaultTab = "lipstick" }: { defaultTab?: TryOnTab }) {
  const [tab, setTab] = useState<TryOnTab>(defaultTab);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultLabel, setResultLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // options
  const [lipHex, setLipHex] = useState(LIP_SHADES[1].hex);
  const [intensity, setIntensity] = useState(70);
  const [frameStyle, setFrameStyle] = useState<FrameStyle>("round");
  const [frameHex, setFrameHex] = useState(FRAME_COLOURS[0].hex);
  const [clothHex, setClothHex] = useState("#C19A6B");
  const [neckline, setNeckline] = useState<Neckline>("round");

  // the user's own colours, if they have any
  const [lipFavs, setLipFavs] = useState<Swatch[]>([]);
  const [frameFavs, setFrameFavs] = useState<Swatch[]>([]);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);

  useEffect(() => {
    preferencesApi
      .get()
      .then((p) => {
        setLipFavs(p.favourite_lip_colours);
        setFrameFavs(p.frame_colours);
        if (p.frame_styles.length) setFrameStyle(p.frame_styles[0]);
      })
      .catch(() => {}); // optional extras: the try-on works without them
    wardrobeApi
      .list()
      .then((items) => {
        setWardrobe(items);
        if (items.length) setClothHex(items[0].colour_hex);
      })
      .catch(() => {});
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
    setPhoto(file);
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
        url = await previewApi.lipstick(photo, lipHex, intensity / 100);
        label = `Lipstick ${[...LIP_SHADES, ...lipFavs].find((s) => s.hex === lipHex)?.name || lipHex}`;
      } else if (tab === "glasses") {
        url = await previewApi.glasses(photo, frameStyle, frameHex);
        label = `${frameStyle} frames`;
      } else {
        url = await previewApi.drape(photo, clothHex, neckline);
        label = wardrobe.find((w) => w.colour_hex === clothHex)?.name || `Colour ${clothHex}`;
      }
      setResultUrl(url);
      setResultLabel(label);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const wardrobeSwatches: Swatch[] = wardrobe.map((w) => ({
    name: w.colour_name ? `${w.name} (${w.colour_name})` : w.name,
    hex: w.colour_hex,
  }));

  return (
    <section className="to-card" aria-labelledby="to-title">
      <div className="to-head">
        <div>
          <h2 className="to-title" id="to-title">Try it on</h2>
          <p className="to-muted">See a lipstick, frames or a clothing colour on your own photo.</p>
        </div>
        {photo && (
          <button type="button" className="to-ghost" onClick={() => fileInput.current?.click()}>
            Change photo
          </button>
        )}
      </div>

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
            Front-facing, good light, face clearly visible. JPG, PNG or WEBP up to 8 MB.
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
                  <SwatchPicker label="Shade" swatches={[...lipFavs, ...LIP_SHADES]} value={lipHex} onChange={setLipHex} />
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
                    <div className="to-chips">
                      {FRAME_STYLES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          className="to-chip"
                          aria-pressed={frameStyle === s}
                          onClick={() => setFrameStyle(s)}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <SwatchPicker label="Frame colour" swatches={[...frameFavs, ...FRAME_COLOURS]} value={frameHex} onChange={setFrameHex} />
                </>
              )}

              {tab === "wardrobe" && (
                <>
                  {wardrobeSwatches.length ? (
                    <SwatchPicker label="From my wardrobe" swatches={wardrobeSwatches} value={clothHex} onChange={setClothHex} />
                  ) : (
                    <>
                      <p className="to-muted to-note">
                        Your wardrobe is empty. <Link href="/wardrobe">Add some pieces</Link> to try their colours, or pick
                        any colour below.
                      </p>
                      <SwatchPicker label="Colour" swatches={[]} value={clothHex} onChange={setClothHex} />
                    </>
                  )}
                  <fieldset className="to-group">
                    <legend>Neckline</legend>
                    <div className="to-chips">
                      {(["round", "v"] as Neckline[]).map((n) => (
                        <button key={n} type="button" className="to-chip" aria-pressed={neckline === n} onClick={() => setNeckline(n)}>
                          {n === "v" ? "V-neck" : "Round"}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <p className="to-muted to-small">
                    Shows the colour just under your face, the way stylists drape fabric to test a colour.
                  </p>
                </>
              )}

              <button type="button" className="to-primary" onClick={tryOn} disabled={busy}>
                {busy ? "Creating preview…" : "Try it on"}
              </button>
              {error && <p className="to-error" role="alert">{error}</p>}
              <p className="to-muted to-small">Your photo is only used to make the preview and is never saved.</p>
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
