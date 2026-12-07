"""Static try-on (US17), lipstick part: colour the lips in a photo with OpenCV.

Also holds the helpers shared with glasses.py and clothes.py (decode, find_face, apply_colour, encode_png).

How it works:
1. Find the face with OpenCV's built-in Haar face detector (no extra downloads needed).
2. Look only at the lower part of the face box, where the mouth is.
3. Lips are redder and less yellow than the skin around them, so score each pixel against
   the typical skin colour there and keep the wide, red blob near the middle: the lips.
4. Soften the mask edges, then swap the lip colour for the lipstick colour in LAB space,
   keeping the original lightness texture so it still looks like real lips.

The photo is only processed in memory and is never saved (privacy requirement).
When MediaPipe is set up (Arwa's cv/photo.py + its face model), lipstick_preview() uses
the exact lip outline from the face landmarks instead (lip_mask_from_points); the colour
method above is the fallback.
"""
import cv2
import numpy as np

from cv.photo import check_pixels

MAX_SIDE = 1600  # resize big phone photos first: faster, and plenty for a preview


class PreviewError(ValueError):
    """Something about the photo we can explain to the user."""


def decode_image(data: bytes) -> np.ndarray:
    problem = check_pixels(data)
    if problem == "too_large":
        raise PreviewError("That photo's dimensions are too big. Try a smaller one.")
    if problem:
        raise PreviewError("That file isn't a photo we can read. Use a JPG or PNG.")
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise PreviewError("That file isn't a photo we can read. Use a JPG or PNG.")
    h, w = img.shape[:2]
    scale = MAX_SIDE / max(h, w)
    if scale < 1:
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img


def hex_to_bgr(hex_code: str) -> tuple[int, int, int]:
    h = hex_code.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return b, g, r


_face_detector = None


