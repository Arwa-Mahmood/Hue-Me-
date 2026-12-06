// Analysis history (/history on the backend): every colour analysis the user has run.
import { api } from "@/lib/api";
import type { Season } from "@/lib/profile";

export interface HistoryItem {
  history_id: number;
  source: "hex" | "photo" | string;
  skin_hex: string;
  undertone: string;
  season: Season;
  confidence: number | null;
  created_at: string;
}

export interface HistoryDetail extends HistoryItem {
  detected_undertone: string | null;
  depth: string | null;
  lab_l: number | null;
  lab_a: number | null;
  lab_b: number | null;
  ita: number | null;
  details: Record<string, unknown>;
}

export const historyApi = {
  list: () => api<HistoryItem[]>("/history", { auth: true }),
  get: (id: number | string) => api<HistoryDetail>(`/history/${id}`, { auth: true }),
  remove: (id: number) => api<unknown>(`/history/${id}`, { method: "DELETE", auth: true }),
};

export function formatDate(iso: string): string {
  // Backend sends UTC without a zone; mark it as UTC so local time is shown correctly
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export const SOURCE_TEXT: Record<string, string> = {
  hex: "Manual shade",
  photo: "Photo analysis",
};
