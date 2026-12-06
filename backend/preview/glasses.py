"""Static try-on (US17), glasses part: frames fitted to the face with MediaPipe landmarks.

Most styles use a photo of real frames (assets/glasses/<style>.png, lenses cut out, plus the
lens centres in glasses.json). The picture is turned to the eye line, scaled to the face width,
centred on the nose bridge just below the eyes and recoloured to the chosen colour. A style
without a picture falls back to the drawn frames below.

Fitting (all from the 478 face landmarks, see face.py):
- The bridge sits on the nose bridge point between the eyes.
- Each lens runs from the bridge out to (almost) the edge of the face on that side, so the
  frames are as wide as the face. When the head is turned, the far side is narrower, which
  gives natural perspective for free.
- The lenses are centred a little below the eyes and turned to the angle of the eye line.

Look: a soft shadow on the skin, a faint lens tint with a reflection, a rim with a light
top edge and a darker inner edge (acetate) or thin wire with nose pads (metal), plus the
bridge and the start of the temple arms.
"""
import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Literal

import cv2
import numpy as np

from preview import face as F
from preview.overlay import decode_image, encode_png, hex_to_bgr

FrameStyle = Literal["round", "square", "rectangle", "cat-eye", "aviator", "oval", "rimless",
                     "wayfarer", "browline", "oversized"]
FRAME_STYLES: tuple[str, ...] = FrameStyle.__args__  # type: ignore[attr-defined]
METAL = {"aviator", "rimless"}  # thin wire frames with nose pads


# ---------- lens outlines (around 0,0; +x away from the nose when outward=+1; +y down) ----------
def _ellipse(a, b, n=90):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack([a * np.cos(t), b * np.sin(t)], axis=1)


def _rounded_rect(a, b, r, n=14):
    r = min(r, a, b)
    pts = []
    for cx, cy, start in ((a - r, -b + r, -90), (a - r, b - r, 0), (-a + r, b - r, 90), (-a + r, -b + r, 180)):
        for t in np.linspace(math.radians(start), math.radians(start + 90), n):
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return np.array(pts)


def lens_shape(style: str, a: float, outward: int) -> np.ndarray:
    """Outline of one lens; `a` is half the lens width."""
    if style == "round":
        return _ellipse(a * 0.94, a * 0.90)
    if style == "oval":
        return _ellipse(a, a * 0.68)
    if style in ("rectangle", "rimless"):
        return _rounded_rect(a, a * 0.56, a * 0.20)
    if style == "square":
        return _rounded_rect(a * 0.95, a * 0.80, a * 0.16)
    if style == "cat-eye":
        pts = _ellipse(a, a * 0.64)
        out = np.clip(pts[:, 0] * outward / a, 0, None)        # 0 at the nose side, 1 at the outer edge
        pts[:, 1] -= np.where(pts[:, 1] < 0, 0.55, 0.15) * a * out ** 2.0   # sweep the outer corner up
        pts[:, 0] += 0.08 * a * out * outward
        return pts
    if style == "aviator":
        pts = _ellipse(a, a * 0.80)
        inner = np.clip(-pts[:, 0] * outward / a, 0, None)     # 1 at the nose side
        lower = pts[:, 1] > 0
        pts[:, 1] = np.where(lower, pts[:, 1] * 1.25 + 0.18 * a * inner * (pts[:, 1] / (a * 0.8)),
                             pts[:, 1] * 0.70)
        pts[:, 0] -= np.where(lower, 0.10 * a * inner * outward, 0)   # teardrop toward the nose
        pts[:, 1] -= 0.10 * a
        return pts
    raise ValueError(f"Unknown frame style: {style}")


