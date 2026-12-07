"""Photo-based skin analysis (FR6, US6, UC6) + face shape for glasses (FR11).

selfie bytes -> decode in memory -> MediaPipe FaceLandmarker (478 landmarks)
-> sample forehead + both cheeks -> drop non-skin pixels (hair, shadow,
shine) -> median RGB -> same LAB / ITA° / undertone / season logic as hex entry.

The image is never written to disk and is discarded when the request ends.

Uses the MediaPipe *Tasks* API (mediapipe >= 0.10.30 removed the old
mp.solutions.face_mesh). It needs the face_landmarker.task model file:
the Dockerfile downloads it to cv/models/; locally run
    python cv/photo.py --download-model
or set FACE_LANDMARKER_MODEL to its path.
"""
import io
import os
import threading
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

try:
    from cv.color import analyse_hex, rgb_to_hex
    from cv.glasses import face_shape_from_landmarks
except ImportError:
    from color import analyse_hex, rgb_to_hex
    from glasses import face_shape_from_landmarks

MODEL_URL = ("https://storage.googleapis.com/mediapipe-models/face_landmarker/"
             "face_landmarker/float16/1/face_landmarker.task")
MODEL_PATH = Path(os.getenv("FACE_LANDMARKER_MODEL",
                            Path(__file__).resolve().parent / "models" / "face_landmarker.task"))

MAX_BYTES = 8 * 1024 * 1024     # 8 MB upload limit
MAX_PIXELS = 64_000_000         # a small file can still unpack to gigabytes
MAX_SIDE = 1024                 # downscale big photos (faster, same colour)
MIN_FACE_PX = 80                # face narrower than this -> too small to read

# Face-mesh landmark indices (same numbering as the 468-point face mesh)
REGIONS = {
    "forehead":    [151, 9, 108, 337, 109, 338],
    "left_cheek":  [50, 101, 205, 118, 117, 187],
    "right_cheek": [280, 330, 425, 347, 346, 411],
}
FACE_LEFT, FACE_RIGHT = 234, 454   # outer face edge, used for face width


class PhotoError(ValueError):
    """Error the API turns into a 4xx with a friendly message."""
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


# ---------- decoding ----------
def check_pixels(data: bytes) -> str | None:
    """Read only the image's header. Returns "too_large", "invalid_image", or None if it's fine."""
    try:
        with Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as im:
            return "too_large" if im.width * im.height > MAX_PIXELS else None
    except Image.DecompressionBombError:
        return "too_large"
    except Exception:
        return "invalid_image"


def decode_image(data: bytes) -> np.ndarray:
    """JPG/PNG bytes -> RGB array, in memory only."""
    if not data:
        raise PhotoError("invalid_image", "The file is empty.")
    if len(data) > MAX_BYTES:
        raise PhotoError("too_large", "Please upload a photo under 8 MB.")
    if not (data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n"):
        raise PhotoError("invalid_image", "Please upload a JPG or PNG photo.")
    problem = check_pixels(data)
    if problem == "too_large":
        raise PhotoError("too_large", "That photo's dimensions are too big. Try a smaller one.")
    if problem:
        raise PhotoError("invalid_image", "We couldn't read that image. Try another JPG or PNG.")
    bgr = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if bgr is None:
        raise PhotoError("invalid_image", "We couldn't read that image. Try another JPG or PNG.")
    h, w = bgr.shape[:2]
    scale = MAX_SIDE / max(h, w)
    if scale < 1:
        bgr = cv2.resize(bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)


# ---------- face landmarks ----------
_landmarker = None
_lock = threading.Lock()


def _get_landmarker():
    global _landmarker
    if _landmarker is None:
        if not MODEL_PATH.exists():
            raise PhotoError("model_missing",
                             "Photo analysis isn't set up on the server (face model missing).")
        from mediapipe.tasks.python import BaseOptions, vision
        opts = vision.FaceLandmarkerOptions(
            base_options=BaseOptions(model_asset_path=str(MODEL_PATH)),
            num_faces=2,                       # 2 so we can tell the user about extra faces
            min_face_detection_confidence=0.5,
        )
        _landmarker = vision.FaceLandmarker.create_from_options(opts)
    return _landmarker


def detect_landmarks(rgb: np.ndarray):
    """Return the face's landmarks as pixel (x, y) tuples. Exactly one face allowed."""
    import mediapipe as mp
    image = mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(rgb))
    with _lock:                       # one detector shared by all requests
        result = _get_landmarker().detect(image)
    faces = result.face_landmarks or []
    if not faces:
        raise PhotoError("no_face", "No face found. Use a clear, front-facing photo in good light.")
    if len(faces) > 1:
        raise PhotoError("multiple_faces",
                         "We found more than one face. Crop the photo to just you and try again.")
    h, w = rgb.shape[:2]
    return [(p.x * w, p.y * h) for p in faces[0]]


