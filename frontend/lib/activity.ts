// Saved outfits and try-on history (backend/activity/router.py), kept per account.
import { api } from "@/lib/api";

export type OutfitSlot = "top" | "bottom" | "dress" | "outerwear" | "accessory";

export interface OutfitPiece {
  key: string;
  name: string;
  colour_name: string | null;
  hex: string;
  slot: OutfitSlot;
}

export interface SavedOutfit {
  outfit_id: number;
  pieces: OutfitPiece[];
  created_at: string;
}

export type TryOnKind = "lipstick" | "glasses" | "clothes";

export interface TryOnRecord {
  tryon_id: number;
  kind: TryOnKind;
  label: string;
  hex: string;
  style: string | null;
  created_at: string;
}

export const outfitsApi = {
  list: () => api<SavedOutfit[]>("/outfits", { auth: true }),
  save: (pieces: OutfitPiece[]) => api<SavedOutfit>("/outfits", { body: { pieces }, auth: true }),
  remove: (id: number) => api<unknown>(`/outfits/${id}`, { method: "DELETE", auth: true }),
};

export const tryonsApi = {
  list: () => api<TryOnRecord[]>("/tryons", { auth: true }),
  remove: (id: number) => api<unknown>(`/tryons/${id}`, { method: "DELETE", auth: true }),
};

export const pieceName = (p: OutfitPiece) => (p.colour_name ? `${p.name} (${p.colour_name})` : p.name);

// The colour the try-on recolours for an outfit: the top, or the dress, or the jacket
export const outfitMainPiece = (pieces: OutfitPiece[]) =>
  pieces.find((p) => p.slot === "top") ?? pieces.find((p) => p.slot === "dress") ??
  pieces.find((p) => p.slot === "outerwear") ?? null;