# ---------- geometry from landmarks ----------
def fit_frames(pts: np.ndarray, style: str):
    """Where the frames go: lens outlines in image pixels, plus the points needed to draw them."""
    eye_l = pts[F.LEFT_EYE_RING].mean(axis=0)
    eye_r = pts[F.RIGHT_EYE_RING].mean(axis=0)
    u = eye_r - eye_l
    u /= np.linalg.norm(u)                     # along the eye line (left -> right)
    n = np.array([-u[1], u[0]])                # "down the face"
    angle = math.atan2(u[1], u[0])

    bridge = pts[F.NOSE_BRIDGE]
    side_l = abs(np.dot(bridge - pts[F.FACE_LEFT], u))     # nose -> face edge, each side
    side_r = abs(np.dot(pts[F.FACE_RIGHT] - bridge, u))
    inner_gap = abs(np.dot(pts[F.RIGHT_EYE_INNER] - pts[F.LEFT_EYE_INNER], u))
    half_bridge = 0.30 * inner_gap

    lenses, centres, half_widths = [], [], []
    for side, eye, outward in ((side_l, eye_l, -1), (side_r, eye_r, +1)):
        inner_edge = half_bridge
        outer_edge = 0.93 * side
        a = (outer_edge - inner_edge) / 2
        along = outward * (inner_edge + a)                  # distance from the bridge along u
        down = np.dot(eye - bridge, n) + 0.10 * a           # a little below the eye centre
        centre = bridge + u * along + n * down
        shape = lens_shape(style, a, outward)
        rot = np.array([[math.cos(angle), math.sin(angle)], [-math.sin(angle), math.cos(angle)]])
        lenses.append(shape @ rot + centre)
        centres.append(centre)
        half_widths.append(a)
    return {
        "lenses": lenses, "centres": centres, "a": float(np.mean(half_widths)),
        "u": u, "n": n, "bridge": bridge, "face_edges": (pts[F.FACE_LEFT], pts[F.FACE_RIGHT]),
    }


def _extreme(poly, direction):
    return poly[np.argmax(poly @ direction)]


# ---------- drawing ----------
def _lighter(c, k):
    return tuple(int(min(255, v + (255 - v) * k)) for v in c)


def _darker(c, k):
    return tuple(int(v * (1 - k)) for v in c)


