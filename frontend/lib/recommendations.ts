// Colour recommendations and the season explanation, from Arwa's analysis API
// (backend/analysis/router.py, logic in cv/recommend.py, cv/context.py, cv/explain.py).
import { api } from "@/lib/api";

export type TimeOfDay = "day" | "evening" | "night";
export type Weather = "summer" | "mild" | "winter";

export interface RecColour {
  name: string;
  hex: string; // shown colour (shifted deeper/lighter for the time and weather)
  reason: string; // "Why this?"
}

export interface WearColour extends RecColour {
  base_hex: string; // the palette colour before the shift
}

export interface AccentColour extends RecColour {
  kind: "jewel" | "fresh";
}

export interface RecContext {
  hour: number;
  month: number;
  time_of_day: TimeOfDay;
  weather: Weather;
  label: string; // e.g. "Winter evening"
  mood: "deeper" | "lighter" | "core";
}

export interface Recommendations {
  season: string;
  undertone: string;
  depth: string;
  summary: string; // how the season was worked out
  context: RecContext;
  context_note: string;
  wear: WearColour[];
  avoid: RecColour[];
  accents: AccentColour[];
}

export interface Analysis {
  season: string;
  undertone: string;
  depth: string;
  summary: string;
  corrected: boolean;
}

// A representative hour for each time of day (backend: day 7-16, evening 17-20, night 21-6)
const HOUR: Record<TimeOfDay, number> = { day: 12, evening: 18, night: 22 };

export const recommendationsApi = {
  // Leave time/weather out to use "now" (the browser's own hour and month)
  get: (choice: { time?: TimeOfDay; weather?: Weather } = {}) => {
    const now = new Date();
    const params = new URLSearchParams({
      hour: String(choice.time ? HOUR[choice.time] : now.getHours()),
      month: String(now.getMonth() + 1),
    });
    if (choice.weather) params.set("weather", choice.weather);
    return api<Recommendations>(`/recommendations?${params}`, { auth: true });
  },
};

export const analysisApi = {
  me: () => api<Analysis>("/analysis/me", { auth: true }),
};
