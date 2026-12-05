// Accessibility settings (US19): text size, day/night theme, colour-blind mode, high contrast.
// Saved to the backend (/accessibility) per user, cached on this device so pages open with the
// right look straight away, and applied to every page through attributes on <html>
// (colours: app/theme.css, text size + colour-blind filters: app/accessibility.css).

import { api } from "@/lib/api";

export type Theme = "day" | "night";
export type ColourVision = "none" | "protanopia" | "deuteranopia" | "tritanopia";

export interface AccessibilitySettings {
  font_scale: number; // % of normal text size
  theme: Theme;
  colour_vision: ColourVision;
  high_contrast: boolean;
}

export const DEFAULT_SETTINGS: AccessibilitySettings = {
  font_scale: 100,
  theme: "day",
  colour_vision: "none",
  high_contrast: false,
};

// Same limits as the backend (backend/accessibility/router.py)
export const FONT_SCALE = { min: 80, max: 150, step: 10 } as const;

export const COLOUR_VISION_OPTIONS: { value: ColourVision; label: string; hint: string }[] = [
  { value: "none", label: "Off", hint: "Normal colours" },
  { value: "protanopia", label: "Protanopia", hint: "Red-weak" },
  { value: "deuteranopia", label: "Deuteranopia", hint: "Green-weak" },
  { value: "tritanopia", label: "Tritanopia", hint: "Blue-weak" },
];

const STORAGE_KEY = "accessibility";

// ---------- apply to the page ----------

export function applySettings(s: AccessibilitySettings) {
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  root.dataset.contrast = s.high_contrast ? "high" : "normal";
  root.dataset.vision = s.colour_vision;
  root.style.setProperty("--hm-font-scale", String(s.font_scale / 100));
}

// Runs in <head> before the page paints (see app/layout.tsx), so there is no flash of the
// default look. Kept as plain JS with the same keys as applySettings() above.
export const APPLY_BEFORE_PAINT = `try {
  var s = JSON.parse(localStorage.getItem("${STORAGE_KEY}") || "null");
  if (s) {
    var r = document.documentElement;
    r.dataset.theme = s.theme;
    r.dataset.contrast = s.high_contrast ? "high" : "normal";
    r.dataset.vision = s.colour_vision;
    r.style.setProperty("--hm-font-scale", String(s.font_scale / 100));
  }
} catch (e) {}`;

// ---------- this device's copy ----------

export function readCached(): AccessibilitySettings {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return saved ? { ...DEFAULT_SETTINGS, ...saved } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeCached(s: AccessibilitySettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {
    // Private mode or storage blocked: settings still apply for this visit
  }
}

// ---------- backend ----------

export const accessibilityApi = {
  get: () => api<AccessibilitySettings>("/accessibility", { auth: true }),
  save: (s: AccessibilitySettings) =>
    api<AccessibilitySettings>("/accessibility", { method: "PUT", body: s, auth: true }),
};