# ---------- skin pixels ----------
def region_pixels(rgb, landmarks):
    """Small round patches around each region landmark, sized to the face."""
    h, w = rgb.shape[:2]
    face_w = abs(landmarks[FACE_RIGHT][0] - landmarks[FACE_LEFT][0])
    if face_w < MIN_FACE_PX:
        raise PhotoError("face_too_small", "Your face is too small in the photo. Move closer and retry.")
    r = max(3, int(face_w * 0.04))
    mask = np.zeros((h, w), np.uint8)
    used = []
    for name, idxs in REGIONS.items():
        for i in idxs:
            x, y = landmarks[i]
            if 0 <= x < w and 0 <= y < h:
                cv2.circle(mask, (int(x), int(y)), r, 255, -1)
                used.append(name)
    return rgb[mask > 0], sorted(set(used))


def filter_skin(pixels):
    """Keep skin-coloured pixels and drop shadows / shine.
    1) YCrCb skin range removes hair, eyebrows, glasses frames, background.
    2) Middle 10-90% of brightness removes shadows and highlights."""
    if len(pixels) == 0:
        return pixels
    ycrcb = cv2.cvtColor(pixels.reshape(-1, 1, 3).astype(np.uint8), cv2.COLOR_RGB2YCrCb).reshape(-1, 3)
    y, cr, cb = ycrcb[:, 0], ycrcb[:, 1], ycrcb[:, 2]
    skin = pixels[(cr >= 133) & (cr <= 180) & (cb >= 77) & (cb <= 135)]
    if len(skin) < 50:            # unusual light: fall back to all region pixels
        skin = pixels
        y = ycrcb[:, 0]
    else:
        y = y[(cr >= 133) & (cr <= 180) & (cb >= 77) & (cb <= 135)]
    lo, hi = np.percentile(y, [10, 90])
    keep = skin[(y >= lo) & (y <= hi)]
    return keep if len(keep) else skin


def analyse_from_landmarks(rgb, landmarks):
    pixels, regions = region_pixels(rgb, landmarks)
    skin = filter_skin(pixels)
    if len(skin) < 30:
        raise PhotoError("no_skin", "We couldn't see enough skin. Try a photo without shadows or filters.")
    r, g, b = np.median(skin, axis=0)
    skin_hex = rgb_to_hex(round(r), round(g), round(b))
    return {
        **analyse_hex(skin_hex),
        "skin_hex": skin_hex,
        "regions_used": regions,
        "pixels_used": int(len(skin)),
        **face_shape_from_landmarks(landmarks),   # for glasses (FR11)
    }


def analyse_photo(data: bytes):
    """Main entry point: image bytes -> analysis dict. Nothing is stored."""
    rgb = decode_image(data)
    try:
        return analyse_from_landmarks(rgb, detect_landmarks(rgb))
    finally:
        del rgb


def download_model(dest=MODEL_PATH):
    import urllib.request
    dest = Path(dest)
    dest.parent.mkdir(parents=True, exist_ok=True)
    urllib.request.urlretrieve(MODEL_URL, dest)
    return dest


if __name__ == "__main__":
    import json
    import sys
    if "--download-model" in sys.argv:
        print("Saved", download_model())
    elif len(sys.argv) > 1:
        print(json.dumps(analyse_photo(Path(sys.argv[1]).read_bytes()), indent=2))
    else:
        print("usage: python cv/photo.py --download-model | python cv/photo.py selfie.jpg")