def find_face(img: np.ndarray) -> tuple[int, int, int, int]:
    """Biggest face in the photo as (x, y, w, h)."""
    global _face_detector
    if _face_detector is None:
        _face_detector = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
        if _face_detector.empty():
            _face_detector = None
            raise RuntimeError("OpenCV's face detector file is missing. Install opencv-python-headless.")
    grey = cv2.equalizeHist(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY))
    min_side = max(60, min(img.shape[:2]) // 8)
    faces = _face_detector.detectMultiScale(grey, scaleFactor=1.1, minNeighbors=5,
                                             minSize=(min_side, min_side))
    if len(faces) == 0:
        raise PreviewError("We couldn't find a face. Use a clear, front-facing photo in good light.")
    return tuple(max(faces, key=lambda f: f[2] * f[3]))


def mouth_region(face: tuple[int, int, int, int], shape) -> tuple[int, int, int, int]:
    """Generous area around where the lips are, as (x0, y0, x1, y1).

    Face boxes differ between photos (glasses, hair, head tilt), so this is kept wide:
    find_lip_mask() picks the lips out of it by colour.
    """
    x, y, w, h = face
    x0, x1 = x + int(0.15 * w), x + int(0.85 * w)
    y0, y1 = y + int(0.52 * h), y + int(1.05 * h)
    return max(0, x0), max(0, y0), min(shape[1], x1), min(shape[0], y1)


def _lip_score(roi: np.ndarray) -> np.ndarray:
    """How lip-like each pixel is, compared with the skin around it.

    Lips are redder (higher a*) and less yellow (lower b*) than skin. Skin is most of the
    area, so its typical value is the median; we measure each pixel against that.
    """
    lab = cv2.cvtColor(cv2.GaussianBlur(roi, (5, 5), 0), cv2.COLOR_BGR2LAB).astype(np.float32)
    a, b = lab[:, :, 1], lab[:, :, 2]
    return (a - np.median(a)) + 0.5 * (np.median(b) - b)


def find_lip_mask(img: np.ndarray, region: tuple[int, int, int, int]) -> np.ndarray:
    """Soft lip mask (0..1 floats, same size as img) found inside `region`."""
    x0, y0, x1, y1 = region
    roi = img[y0:y1, x0:x1]
    rh, rw = roi.shape[:2]
    if rh < 20 or rw < 20:
        raise PreviewError("The face is too small in this photo. Move closer to the camera.")
    no_lips = PreviewError("We couldn't find the lips. Try a photo with your mouth clearly visible.")

    score = _lip_score(roi)
    # Lip pixels stand out clearly from skin: at least 6 units, or Otsu's split if higher
    scaled = cv2.normalize(score, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)
    otsu, _ = cv2.threshold(scaled, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    otsu_score = score.min() + otsu / 255 * (score.max() - score.min())
    mask = (score > max(6.0, otsu_score)).astype(np.uint8) * 255

    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, k)
    # Join upper and lower lip across the dark line between them
    close_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (max(5, rw // 25), max(5, rh // 16)))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, close_k)

    # Pick the blob that looks most like lips: wide, near the middle, clearly red
    count, labels, stats, centroids = cv2.connectedComponentsWithStats(mask)
    best, best_value = None, 0.0
    for i in range(1, count):
        x, y, w, h, area = stats[i]
        cx = centroids[i][0]
        if area < 0.01 * rh * rw or area > 0.30 * rh * rw:
            continue  # too small to be lips, or so big it's skin/background
        if w < 1.4 * h or w < 0.2 * rw:
            continue  # lips are wide and short
        if abs(cx - rw / 2) > 0.25 * rw:
            continue  # lips are in the middle of the face
        value = area * float(score[labels == i].mean())
        if value > best_value:
            best, best_value = i, value
    if best is None:
        raise no_lips

    lips = (labels == best).astype(np.uint8) * 255
    full = np.zeros(img.shape[:2], np.uint8)
    full[y0:y1, x0:x1] = lips
    feather = max(3, (rw // 40) | 1)  # odd kernel size, scaled to the face
    return cv2.GaussianBlur(full, (feather, feather), 0).astype(np.float32) / 255


def apply_colour(img: np.ndarray, mask: np.ndarray, hex_code: str, intensity: float,
                 shift: float = 0.6, texture: float = 1.0) -> np.ndarray:
    """Recolour the masked pixels with `hex_code`. intensity 0 = no change, 1 = full colour.

    shift:   how far the lightness moves towards the new colour (0..1)
    texture: how much of the original light/shadow detail is kept (0..1)
    Lips use the defaults (keep every crease).
    """
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    target = cv2.cvtColor(np.uint8([[hex_to_bgr(hex_code)]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32)

    inside = mask > 0.5
    mean_l = lab[:, :, 0][inside].mean() if inside.any() else lab[:, :, 0].mean()
    new_mean = mean_l + (target[0] - mean_l) * shift

    out = lab.copy()
    out[:, :, 0] = np.clip(new_mean + (lab[:, :, 0] - mean_l) * texture, 0, 255)
    out[:, :, 1] = target[1]
    out[:, :, 2] = target[2]

    alpha = (mask * intensity)[:, :, None]
    blended = lab * (1 - alpha) + out * alpha
    return cv2.cvtColor(blended.astype(np.uint8), cv2.COLOR_LAB2BGR)


def encode_png(img: np.ndarray) -> bytes:
    ok, png = cv2.imencode(".png", img)
    if not ok:
        raise PreviewError("Couldn't create the preview image.")
    return png.tobytes()


def lip_mask_from_points(shape, pts: np.ndarray) -> np.ndarray:
    """Soft lip mask from MediaPipe landmarks: the lip outline minus the mouth opening,
    so teeth stay white when the mouth is open."""
    from preview.face import LIPS_INNER, LIPS_OUTER
    outer, inner = pts[LIPS_OUTER], pts[LIPS_INNER]
    mask = np.zeros(shape[:2], np.uint8)
    cv2.fillPoly(mask, [np.round(outer * 16).astype(np.int32)], 255, cv2.LINE_AA, shift=4)
    cv2.fillPoly(mask, [np.round(inner * 16).astype(np.int32)], 0, cv2.LINE_AA, shift=4)
    lip_h = float(outer[:, 1].max() - outer[:, 1].min())
    sigma = max(0.8, lip_h / 30)  # soft edge, scaled to the lips
    return cv2.GaussianBlur(mask, (0, 0), sigma).astype(np.float32) / 255


def _landmarks_available() -> bool:
    try:
        from cv.photo import MODEL_PATH
        import mediapipe  # noqa: F401
    except ImportError:
        return False
    return MODEL_PATH.exists()


def lipstick_preview(photo: bytes, hex_code: str, intensity: float = 0.7) -> bytes:
    """Whole pipeline: photo bytes in, PNG bytes out.

    Uses the exact lip outline from MediaPipe when it's set up; otherwise falls back to
    finding the lips by colour (find_lip_mask)."""
    img = decode_image(photo)
    if _landmarks_available():
        from preview.face import face_points
        mask = lip_mask_from_points(img.shape, face_points(img))
    else:
        mask = find_lip_mask(img, mouth_region(find_face(img), img.shape))
    return encode_png(apply_colour(img, mask, hex_code, intensity))
