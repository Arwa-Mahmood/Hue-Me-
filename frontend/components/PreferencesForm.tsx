"use client";

// Makeup + glasses preferences card for the profile page (/me).
// Drop it in with:  import PreferencesForm from "@/components/PreferencesForm";
//                   <PreferencesForm />
import { FormEvent, useEffect, useState } from "react";
import {
  COVERAGES,
  FACE_SHAPES,
  FINISHES,
  FRAME_STYLES,
  MAKEUP_CATEGORIES,
  MAKEUP_STYLES,
  NamedColour,
  Preferences,
  preferencesApi,
} from "@/lib/preferences";
import "./PreferencesForm.css";

const HEX = /^#[0-9A-Fa-f]{6}$/;

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function ChipGroup<T extends string>({
  label, options, selected, onToggle,
}: { label: string; options: readonly T[]; selected: T[]; onToggle: (v: T) => void }) {
  return (
    <fieldset className="pf-group">
      <legend>{label}</legend>
      <div className="pf-chips">
        {options.map((o) => (
          <button key={o} type="button" className="pf-chip" aria-pressed={selected.includes(o)} onClick={() => onToggle(o)}>
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function RadioGroup<T extends string>({
  label, name, options, value, onChange,
}: { label: string; name: string; options: readonly T[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <fieldset className="pf-group">
      <legend>{label}</legend>
      <div className="pf-chips">
        {options.map((o) => (
          <label key={o} className="pf-chip pf-radio">
            <input type="radio" name={name} value={o} checked={value === o} onChange={() => onChange(o)} />
            {o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ColourList({
  label, colours, onChange,
}: { label: string; colours: NamedColour[]; onChange: (c: NamedColour[]) => void }) {
  const [hex, setHex] = useState("#B5485D");
  const [name, setName] = useState("");
  const add = () => {
    if (!HEX.test(hex) || colours.length >= 12) return;
    onChange([...colours, { name: name.trim() || hex.toUpperCase(), hex: hex.toUpperCase() }]);
    setName("");
  };
  return (
    <fieldset className="pf-group">
      <legend>{label}</legend>
      {colours.length > 0 && (
        <ul className="pf-colours">
          {colours.map((c, i) => (
            <li key={`${c.hex}-${i}`} className="pf-colour">
              <span className="pf-dot" style={{ backgroundColor: c.hex }} aria-hidden="true" />
              {c.name}
              <button type="button" aria-label={`Remove ${c.name}`} onClick={() => onChange(colours.filter((_, j) => j !== i))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="pf-add-colour">
        <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} aria-label={`${label}: colour`} />
        <input
          className="pf-input"
          value={name}
          maxLength={60}
          placeholder="Name (optional)"
          onChange={(e) => setName(e.target.value)}
          aria-label={`${label}: name`}
        />
        <button type="button" className="pf-small-btn" onClick={add} disabled={colours.length >= 12}>Add</button>
      </div>
    </fieldset>
  );
}

export default function PreferencesForm() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    preferencesApi
      .get()
      .then(setPrefs)
      .catch(() => setStatus({ text: "Couldn't load your preferences. Try again later.", error: true }));
  }, []);

  const set = <K extends keyof Preferences>(key: K, value: Preferences[K]) =>
    setPrefs((p) => (p ? { ...p, [key]: value } : p));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!prefs) return;
    setSaving(true);
    setStatus(null);
    try {
      setPrefs(await preferencesApi.save(prefs));
      setStatus({ text: "Preferences saved." });
    } catch (err) {
      setStatus({ text: err instanceof Error ? err.message : "Couldn't save.", error: true });
    } finally {
      setSaving(false);
    }
  };

  if (!prefs) {
    return (
      <section className="pf-card" aria-label="Makeup and glasses preferences">
        <p className={status?.error ? "pf-error" : "pf-muted"} role={status?.error ? "alert" : "status"}>
          {status?.text || "Loading preferences…"}
        </p>
      </section>
    );
  }

  return (
    <form className="pf-card" onSubmit={save} aria-labelledby="pf-title">
      <h2 className="pf-title" id="pf-title">Makeup &amp; glasses</h2>
      <p className="pf-muted">Tell us what you like so suggestions fit your style.</p>

      <h3 className="pf-sub">Makeup</h3>
      <RadioGroup label="Everyday look" name="pf-style" options={MAKEUP_STYLES} value={prefs.makeup_style} onChange={(v) => set("makeup_style", v)} />
      <RadioGroup label="Finish" name="pf-finish" options={FINISHES} value={prefs.finish} onChange={(v) => set("finish", v)} />
      <RadioGroup label="Coverage" name="pf-coverage" options={COVERAGES} value={prefs.coverage} onChange={(v) => set("coverage", v)} />
      <ChipGroup
        label="Show me suggestions for"
        options={MAKEUP_CATEGORIES}
        selected={prefs.interested_in}
        onToggle={(v) => set("interested_in", toggle(prefs.interested_in, v))}
      />
      <ColourList label="Favourite lip colours" colours={prefs.favourite_lip_colours} onChange={(c) => set("favourite_lip_colours", c)} />

      <h3 className="pf-sub">Glasses</h3>
      <label className="pf-switch">
        <input type="checkbox" checked={prefs.wears_glasses} onChange={(e) => set("wears_glasses", e.target.checked)} />
        I wear glasses
      </label>
      <RadioGroup label="Face shape" name="pf-face" options={FACE_SHAPES} value={prefs.face_shape} onChange={(v) => set("face_shape", v)} />
      <ChipGroup
        label="Frame styles I like"
        options={FRAME_STYLES}
        selected={prefs.frame_styles}
        onToggle={(v) => set("frame_styles", toggle(prefs.frame_styles, v))}
      />
      <ColourList label="Frame colours I like" colours={prefs.frame_colours} onChange={(c) => set("frame_colours", c)} />

      <div className="pf-footer">
        <button type="submit" className="pf-save" disabled={saving}>{saving ? "Saving…" : "Save preferences"}</button>
        {status && (
          <span className={status.error ? "pf-error" : "pf-muted"} role={status.error ? "alert" : "status"}>
            {status.text}
          </span>
        )}
      </div>
    </form>
  );
}
