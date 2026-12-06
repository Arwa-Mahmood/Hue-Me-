// Links into the Try on page with something already picked, so every page that recommends a
// colour, shade or frame can send it straight to the try-on:
//   <Link href={tryOnHref({ kind: "lipstick", hex: "#9C3D2E", name: "Velvet Lip (Brick)" })}>Try on</Link>
import type { TryOnKind } from "@/lib/activity";
import type { FrameStyle } from "@/lib/preview";

export interface TryOnPick {
  kind: TryOnKind;
  hex: string;
  name: string;
  style?: FrameStyle; // glasses only
}

export function tryOnHref(pick: TryOnPick): string {
  const q = new URLSearchParams({ kind: pick.kind, hex: pick.hex, name: pick.name });
  if (pick.style) q.set("style", pick.style);
  return `/preview?${q}`;
}

export function readTryOnPick(params: URLSearchParams): TryOnPick | null {
  const kind = params.get("kind");
  const hex = params.get("hex");
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return null;
  if (kind !== "lipstick" && kind !== "glasses" && kind !== "clothes") return null;
  const style = frameStyleFor(params.get("style") ?? "");
  return { kind, hex: hex.toUpperCase(), name: params.get("name") || hex, style: style ?? undefined };
}

// Frame names in the glasses recommendations (cv/glasses.py) -> the closest style the try-on
// can draw (backend/preview/glasses.py). null when there is no sensible match.
const FRAME_MAP: Record<string, FrameStyle> = {
  round: "round",
  oval: "oval",
  square: "square",
  rectangle: "rectangle",
  "cat-eye": "cat-eye",
  aviator: "aviator",
  rimless: "rimless",
  wayfarer: "square",
  oversized: "square",
  browline: "rectangle",
};

export function frameStyleFor(name: string): FrameStyle | null {
  return FRAME_MAP[name.trim().toLowerCase()] ?? null;
}
