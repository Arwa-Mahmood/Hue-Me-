// Outfit Builder helpers: work out what each wardrobe piece IS from its name (so we can draw it),
// and put whole outfits together from the user's pieces, ranked by how well they suit them.
import type { OutfitPiece } from "@/lib/activity";
import { type Match, type Palette, matchColour } from "@/lib/colourMatch";

export type GarmentKind =
  | "tshirt" | "shirt" | "sweater" | "hoodie"
  | "jacket" | "coat"
  | "jeans" | "trousers" | "shorts" | "skirt" | "dress"
  | "sneakers" | "heels" | "boots" | "flats"
  | "bag" | "earrings" | "necklace" | "watch" | "bracelet"
  | "sunglasses" | "hat" | "scarf" | "belt";

// Where a piece sits on the flat-lay board
export type Zone = "inner" | "outer" | "lower" | "feet" | "bag" | "jewel" | "extra";

export interface Garment {
  kind: GarmentKind;
  zone: Zone;
  denim: boolean;
  stripes: boolean;
}

// Checked in order, so the more specific words come first ("t-shirt" before "shirt",
// "denim jacket" before "jeans", "maxi skirt" before "maxi dress").
const RULES: [RegExp, GarmentKind][] = [
  [/sneaker|trainer|runner|new ?balance|nike|adidas|converse|vans|jordans?\b/, "sneakers"],
  [/heel|pump|stiletto|wedge/, "heels"],
  [/boot/, "boots"],
  [/sandal|slide|flip.?flop|chappal|khussa|loafer|flats?\b|mule|ballet|shoe/, "flats"],
  [/earring|hoop|stud|jhumka/, "earrings"],
  [/necklace|chain|pendant|locket/, "necklace"],
  [/watch/, "watch"],
  [/bracelet|bangle|\brings?\b|kara/, "bracelet"],
  [/sunglass|shades|glasses|specs/, "sunglasses"],
  [/\bhat\b|\bcap\b|beanie|beret|bucket/, "hat"],
  [/scarf|dupatta|shawl|stole|hijab/, "scarf"],
  [/belt/, "belt"],
  [/bag|tote|purse|clutch|backpack|satchel/, "bag"],
  [/hoodie|sweatshirt|hoody/, "hoodie"],
  [/sweater|jumper|knit|cardigan|pullover|turtleneck/, "sweater"],
  [/jacket|blazer|bomber|shacket|puffer|gilet|vest/, "jacket"],
  [/coat|trench|parka|overcoat/, "coat"],
  [/skirt/, "skirt"],
  [/dress|gown|frock|abaya|maxi|jumpsuit/, "dress"],
  [/shorts?\b/, "shorts"],
  [/jean|denim/, "jeans"],
  [/trouser|pant|chino|slack|legging|palazzo|culotte|cargo|jogger|shalwar|bottoms?\b/, "trousers"],
  [/t-?shirt|\btee\b|tank|cami|crop|polo/, "tshirt"],
  [/shirt|blouse|button|kurta|kurti|tunic|top\b/, "shirt"],
];

const FALLBACK: Record<string, GarmentKind> = {
  top: "tshirt",
  bottom: "trousers",
  dress: "dress",
  outerwear: "jacket",
  accessory: "bag",
};

const ZONE: Record<GarmentKind, Zone> = {
  tshirt: "inner", shirt: "inner", sweater: "inner", hoodie: "inner",
  jacket: "outer", coat: "outer",
  jeans: "lower", trousers: "lower", shorts: "lower", skirt: "lower", dress: "lower",
  sneakers: "feet", heels: "feet", boots: "feet", flats: "feet",
  bag: "bag",
  earrings: "jewel", necklace: "jewel", watch: "jewel", bracelet: "jewel",
  sunglasses: "extra", hat: "extra", scarf: "extra", belt: "extra",
};

export function garmentOf(name: string, category: string): Garment {
  const n = name.toLowerCase();
  const kind = RULES.find(([re]) => re.test(n))?.[1] ?? FALLBACK[category.toLowerCase()] ?? "tshirt";
  return { kind, zone: ZONE[kind], denim: /denim|jean/.test(n), stripes: /stripe/.test(n) };
}

export const pieceGarment = (p: OutfitPiece) => garmentOf(`${p.name} ${p.colour_name ?? ""}`, p.slot);

// ---------- colour helpers ----------

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0) as [number, number, number];
}
const toHex = (rgb: number[]) =>
  "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

/** Mix a colour towards black (amount > 0) or white (amount < 0). */
export function shade(hex: string, amount: number): string {
  const rgb = hexToRgb(hex);
  const target = amount > 0 ? 0 : 255;
  const a = Math.abs(amount);
  return toHex(rgb.map((v) => v + (target - v) * a));
}

export function lightness(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
}