def draw_glasses(img: np.ndarray, pts: np.ndarray, style: str, hex_code: str) -> np.ndarray:
    fit = fit_frames(pts, style)
    lenses, a, u, n = fit["lenses"], fit["a"], fit["u"], fit["n"]
    metal = style in METAL
    colour = hex_to_bgr(hex_code)
    thick = max(2, round(a * (0.035 if style == "rimless" else 0.06 if metal else 0.13)))
    S = 16  # sub-pixel precision for OpenCV drawing (shift=4)
    q = lambda p: np.round(np.asarray(p) * S).astype(np.int32)

    # bridge curve: from the top inner corner of one lens to the other, arching up a little
    # attach at the upper part of each lens's nose-side edge (same height on both sides)
    li = _extreme(lenses[0], u - 0.35 * n)
    ri = _extreme(lenses[1], -u - 0.35 * n)
    level = (np.dot(li - fit["bridge"], n) + np.dot(ri - fit["bridge"], n)) / 2
    li = li + n * (level - np.dot(li - fit["bridge"], n))
    ri = ri + n * (level - np.dot(ri - fit["bridge"], n))
    mid = (li + ri) / 2 - n * 0.16 * a
    t = np.linspace(0, 1, 24)[:, None]
    bridge_curve = (1 - t) ** 2 * li + 2 * (1 - t) * t * mid + t ** 2 * ri

    # temple arms: from the top outer corner of each lens towards the face edge (ear)
    arms = []
    for lens, edge, outward in ((lenses[0], fit["face_edges"][0], -1), (lenses[1], fit["face_edges"][1], +1)):
        start = _extreme(lens, u * outward) - n * 0.30 * a
        reach = max(0.15 * a, float(np.dot(edge - start, u * outward)))  # out to the face edge
        end = start + u * outward * reach
        arms.append(np.array([start, end]))

    out = img.copy()

    # 1) soft shadow on the skin, just below the frame
    shadow = np.zeros(img.shape[:2], np.uint8)
    off = n * max(2.0, thick * 0.9)
    for lens in lenses:
        cv2.polylines(shadow, [q(lens + off)], True, 255, thick + 2, cv2.LINE_AA, shift=4)
    cv2.polylines(shadow, [q(bridge_curve + off)], False, 255, thick + 2, cv2.LINE_AA, shift=4)
    shadow = cv2.GaussianBlur(shadow, (0, 0), max(1.5, thick)).astype(np.float32) / 255 * 0.30
    out = (out * (1 - shadow[:, :, None])).astype(np.uint8)

    # 2) lenses: faint tint plus a soft diagonal reflection
    lens_mask = np.zeros(img.shape[:2], np.uint8)
    for lens in lenses:
        cv2.fillPoly(lens_mask, [q(lens)], 255, cv2.LINE_AA, shift=4)
    lens_f = lens_mask.astype(np.float32) / 255
    yy, xx = np.mgrid[0:img.shape[0], 0:img.shape[1]].astype(np.float32)
    diag = (u - n) / np.linalg.norm(u - n)
    glare = np.zeros_like(lens_f)
    for c in fit["centres"]:
        d = (xx - c[0]) * diag[0] + (yy - c[1]) * diag[1] - 0.35 * a
        glare = np.maximum(glare, np.exp(-(d / (0.18 * a)) ** 2))
    tint = np.array(colour, np.float32) * 0.5 + 128 * 0.5
    out = out.astype(np.float32)
    out = out * (1 - lens_f[:, :, None] * 0.05) + tint * lens_f[:, :, None] * 0.05
    out = out + (255 - out) * (glare * lens_f * 0.16)[:, :, None]
    out = np.clip(out, 0, 255).astype(np.uint8)

    # 3) frame
    frame = out.copy()
    for lens in lenses:
        cv2.polylines(frame, [q(lens)], True, colour, thick, cv2.LINE_AA, shift=4)
    bridge_thick = max(2, round(thick * (0.7 if metal else 0.9)))
    cv2.polylines(frame, [q(bridge_curve)], False, colour, bridge_thick, cv2.LINE_AA, shift=4)
    if style == "aviator":  # the straight top bar
        bar = np.array([_extreme(lenses[0], u - n), _extreme(lenses[1], -u - n)])
        cv2.polylines(frame, [q(bar)], False, colour, max(1, thick - 1), cv2.LINE_AA, shift=4)
    for arm in arms:
        cv2.polylines(frame, [q(arm)], False, colour, thick, cv2.LINE_AA, shift=4)
    if metal:  # small clear nose pads
        for lens, outward in ((lenses[0], -1), (lenses[1], +1)):
            pad = _extreme(lens, -u * outward + n * 0.6) - u * outward * 0.06 * a
            axes = (max(2, int(0.10 * a)), max(3, int(0.17 * a)))
            cv2.ellipse(frame, tuple(int(v) for v in pad), axes, math.degrees(math.atan2(u[1], u[0])),
                        0, 360, _lighter(colour, 0.6), -1, cv2.LINE_AA)
    out = cv2.addWeighted(frame, 0.75 if style == "rimless" else 1.0, out, 0.25 if style == "rimless" else 0.0, 0)

    # 4) material: light along the top of the rim, darker along the inside edge
    if not metal:
        hl = out.copy()
        for lens, c in zip(lenses, fit["centres"]):
            top = lens[(lens - c) @ n < -0.35 * a]
            if len(top) > 2:
                cv2.polylines(hl, [q(top - n * thick * 0.25)], False, _lighter(colour, 0.55),
                              max(1, thick // 3), cv2.LINE_AA, shift=4)
            inner = c + (lens - c) * (1 - (thick * 0.45) / a)
            cv2.polylines(hl, [q(inner)], True, _darker(colour, 0.45), max(1, thick // 4), cv2.LINE_AA, shift=4)
        out = cv2.addWeighted(hl, 0.55, out, 0.45, 0)
    return out


# ---------- frames from pictures ----------
ASSETS = Path(__file__).parent / "assets" / "glasses"
WIDTH = {"oversized": 1.06, "aviator": 1.02}  # frame width / face width (default 0.98)


@lru_cache(maxsize=1)
def _asset_info() -> dict:
    try:
        return json.loads((ASSETS / "glasses.json").read_text())
    except OSError:
        return {}


@lru_cache(maxsize=16)
def _asset(style: str):
    img = cv2.imread(str(ASSETS / f"{style}.png"), cv2.IMREAD_UNCHANGED)
    return None if img is None or img.shape[2] != 4 else img


def has_picture(style: str) -> bool:
    return style in _asset_info() and _asset(style) is not None


def place_picture(img: np.ndarray, pts: np.ndarray, style: str, hex_code: str) -> np.ndarray:
    """Put the frame picture on the face, in the chosen colour."""
    asset, info = _asset(style), _asset_info()[style]
    eye_l = pts[F.LEFT_EYE_RING].mean(axis=0)
    eye_r = pts[F.RIGHT_EYE_RING].mean(axis=0)
    u = eye_r - eye_l
    u /= np.linalg.norm(u)
    n = np.array([-u[1], u[0]])
    face_w = abs(np.dot(pts[F.FACE_RIGHT] - pts[F.FACE_LEFT], u))
    (lx, ly), (rx, ry) = info["lenses"]
    lens_gap = rx - lx
    scale = WIDTH.get(style, 0.98) * face_w / (asset.shape[1] - 12)
    # the middle between the lenses goes on the nose bridge, a little below the eye line
    bridge = pts[F.NOSE_BRIDGE]
    eyes = (eye_l + eye_r) / 2
    target = bridge + n * (np.dot(eyes - bridge, n) + 0.06 * lens_gap * scale)
    src = np.array([(lx + rx) / 2, (ly + ry) / 2])
    c, s = u[0] * scale, u[1] * scale
    M = np.array([[c, -s, 0], [s, c, 0]], np.float64)
    M[:, 2] = target - M[:, :2] @ src
    h, w = img.shape[:2]
    warped = cv2.warpAffine(asset, M, (w, h), flags=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR,
                            borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    alpha = warped[:, :, 3].astype(np.float32) / 255

    # recolour: the chosen colour where the frame is dark, keeping its highlights (black stays black)
    light = cv2.cvtColor(warped[:, :, :3], cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
    k = (light * alpha)[:, :, None]
    colour = np.array(hex_to_bgr(hex_code), np.float32)
    frame = colour + (255 - colour) * k

    out = img.astype(np.float32)
    # soft shadow on the skin just below the frame
    t = max(2.0, 0.012 * face_w)
    shadow = cv2.warpAffine(alpha, np.float32([[1, 0, n[0] * t], [0, 1, n[1] * t]]), (w, h))
    shadow = cv2.GaussianBlur(shadow, (0, 0), t) * 0.30
    out *= 1 - shadow[:, :, None]
    out = out * (1 - alpha[:, :, None]) + frame * alpha[:, :, None]
    return np.clip(out, 0, 255).astype(np.uint8)


def glasses_preview(photo: bytes, style: str, hex_code: str) -> bytes:
    """Whole pipeline: photo bytes in, PNG bytes out."""
    if style not in FRAME_STYLES:
        raise ValueError(f"Unknown frame style: {style}")
    img = decode_image(photo)
    pts = F.face_points(img)
    if has_picture(style):
        return encode_png(place_picture(img, pts, style, hex_code))
    return encode_png(draw_glasses(img, pts, style, hex_code))
