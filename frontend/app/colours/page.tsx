"use client";

import { useState } from "react";
import AppShell from "@/components/AppShell";
import ProfileGate from "@/components/ProfileGate";
import { useProfile } from "@/components/useProfile";
import { useRecommendations } from "@/components/useRecommendations";
import type { RecColour, TimeOfDay, Weather } from "@/lib/recommendations";
import "./colours.css";

const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: "day", label: "Day" },
  { value: "evening", label: "Evening" },
  { value: "night", label: "Night" },
];
const WEATHER: { value: Weather; label: string }[] = [
  { value: "summer", label: "Summer" },
  { value: "mild", label: "Mild" },
  { value: "winter", label: "Winter" },
];

// My colours: what to wear and avoid for your season, shifted for the time of day and the
// weather, with a "Why this?" reason for every colour.
export default function ColoursPage() {
  const { profile, status } = useProfile();
  return (
    <AppShell current="/colours">
      <ProfileGate status={status} profile={profile}>
        {() => <Colours />}
      </ProfileGate>
    </AppShell>
  );
}

function Colours() {
  // undefined = "right now" (the backend works it out from the browser's hour and month)
  const [time, setTime] = useState<TimeOfDay>();
  const [weather, setWeather] = useState<Weather>();
  const [picked, setPicked] = useState<string | null>(null);
  const { data, error, loading } = useRecommendations(time, weather);

  if (!data) {
    return error ? (
      <p className="app-card app-pad app-error" role="alert">Couldn&apos;t load your colours: {error}</p>
    ) : (
      <p className="app-card app-pad app-muted" role="status">Loading your colours…</p>
    );
  }

  const choices = [...data.wear, ...data.accents];
  const selected = choices.find((c) => c.name === picked) ?? data.wear[0];

  return (
    <>
      <section className="app-card app-pad">
        <h1 className="app-h1">Your {data.season} colours</h1>
        <p className="app-muted">{data.context_note} Tap a colour to see why it suits you.</p>
        <div className="col-filters">
          <Toggle label="Time of day" options={TIMES} value={time ?? data.context.time_of_day} onChange={setTime} />
          <Toggle label="Weather" options={WEATHER} value={weather ?? data.context.weather} onChange={setWeather} />
          {(time || weather) && (
            <button
              type="button"
              className="col-now"
              onClick={() => {
                setTime(undefined);
                setWeather(undefined);
              }}
            >
              Back to right now
            </button>
          )}
        </div>
      </section>

      <div className={`app-grid${loading ? " col-loading" : ""}`} aria-busy={loading}>
        <section className="app-card app-pad" aria-labelledby="col-wear">
          <p className="app-label" id="col-wear">Wear these · {data.context.label}</p>
          <Swatches colours={data.wear} selected={selected} onPick={setPicked} label="Colours to wear" />
          {data.accents.length > 0 && (
            <>
              <p className="app-label col-accents">
                {data.accents[0].kind === "jewel" ? "Jewel accents" : "Fresh accents"}
              </p>
              <Swatches colours={data.accents} selected={selected} onPick={setPicked} label="Accent colours" />
            </>
          )}
        </section>

        <WhyThis colour={selected} />

        <section className="app-card app-pad app-wide" aria-labelledby="col-avoid">
          <p className="app-label" id="col-avoid">Avoid these</p>
          <ul className="col-avoid">
            {data.avoid.map((c) => (
              <li key={c.name}>
                <span className="app-dot col-avoid-dot" style={{ backgroundColor: c.hex }} aria-hidden="true" />
                <span>
                  <strong>{c.name}</strong>
                  <span className="app-muted app-small col-block">{c.reason}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}

function Swatches({
  colours,
  selected,
  onPick,
  label,
}: {
  colours: RecColour[];
  selected: RecColour;
  onPick: (name: string) => void;
  label: string;
}) {
  return (
    <div className="col-swatches" role="radiogroup" aria-label={label}>
      {colours.map((c) => (
        <button
          key={c.name}
          type="button"
          role="radio"
          aria-checked={c.name === selected.name}
          className="col-swatch"
          onClick={() => onPick(c.name)}
        >
          <span className="col-swatch-colour" style={{ backgroundColor: c.hex }} />
          {c.name}
        </button>
      ))}
    </div>
  );
}

function WhyThis({ colour }: { colour: RecColour }) {
  return (
    <section className="app-card app-pad" aria-live="polite" aria-labelledby="col-why">
      <p className="app-label" id="col-why">Why this?</p>
      <div className="col-why-head">
        <span className="col-why-colour" style={{ backgroundColor: colour.hex }} aria-hidden="true" />
        <div>
          <h2 className="app-h2">{colour.name}</h2>
          <p className="app-muted app-small">{colour.hex}</p>
        </div>
      </div>
      <p className="app-text">{colour.reason}</p>
    </section>
  );
}

function Toggle<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="col-toggle">
      <span className="app-small app-muted">{label}</span>
      <div className="app-segment" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
