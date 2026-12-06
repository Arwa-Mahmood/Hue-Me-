"use client";

// Analyse skin: upload a selfie (FR6) or enter a shade (FR7). Wireframes 5 + 6.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import SpectrumPicker from "@/components/SpectrumPicker";
import { colourApi } from "@/lib/colour";
import { setSelfie } from "@/lib/selfie";
import ColourShell, { Segment, errorText, handleAuthError } from "../ColourShell";

type Mode = "photo" | "shade";

const SKIN_SWATCHES = [
  { name: "Porcelain", hex: "#FFDFC4" },
  { name: "Warm Ivory", hex: "#F5D0B9" },
  { name: "Golden Sand", hex: "#F1C27D" },
  { name: "Honey Tan", hex: "#E0AC69" },
  { name: "Olive Caramel", hex: "#C19A6B" },
  { name: "Warm Bronze", hex: "#C68642" },
  { name: "Rich Umber", hex: "#8D5524" },
  { name: "Deep Espresso", hex: "#6B4226" },
];

const MAX_MB = 8;

export default function AnalysePage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("photo");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [hex, setHex] = useState("#E0AC69");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // Preview stays in the browser; free it when the photo changes or the page closes
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pickFile = (f: File | undefined) => {
    setError(null);
    if (!f) return;
    if (!["image/jpeg", "image/png"].includes(f.type)) {
      setError("Please choose a JPG or PNG photo.");
      return;
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      setError(`Please choose a photo under ${MAX_MB} MB.`);
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const run = async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await job();
      router.push("/colour/results");
    } catch (err) {
      if (!handleAuthError(err)) setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  // The selfie is also kept on this device (lib/selfie.ts), so Try on can use it without asking again
  const analysePhoto = () => file && run(() => colourApi.uploadPhoto(file).then(() => setSelfie(file)));

  const analyseShade = () => {
    const h = (hex.startsWith("#") ? hex : `#${hex}`).toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(h)) {
      setError("Enter a valid 6-digit hex code (e.g. #E0AC69).");
      return;
    }
    run(() => colourApi.analyseHex(h));
  };

  return (
    <ColourShell title="Analyse your skin" intro="Use a selfie, or enter your shade if you'd rather not upload one.">
      <section className="app-card app-pad cl-stack">
        <Segment<Mode>
          label="How to analyse"
          options={["photo", "shade"]}
          labels={{ photo: "Photo", shade: "Enter shade" }}
          value={mode}
          onChange={(m) => { setMode(m); setError(null); }}
        />

        {mode === "photo" ? (
          <>
            <label className="cl-drop" onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); pickFile(e.dataTransfer.files[0]); }}>
              <input
                ref={fileInput}
                className="cl-file"
                type="file"
                accept="image/jpeg,image/png"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview, never uploaded as-is
                <img src={preview} alt="Your selfie preview" />
              ) : (
                <span>
                  <strong>Choose a JPG or PNG selfie</strong>
                  <br />
                  <span className="app-muted">or drag it here. Face the camera in daylight, no filters.</span>
                </span>
              )}
            </label>
            <p className="app-muted app-small">
              Your photo is processed in memory and never stored. We only keep the results.
            </p>
            {error && <p className="cl-error" role="alert">{error}</p>}
            <div className="cl-row">
              <button type="button" className="cl-button" disabled={!file || busy} onClick={analysePhoto}>
                {busy ? "Analysing…" : "Analyse photo"}
              </button>
              {file && (
                <button type="button" className="cl-button-ghost" onClick={() => fileInput.current?.click()}>
                  Choose another
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <p className="app-label" style={{ margin: 0 }}>Pick a swatch</p>
            <ul className="cl-skins" role="radiogroup" aria-label="Skin shade">
              {SKIN_SWATCHES.map((s) => (
                <li key={s.hex}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={hex.toUpperCase() === s.hex}
                    className="cl-skin"
                    onClick={() => setHex(s.hex)}
                  >
                    <span style={{ backgroundColor: s.hex }} />
                    <span>{s.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="cl-row">
              <span className="cl-field-label">Or a hex code</span>
              <SpectrumPicker value={hex} onChange={setHex} fallback="#E0AC69" label="Pick your skin shade" />
              <input
                className="cl-input"
                value={hex}
                onChange={(e) => setHex(e.target.value)}
                placeholder="#E0AC69"
                aria-label="Skin hex code"
              />
            </div>
            {error && <p className="cl-error" role="alert">{error}</p>}
            <div>
              <button type="button" className="cl-button" disabled={busy} onClick={analyseShade}>
                {busy ? "Analysing…" : "Analyse shade"}
              </button>
            </div>
          </>
        )}
      </section>
    </ColourShell>
  );
}
