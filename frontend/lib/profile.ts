// The user's colour profile (/profile on the backend) and the words used to explain it.
import { ApiError, api } from "@/lib/api";

export type Undertone = "warm" | "cool" | "neutral" | "olive";
export type Depth = "light" | "tan" | "deep";
export type Season = "Spring" | "Summer" | "Autumn" | "Winter";

export interface SavedColour {
  name: string;
  hex: string;
}

export interface Profile {
  skin_hex: string;
  undertone: Undertone; // what the user chose (or the detected one)
  detected_undertone: Undertone; // what the colour analysis found
  depth: Depth;
  season: Season;
  confidence: number; // 0.5 to 1
  saved_colours: SavedColour[];
}

export const profileApi = {
  // null when the user hasn't saved a profile yet
  get: () =>
    api<Profile>("/profile", { auth: true }).catch((err) => {
      if (err instanceof ApiError && err.status === 404) return null;
      throw err;
    }),
};

export const SEASON_TEXT: Record<Season, string> = {
  Spring: "Warm, light and clear. Fresh peach, coral, golden yellow and warm greens bring you to life.",
  Summer: "Cool and soft. Dusty rose, powder blue, lavender and soft grey look calm and natural on you.",
  Autumn: "Warm, rich and earthy. Rust, olive, mustard, camel and deep teal glow against your skin.",
  Winter: "Cool and bold. Jewel tones, true red, icy pastels, pure white and black look striking on you.",
};

export const DEPTH_TEXT: Record<Depth, string> = {
  light: "light",
  tan: "medium",
  deep: "deep",
};

// The first part of "Why this?": how the season came from the skin shade.
export function explainSeason(p: Profile): string {
  const article = (word: string) => (/^[aeiou]/.test(word) ? "an" : "a");
  const chosen =
    p.undertone === p.detected_undertone
      ? `${article(p.undertone)} ${p.undertone} undertone`
      : `${article(p.undertone)} ${p.undertone} undertone (you chose it; we detected ${p.detected_undertone})`;
  return `Your skin shade reads as ${DEPTH_TEXT[p.depth]} with ${chosen}. That combination matches the ${p.season} palette.`;
}

export function confidenceLabel(confidence: number): string {
  if (confidence >= 0.85) return "High";
  if (confidence >= 0.65) return "Medium";
  return "Low";
}
