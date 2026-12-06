"""Static try-on (US17), glasses part: draw frames on the face in a chosen style and colour.

How it works:
1. Find the face (shared Haar detector in overlay.py), then the two eyes inside its top half.
   If the eyes can't be found (e.g. the user already wears glasses), their position is
   estimated from the face box, which is close enough for a preview.
2. Build each lens outline for the chosen style, sized from the distance between the eyes,
   and turn it to match the angle of the eye line (head tilt).
3. Draw a soft shadow, a faint lens tint, the rims, the bridge and the temple arms,
   all anti-aliased so the edges look smooth.
"""
import math
from typing import Literal

import cv2
import numpy as np

from preview.overlay import decode_image, encode_png, find_face, hex_to_bgr

FrameStyle = Literal["round", "square", "rectangle", "cat-eye", "aviator", "oval", "rimless"]
FRAME_STYLES: tuple[str, ...] = FrameStyle.__args__  # type: ignore[attr-defined]

_eye_detectors = None


def _detectors():
    global _eye_detectors
    if _eye_detectors is None:
        _eye_detectors = [
            cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_eye_tree_eyeglasses.xml"),
            cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_eye.xml"),
        ]
    return _eye_detectors


def find_eyes(img: np.ndarray, face) -> tuple[tuple[float, float], tuple[float, float]]:
    """Centres of the (image-)left and right eye. Estimated from the face box if not found."""
    x, y, w, h = face
    top = img[y:y + int(0.55 * h), x:x + w]
    grey = cv2.equalizeHist(cv2.cvtColor(top, cv2.COLOR_BGR2GRAY))
    min_side = max(12, w // 10)
    for detector in _detectors():
        if detector.empty():
            continue  # cascade file missing in this OpenCV install: fall back to the estimate
        eyes = detector.detectMultiScale(grey, 1.1, 5, minSize=(min_side, min_side))
        left = [e for e in eyes if e[0] + e[2] / 2 < w / 2]
        right = [e for e in eyes if e[0] + e[2] / 2 >= w / 2]
        if left and right:
            lx, ly, lw, lh = max(left, key=lambda e: e[2] * e[3])
            rx, ry, rw, rh = max(right, key=lambda e: e[2] * e[3])
            l_centre = (x + lx + lw / 2, y + ly + lh / 2)
            r_centre = (x + rx + rw / 2, y + ry + rh / 2)
            gap = r_centre[0] - l_centre[0]
            if 0.25 * w < gap < 0.65 * w and abs(r_centre[1] - l_centre[1]) < 0.15 * h:
                return l_centre, r_centre
    # Typical proportions of a face box from the Haar detector
    return (x + 0.31 * w, y + 0.40 * h), (x + 0.69 * w, y + 0.40 * h)


def _ellipse(a: float, b: float, n: int = 72) -> np.ndarray:
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack([a * np.cos(t), b * np.sin(t)], axis=1)


def _rounded_rect(a: float, b: float, r: float, n: int = 12) -> np.ndarray:
    r = min(r, a, b)
    pts = []
    for cx, cy, start in ((a - r, -b + r, -90), (a - r, b - r, 0), (-a + r, b - r, 90), (-a + r, -b + r, 180)):
        for t in np.linspace(math.radians(start), math.radians(start + 90), n):
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return np.array(pts)


def lens_shape(style: str, a: float, outward: int) -> np.ndarray:
    """Outline of one lens around (0, 0); +x points away from the nose when outward = +1.

    `a` is half the lens width. y grows downwards, like image rows.
    """
    if style == "round":
        pts = _ellipse(a * 0.92, a * 0.88)
    elif style == "oval":
        pts = _ellipse(a, a * 0.70)
    elif style in ("rectangle", "rimless"):
        pts = _rounded_rect(a, a * 0.60, a * 0.22)
    elif style == "square":
        pts = _rounded_rect(a * 0.92, a * 0.78, a * 0.16)
    elif style == "cat-eye":
        pts = _ellipse(a, a * 0.66)
        out = np.clip(pts[:, 0] * outward / a, 0, None)        # 0 at nose side, 1 at outer edge
        lift = np.where(pts[:, 1] < 0, 0.62, 0.18) * a * out ** 2.0
        pts[:, 1] -= lift                                       # sweep the outer corner up
        pts[:, 0] += 0.10 * a * out * outward
    elif style == "aviator":
        pts = _ellipse(a, a * 0.78)
        inner = np.clip(-pts[:, 0] * outward / a, 0, None)      # 0 at outer edge, 1 at nose side
        lower = pts[:, 1] > 0
        pts[:, 1] = np.where(lower, pts[:, 1] * 1.30 + 0.22 * a * inner * (pts[:, 1] / (a * 0.78)), pts[:, 1] * 0.72)
        pts[:, 0] -= np.where(lower, 0.12 * a * inner * outward, 0)  # lower inner corner drops toward the nose
        pts[:, 1] -= 0.08 * a                                   # flat-ish brow bar
    else:
        raise ValueError(f"Unknown frame style: {style}")
    return pts


def _place(points: np.ndarray, centre, angle: float) -> np.ndarray:
    c, s = math.cos(angle), math.sin(angle)
    rot = points @ np.array([[c, s], [-s, c]])
    return rot + np.array(centre)


def draw_glasses(img: np.ndarray, face, style: str, hex_code: str) -> np.ndarray:
    (lx, ly), (rx, ry) = find_eyes(img, face)
    d = math.hypot(rx - lx, ry - ly)                 # distance between the eyes
    angle = math.atan2(ry - ly, rx - lx)             # head tilt
    a = 0.44 * d                                     # half lens width
    drop = 0.06 * d                                  # lenses sit a little below the pupils
    nx, ny = -math.sin(angle), math.cos(angle)       # "down" along the face
    centres = [(lx + nx * drop, ly + ny * drop), (rx + nx * drop, ry + ny * drop)]

    rimless = style == "rimless"
    thick = max(2, int(round(d * (0.025 if rimless else 0.07))))
    colour = hex_to_bgr(hex_code)
    shadow_colour = (20, 20, 20)

    lenses = [
        _place(lens_shape(style, a, outward=-1), centres[0], angle),
        _place(lens_shape(style, a, outward=+1), centres[1], angle),
    ]

    def bridge_points():
        # from the top inner edge of the left lens to the top inner edge of the right lens
        left_inner = lenses[0][np.argmax(lenses[0] @ np.array([math.cos(angle), math.sin(angle)]))]
        right_inner = lenses[1][np.argmin(lenses[1] @ np.array([math.cos(angle), math.sin(angle)]))]
        mid = (left_inner + right_inner) / 2 - np.array([nx, ny]) * 0.10 * d
        t = np.linspace(0, 1, 20)[:, None]
        return ((1 - t) ** 2) * left_inner + 2 * (1 - t) * t * mid + t ** 2 * right_inner

    def temple(lens, outward):
        axis = np.array([math.cos(angle), math.sin(angle)]) * outward
        edge = lens[np.argmax(lens @ axis)]
        start = edge - np.array([nx, ny]) * 0.12 * a
        end = start + axis * 0.14 * d - np.array([nx, ny]) * 0.02 * d
        return np.array([start, end])

    shapes = lenses + [bridge_points()]
    arms = [temple(lenses[0], -1), temple(lenses[1], +1)]
    as_int = lambda p: np.round(p * 16).astype(np.int32)  # sub-pixel precision (shift=4)

    out = img.copy()

    # 1. faint lens tint and reflection
    tint = out.copy()
    for lens in lenses:
        cv2.fillPoly(tint, [as_int(lens)], colour, cv2.LINE_AA, shift=4)
    out = cv2.addWeighted(tint, 0.08, out, 0.92, 0)

    # 2. soft shadow under the frame
    shadow = np.zeros(img.shape[:2], np.uint8)
    offset = np.array([nx, ny]) * max(2, thick * 0.6)
    for p in shapes + arms:
        cv2.polylines(shadow, [as_int(p + offset)], p is not shapes[-1] and len(p) > 2, 255,
                      thick + 2, cv2.LINE_AA, shift=4)
    shadow = cv2.GaussianBlur(shadow, (0, 0), max(1.5, thick * 0.8)).astype(np.float32) / 255 * 0.35
    out = (out * (1 - shadow[:, :, None]) + np.array(shadow_colour) * shadow[:, :, None]).astype(np.uint8)

    # 3. the frame itself
    frame = out.copy()
    for lens in lenses:
        cv2.polylines(frame, [as_int(lens)], True, colour, thick, cv2.LINE_AA, shift=4)
    cv2.polylines(frame, [as_int(shapes[-1])], False, colour, max(2, int(thick * 0.8)), cv2.LINE_AA, shift=4)
    for arm in arms:
        cv2.polylines(frame, [as_int(arm)], False, colour, thick, cv2.LINE_AA, shift=4)
    out = cv2.addWeighted(frame, 0.65 if rimless else 0.95, out, 0.35 if rimless else 0.05, 0)

    # 4. a thin highlight along the top of each rim so it looks like a real material
    if not rimless:
        light = tuple(min(255, int(c * 0.6 + 255 * 0.4)) for c in colour)
        hl = out.copy()
        for lens in lenses:
            top = lens[(lens - np.array(lens.mean(axis=0))) @ np.array([nx, ny]) < -0.3 * a]
            if len(top) > 2:
                cv2.polylines(hl, [as_int(top)], False, light, max(1, thick // 3), cv2.LINE_AA, shift=4)
        out = cv2.addWeighted(hl, 0.5, out, 0.5, 0)
    return out


def glasses_preview(photo: bytes, style: str, hex_code: str) -> bytes:
    """Whole pipeline: photo bytes in, PNG bytes out."""
    if style not in FRAME_STYLES:
        raise ValueError(f"Unknown frame style: {style}")
    img = decode_image(photo)
    face = find_face(img)
    return encode_png(draw_glasses(img, face, style, hex_code))
