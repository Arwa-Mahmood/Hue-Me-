// Colour recommendations and the season explanation, from Arwa's analysis API
// (backend/analysis/router.py, logic in cv/recommend.py, cv/context.py, cv/explain.py).
import { api } from "@/lib/api";

export type TimeOfDay = "day" | "night";
export type Weather = "spring" | "summer" | "autumn" | "winter";

export interface RecColour {
  name: string;
  hex: string; // shown colour (shifted deeper/lighter for the time and weather)
  reason: string; // "Why this?"
}

export interface WearColour extends RecColour {
  base_hex: string; // the palette colour before the shift
  top_pick: boolean; // one of the best few for this time and season
}

export interface AccentColour extends RecColour {
  kind: "jewel" | "seasonal";
}

export interface RecContext {
  hour: number;
  month: number;
  time_of_day: TimeOfDay;
  weather: Weather;
  label: string; // e.g. "Winter night"
  key: string; // e.g. "winter-night"
  source: "clock" | "chosen";
}

export interface Recommendations {
  season: string;
  undertone: string;
  depth: string;
  summary: string; // how the season was worked out
  context: RecContext;
  context_note: string;
  wear_note: string;
  wear: WearColour[];
  avoid: RecColour[];
  avoid_notes: string[];
  accents: AccentColour[];
  accent_note: string | null;
}

export interface Analysis {
  season: string;
  undertone: string;
  depth: string;
  summary: string;
  corrected: boolean;
}

export const recommendationsApi = {
  // Leave time/weather out to use "now" (the browser's own hour and month)
  get: (choice: { time?: TimeOfDay; weather?: Weather } = {}) => {
    const now = new Date();
    const params = new URLSearchParams({
      hour: String(now.getHours()),
      month: String(now.getMonth() + 1),
    });
    if (choice.time) params.set("time", choice.time);
    if (choice.weather) params.set("weather", choice.weather);
    return api<Recommendations>(`/recommendations?${params}`, { auth: true });
  },
};

export const analysisApi = {
  me: () => api<Analysis>("/analysis/me", { auth: true }),
};