function hsl(hex: string): { h: number; s: number; l: number } {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

// ---------- matching ----------

/** Classic blue (or black / grey / white) denim goes with everything, so it counts as a basic.
 *  Coloured denim (pink jeans, green denim...) is judged by its colour like anything else. */
function isClassicDenim(p: OutfitPiece): boolean {
  if (!pieceGarment(p).denim) return false;
  const { h, s } = hsl(p.hex);
  return s < 0.25 || (h >= 190 && h <= 250);
}

export function pieceMatch(p: OutfitPiece, palette: Palette): Match {
  if (isClassicDenim(p)) return { kind: "neutral" };
  return matchColour(p.hex, palette);
}

const MATCH_SCORE: Record<Match["kind"], number> = { suits: 3, neutral: 2, "off-palette": 0.5, avoid: -3 };

// Basics (black, white, grey, beige, denim) never clash; jewellery is treated like a metal.
function isBasic(p: OutfitPiece): boolean {
  if (isClassicDenim(p) || pieceGarment(p).zone === "jewel") return true;
  const { s, l } = hsl(p.hex);
  return s < 0.22 || l > 0.9 || l < 0.13;
}

// How well a set of colours sit together: one or two statement colours that are either close
// on the colour wheel or opposite each other look intentional; in-between pairs tend to clash.
function harmony(pieces: OutfitPiece[]): number {
  const loud = pieces.filter((p) => !isBasic(p)).map((p) => hsl(p.hex).h);
  let score = loud.length <= 1 ? 1 : 0;
  for (let i = 0; i < loud.length; i++) {
    for (let j = i + 1; j < loud.length; j++) {
      const d = Math.min(Math.abs(loud[i] - loud[j]), 360 - Math.abs(loud[i] - loud[j]));
      score += d < 30 ? 0.6 : d > 150 ? 0.3 : -1.5;
    }
  }
  return score - Math.max(0, loud.length - 2);
}

export function outfitScore(pieces: OutfitPiece[], palette: Palette): number {
  return pieces.reduce((sum, p) => sum + MATCH_SCORE[pieceMatch(p, palette).kind], 0) + harmony(pieces) * 2;
}

// ---------- building outfits ----------

export const MAX_PIECES = 8;

/**
 * Every sensible outfit that can be made from these pieces, best first.
 * Base = top + bottoms, or a dress. Then the best-fitting jacket, shoes, bag and jewellery are
 * added; later variants rotate the add-ons so shuffling shows different combinations.
 */
export function buildOutfits(all: OutfitPiece[], palette: Palette, limit = 30): OutfitPiece[][] {
  const by = (zone: Zone) => all.filter((p) => pieceGarment(p).zone === zone);
  const inner = by("inner"), outer = by("outer"), lower = by("lower");
  const bottoms = lower.filter((p) => pieceGarment(p).kind !== "dress");
  const dresses = lower.filter((p) => pieceGarment(p).kind === "dress");

  const bases: OutfitPiece[][] = [];
  const tops = inner.length ? inner : outer; // no tops? a jacket can be the top layer
  for (const t of tops) for (const b of bottoms) bases.push([t, b]);
  for (const d of dresses) bases.push([d]);
  if (!bases.length) all.filter((p) => ["inner", "outer", "lower"].includes(pieceGarment(p).zone)).forEach((p) => bases.push([p]));
  if (!bases.length) return [];

  // Rank each add-on group by how well it suits the user and goes with the base
  const rank = (options: OutfitPiece[], base: OutfitPiece[]) =>
    [...options].sort((a, b) => outfitScore([...base, b], palette) - outfitScore([...base, a], palette));
  const pick = <T,>(list: T[], i: number) => (list.length ? list[i % list.length] : undefined);

  const results: { pieces: OutfitPiece[]; score: number }[] = [];
  const seen = new Set<string>();
  for (const base of bases) {
    const usesOuterAsTop = base.some((p) => pieceGarment(p).zone === "outer");
    const jackets = usesOuterAsTop ? [] : rank(outer, base);
    const variants = Math.max(1, Math.min(4, jackets.length + 1, all.length));
    for (let v = 0; v < variants; v++) {
      const look = [...base];
      // variant 0 = best jacket, then the others, last one without a jacket
      const jacket = v < jackets.length ? jackets[v] : undefined;
      if (jacket) look.push(jacket);
      const shoes = pick(rank(by("feet"), look), v);
      if (shoes) look.push(shoes);
      const bag = pick(rank(by("bag"), look), v);
      if (bag) look.push(bag);
      // up to two pieces of jewellery of different kinds, plus one extra (sunglasses, belt...)
      const jewels = rank(by("jewel"), look);
      const kinds = new Set<GarmentKind>();
      for (let k = 0; k < jewels.length && kinds.size < 2; k++) {
        const j = jewels[(k + v) % jewels.length];
        const kind = pieceGarment(j).kind;
        if (!kinds.has(kind)) { kinds.add(kind); look.push(j); }
      }
      const extra = pick(rank(by("extra"), look), v);
      if (extra) look.push(extra);

      const pieces = look.slice(0, MAX_PIECES);
      const id = pieces.map((p) => p.key).sort().join("|");
      if (seen.has(id)) continue;
      seen.add(id);
      results.push({ pieces, score: outfitScore(pieces, palette) });
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.pieces);
}