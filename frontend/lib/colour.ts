// Arwa's Sprint 2 colour API: photo / hex analysis, tone correction, time-and-season
// recommendations, glasses and ΔE product matching (backend/analysis/router.py).
import { API_URL, ApiError, api, getToken } from "@/lib/api";
import type { Depth, Season, Undertone } from "@/lib/profile";

export type { Depth, Season, Undertone };
export type FaceShape = "oval" | "round" | "square" | "heart" | "oblong" | "diamond";
export type TimeOfDay = "day" | "night";
export type Weather = "spring" | "summer" | "autumn" | "winter";
export type Category = "foundation" | "concealer" | "lipstick" | "blush";

export const FACE_SHAPES: FaceShape[] = ["oval", "round", "square", "heart", "oblong", "diamond"];
export const UNDERTONES: Undertone[] = ["warm", "cool", "neutral", "olive"];
export const DEPTHS: Depth[] = ["light", "tan", "deep"];
export const TIMES: TimeOfDay[] = ["day", "night"];
export const WEATHERS: Weather[] = ["spring", "summer", "autumn", "winter"];

export interface Analysis {
  lab: [number, number, number];
  ita: number;
  hue_angle: number;
  depth: Depth;
  undertone: Undertone;
  season: Season;
  confidence: number;
  skin_hex: string;
  corrected: boolean;
  detected_undertone: Undertone;
  detected_depth: Depth;
  detected_season: Season;
  summary: string; // "Why this season?" text
  face_shape?: FaceShape | null; // from a selfie, or picked by hand
  regions_used?: string[]; // photo only
  pixels_used?: number; // photo only
}

export interface Swatch {
  name: string;
  hex: string;
  reason: string; // "Why this?"
}

export interface WearColour extends Swatch {
  base_hex: string; // palette colour before the time/season adjustment
  top_pick: boolean; // first 4 for this time and season
}

export interface Accent extends Swatch {
  kind: "jewel" | "seasonal";
}

export interface RecContext {
  time_of_day: TimeOfDay;
  weather: Weather;
  hour: number | null;
  month: number | null;
  source: "clock" | "chosen";
  key: string; // e.g. "winter-night"
  label: string; // e.g. "Winter night"
}

// One way of showing the palette: general, right now, or a chosen time + season
export interface WearView {
  context: RecContext | null; // null = general palette
  context_note: string;
  wear: WearColour[];
  accents: Accent[];
  accent_note: string | null;
}

interface RecShared {
  season: Season;
  undertone: Undertone;
  depth: Depth;
  summary: string;
  wear_note: string; // one note for the whole wear list
  avoid: Swatch[];
  avoid_notes: string[]; // one sentence per reason, colours grouped
}

export type Recommendations = RecShared & WearView;

export interface AllRecommendations extends RecShared {
  palette: WearView;
  now: WearView;
  options: Record<string, WearView>; // key: "winter-night", "spring-day", ...
}

export interface Frame {
  shape: string;
  reason: string;
}

export type Glasses =
  | { needs_face_shape: true; face_shape: null; options: FaceShape[]; message: string; colours: Swatch[] }
  | {
      needs_face_shape: false;
      face_shape: FaceShape;
      summary: string;
      frames: Frame[];
      avoid: Frame[];
      colours: Swatch[];
    };

export interface ShadeMatch {
  shade_id: number;
  shade_name: string;
  shade_hex: string;
  undertone: string | null;
  product_id: number;
  brand: string;
  product_name: string;
  category: string;
  buy_link: string | null;
  delta_e: number;
  match_score: number; // 0-100
  close_match: boolean;
  rank: number;
  reason: string;
  nearest_palette_colour?: string; // lipstick / blush
}

export interface MatchResult {
  category: Category;
  method: "skin" | "palette";
  close_matches_found: boolean;
  threshold: number;
  results: ShadeMatch[];
  season: Season;
  skin_hex: string;
  message?: string; // no products of this kind yet
}

// File uploads can't go through api() (it sends JSON), so this one uses fetch directly
async function uploadPhoto(file: File, save = true): Promise<Analysis> {
  const form = new FormData();
  form.append("file", file);
  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/analysis/photo?save=${save}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
  } catch {
    throw new ApiError("Can't reach the server. Is the backend running?", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = (data as { detail?: unknown }).detail;
    throw new ApiError(typeof d === "string" ? d : `Photo analysis failed (${res.status})`, res.status);
  }
  return data as Analysis;
}

export const colourApi = {
  uploadPhoto,

  analyseHex: (hex: string, save = true) =>
    api<Analysis>("/analysis/hex", { body: { hex, save }, auth: true }),

  // null when the user has no analysis / profile yet
  me: () =>
    api<Analysis>("/analysis/me", { auth: true }).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }),

  correct: (change: { undertone?: Undertone; depth?: Depth; reset?: boolean }) =>
    api<Analysis & { recommendations: Recommendations }>("/analysis/correct", {
      body: change,
      auth: true,
    }),

  // General palette + right now (from this device's clock) + all 8 time/season views, in one call
  allRecommendations: () => {
    const now = new Date();
    const q = new URLSearchParams({ hour: String(now.getHours()), month: String(now.getMonth() + 1) });
    return api<AllRecommendations>(`/recommendations/all?${q}`, { auth: true });
  },

  glasses: (preview?: FaceShape) =>
    api<Glasses>(`/glasses${preview ? `?face_shape=${preview}` : ""}`, { auth: true }),

  pickFaceShape: (face_shape: FaceShape) =>
    api<Extract<Glasses, { needs_face_shape: false }>>("/analysis/face-shape", {
      body: { face_shape },
      auth: true,
    }),

  match: (category: Category, limit = 10) =>
    api<MatchResult>(`/match/${category}?limit=${limit}`, { auth: true }),

  // All four categories in one call, so every makeup tab is ready at once
  matchAll: (limit = 10) => api<Record<Category, MatchResult>>(`/match?limit=${limit}`, { auth: true }),
};
