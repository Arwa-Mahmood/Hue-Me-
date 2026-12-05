"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { getToken } from "@/lib/api";
import {
  AccessibilitySettings,
  DEFAULT_SETTINGS,
  accessibilityApi,
  applySettings,
  readCached,
  writeCached,
} from "@/lib/accessibility";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface AccessibilityContextValue {
  settings: AccessibilitySettings;
  update: (change: Partial<AccessibilitySettings>) => void;
  reset: () => void;
  status: SaveStatus;
}

const AccessibilityContext = createContext<AccessibilityContextValue | null>(null);

// Wait this long after the last change before saving, so clicking "A+" three times is one save
const SAVE_DELAY_MS = 500;

// Keeps the settings for the whole app: applies them to every page and saves changes for
// logged-in users. Wrapped around the app in app/layout.tsx.
export default function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  // This device's copy (already applied before paint by the script in app/layout.tsx).
  // Nothing on the server-rendered page shows these values, so reading them here is safe.
  const [settings, setSettings] = useState<AccessibilitySettings>(() =>
    typeof window === "undefined" ? DEFAULT_SETTINGS : readCached()
  );
  const [status, setStatus] = useState<SaveStatus>("idle");
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Then the copy saved to the account, which wins (e.g. settings changed on another device)
  useEffect(() => {
    if (!getToken()) return;
    accessibilityApi
      .get()
      .then((saved) => {
        setSettings(saved);
        applySettings(saved);
        writeCached(saved);
      })
      .catch(() => {
        // Offline or logged out: keep this device's copy
      });
  }, []);

  const save = useCallback((next: AccessibilitySettings) => {
    applySettings(next);
    writeCached(next);
    clearTimeout(saveTimer.current);
    if (!getToken()) return;
    setStatus("saving");
    saveTimer.current = setTimeout(() => {
      accessibilityApi
        .save(next)
        .then(() => setStatus("saved"))
        .catch(() => setStatus("error"));
    }, SAVE_DELAY_MS);
  }, []);

  const update = useCallback(
    (change: Partial<AccessibilitySettings>) => {
      const next = { ...settings, ...change };
      setSettings(next);
      save(next);
    },
    [settings, save]
  );

  const reset = useCallback(() => update(DEFAULT_SETTINGS), [update]);

  return (
    <AccessibilityContext.Provider value={{ settings, update, reset, status }}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const value = useContext(AccessibilityContext);
  if (!value) throw new Error("useAccessibility must be used inside <AccessibilityProvider>");
  return value;
}
