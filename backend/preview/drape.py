"""Static try-on (US17), wardrobe part: a colour drape.

Stylists judge a colour by holding fabric just under the face, because that's where it
affects how the skin looks. This does the same on a photo: it finds the face, then covers
the neck-and-shoulders area below it with the chosen clothing colour. The original light
and shadow are partly kept, so it reads as fabric rather than a flat sticker.
"""
from typing import Literal

import cv2
import numpy as np

from preview.overlay import PreviewError, decode_image, encode_png, find_face, hex_to_bgr

Neckline = Literal["round", "v"]


def drape_mask(shape, face, neckline: str = "round") -> np.ndarray:
    """Soft mask (0..1) of a top's shape under the face."""
    img_h, img_w = shape[:2]
    x, y, w, h = face
    cx = x + w / 2
    chin = y + 1.02 * h                       # Haar boxes end around the chin
    if chin + 0.15 * h > img_h:
        raise PreviewError("Use a photo that shows your neck and shoulders, so we can show the colour.")

    collar_y = chin + 0.22 * h               # where the collar meets the neck at the sides
    dip = chin + (0.60 if neckline == "v" else 0.42) * h
    half_neck = 0.34 * w
    shoulder_y = chin + 0.42 * h
    shoulder_x = 1.35 * w

    neck = []
    if neckline == "v":
        neck = [(cx - half_neck, collar_y), (cx, dip), (cx + half_neck, collar_y)]
    else:
        for t in np.linspace(np.pi, 0, 24):  # half-ellipse from left to right
            neck.append((cx + half_neck * np.cos(t), collar_y + (dip - collar_y) * np.sin(t)))

    poly = (
        [(cx - shoulder_x, shoulder_y + 0.15 * h), (cx - 0.9 * w, shoulder_y - 0.05 * h)]
        + neck
        + [(cx + 0.9 * w, shoulder_y - 0.05 * h), (cx + shoulder_x, shoulder_y + 0.15 * h),
           (cx + 2.5 * w, img_h + 10), (cx - 2.5 * w, img_h + 10)]
    )
    mask = np.zeros((img_h, img_w), np.uint8)
    cv2.fillPoly(mask, [np.round(np.array(poly) * 16).astype(np.int32)], 255, cv2.LINE_AA, shift=4)
    blur = max(3, int(w * 0.04) | 1)
    return cv2.GaussianBlur(mask, (blur, blur), 0).astype(np.float32) / 255


def colour_fabric(img: np.ndarray, mask: np.ndarray, hex_code: str, face_w: int) -> np.ndarray:
    """Fill the mask with the colour, keeping only small folds and creases from the photo.

    Big brightness differences (light wall vs dark shirt) are removed, so the drape is one
    even colour; small details (folds, the edge of the collar) are added back for realism.
    """
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    target = cv2.cvtColor(np.uint8([[hex_to_bgr(hex_code)]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32)
    light = lab[:, :, 0]
    detail = light - cv2.GaussianBlur(light, (0, 0), max(3.0, face_w / 18))

    out = np.empty_like(lab)
    out[:, :, 0] = np.clip(target[0] + detail * 0.6, 0, 255)
    out[:, :, 1] = target[1]
    out[:, :, 2] = target[2]
    alpha = (mask * 0.96)[:, :, None]
    return cv2.cvtColor((lab * (1 - alpha) + out * alpha).astype(np.uint8), cv2.COLOR_LAB2BGR)


def drape_preview(photo: bytes, hex_code: str, neckline: str = "round") -> bytes:
    """Whole pipeline: photo bytes in, PNG bytes out."""
    img = decode_image(photo)
    face = find_face(img)
    mask = drape_mask(img.shape, face, neckline)
    return encode_png(colour_fabric(img, mask, hex_code, face[2]))
