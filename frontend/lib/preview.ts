// Static try-on previews (/preview/* on the backend): send a photo + options, get back an
// image URL to show in <img>. Call URL.revokeObjectURL(url) when the image is replaced.
import { API_URL, ApiError, getToken } from "@/lib/api";

export type FrameStyle = "round" | "square" | "rectangle" | "cat-eye" | "aviator" | "oval" | "rimless";
export type Neckline = "round" | "v";

export const FRAME_STYLES: FrameStyle[] = ["round", "oval", "square", "rectangle", "cat-eye", "aviator", "rimless"];
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

async function requestPreview(path: string, photo: File, fields: Record<string, string>): Promise<string> {
  const form = new FormData();
  form.append("photo", photo);
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));

  const token = getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form, // no Content-Type header: the browser sets the multipart boundary
    });
  } catch {
    throw new ApiError("Can't reach the server. Is the backend running?", 0);
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const d = (data as { detail?: unknown }).detail;
    throw new ApiError(typeof d === "string" ? d : `Preview failed (${res.status})`, res.status);
  }
  return URL.createObjectURL(await res.blob());
}

export const previewApi = {
  lipstick: (photo: File, hex: string, intensity = 0.7) =>
    requestPreview("/preview/lipstick", photo, { hex, intensity: String(intensity) }),
  glasses: (photo: File, style: FrameStyle, hex: string) =>
    requestPreview("/preview/glasses", photo, { style, hex }),
  drape: (photo: File, hex: string, neckline: Neckline = "round") =>
    requestPreview("/preview/drape", photo, { hex, neckline }),
};

// Kept for anything already using the old name
export const lipstickPreview = previewApi.lipstick;
