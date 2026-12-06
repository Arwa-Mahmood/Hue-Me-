// Makeup and glasses preferences (/preferences on the backend), shown on the profile page.
import { api } from "@/lib/api";

export interface NamedColour {
  name: string;
  hex: string;
}

export type MakeupCategory = "Foundation" | "Concealer" | "Lipstick" | "Blush";
export type FrameStyle = "round" | "square" | "rectangle" | "cat-eye" | "aviator" | "oval" | "rimless";
export type FaceShape = "oval" | "round" | "square" | "heart" | "diamond" | "oblong";

export interface Preferences {
  makeup_style: "natural" | "everyday" | "glam" | "bold";
  finish: "matte" | "satin" | "dewy";
  coverage: "light" | "medium" | "full";
  interested_in: MakeupCategory[];
  favourite_lip_colours: NamedColour[];
  wears_glasses: boolean;
  face_shape: FaceShape | null;
  frame_styles: FrameStyle[];
  frame_colours: NamedColour[];
}

export const MAKEUP_STYLES: Preferences["makeup_style"][] = ["natural", "everyday", "glam", "bold"];
export const FINISHES: Preferences["finish"][] = ["matte", "satin", "dewy"];
export const COVERAGES: Preferences["coverage"][] = ["light", "medium", "full"];
export const MAKEUP_CATEGORIES: MakeupCategory[] = ["Foundation", "Concealer", "Lipstick", "Blush"];
export const FRAME_STYLES: FrameStyle[] = ["round", "square", "rectangle", "cat-eye", "aviator", "oval", "rimless"];
export const FACE_SHAPES: FaceShape[] = ["oval", "round", "square", "heart", "diamond", "oblong"];

export const preferencesApi = {
  get: () => api<Preferences>("/preferences", { auth: true }),
  save: (p: Preferences) => api<Preferences>("/preferences", { method: "PUT", body: p, auth: true }),
};
