// Decides whether any colour (e.g. a piece of clothing) suits the user's palette from
// /recommendations, by finding the closest wear or avoid colour.
// Same maths as cv/color.py: hex -> CIELAB, then Delta E (CIE76).
import type { RecColour } from "@/lib/recommendations";

export interface Palette {
  wear: RecColour[];
  avoid: RecColour[];
}

type Lab = [number, number, number];

function hexToLab(hex: string): Lab {
  const n = parseInt(hex.replace("#", ""), 16);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [lin((n >> 16) & 255), lin((n >> 8) & 255), lin(n & 255)];
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

const deltaE = (a: Lab, b: Lab) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// How close counts as "the same colour family"
const SUITS_WITHIN = 18;
const AVOID_WITHIN = 10; // tighter, so cream doesn't count as "pure white"
// Below this colourfulness a colour reads as a neutral (white, grey, black, denim...)
const NEUTRAL_CHROMA = 14;

export type Match =
  | { kind: "suits"; near: RecColour }
  | { kind: "avoid"; near: RecColour }
  | { kind: "neutral" }
  | { kind: "off-palette" };

function closest<T extends { hex: string }>(lab: Lab, colours: T[]) {
  let best: { colour: T; distance: number } | null = null;
  for (const colour of colours) {
    const distance = deltaE(lab, hexToLab(colour.hex));
    if (!best || distance < best.distance) best = { colour, distance };
  }
  return best;
}

export function matchColour(hex: string, palette: Palette): Match {
  const lab = hexToLab(hex);
  const wear = closest(lab, palette.wear);
  const avoid = closest(lab, palette.avoid);
  if (wear && wear.distance <= SUITS_WITHIN && (!avoid || wear.distance <= avoid.distance)) {
    return { kind: "suits", near: wear.colour };
  }
  if (avoid && avoid.distance <= AVOID_WITHIN) return { kind: "avoid", near: avoid.colour };
  if (Math.hypot(lab[1], lab[2]) < NEUTRAL_CHROMA) return { kind: "neutral" };
  return { kind: "off-palette" };
}

// One plain sentence for "Why this?"
export function explainMatch(itemName: string, match: Match, season: string): string {
  switch (match.kind) {
    case "suits":
      return `${itemName}: close to ${match.near.name}. ${match.near.reason}`;
    case "avoid":
      return `${itemName}: close to ${match.near.name}, a colour to avoid. ${match.near.reason}`;
    case "neutral":
      return `${itemName}: a neutral basic, so it goes with your palette without competing with it.`;
    case "off-palette":
      return `${itemName}: not in your ${season} palette. It won't clash badly, but a palette colour would flatter you more.`;
  }
}

export const MATCH_LABEL: Record<Match["kind"], string> = {
  suits: "Suits you",
  avoid: "Avoid",
  neutral: "Basic",
  "off-palette": "Not in palette",
};
