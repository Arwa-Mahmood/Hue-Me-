"""MediaPipe helpers shared by the try-on previews.

- face_points(): the 478 face landmarks, using Arwa's detector in cv/photo.py, so the
  whole app shares one FaceLandmarker and one model file.
- clothes_mask(): how sure MediaPipe's multiclass selfie segmenter is that each pixel is
  clothing (0..1).

Landmark numbers below are MediaPipe Face Mesh indices. "Left"/"right" here always mean
the left/right side of the *image*, not of the person.
"""
import threading

import cv2
import numpy as np

from cv.photo import PhotoError, detect_landmarks
from preview.models import SEGMENTER_PATH
from preview.overlay import PreviewError

# Eyes (image-left eye = the person's right eye)
LEFT_EYE_OUTER, LEFT_EYE_INNER, LEFT_IRIS = 33, 133, 468
RIGHT_EYE_INNER, RIGHT_EYE_OUTER, RIGHT_IRIS = 362, 263, 473
LEFT_EYE_RING = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
RIGHT_EYE_RING = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398]
LEFT_BROW, RIGHT_BROW = [70, 63, 105, 66, 107], [336, 296, 334, 293, 300]
NOSE_BRIDGE = 168          # between the eyes, where the bridge of the glasses rests
NOSE_TIP = 1
FACE_LEFT, FACE_RIGHT = 127, 356   # face edge at eye height (where temple arms go)

# Lips: outer outline and inner outline (the mouth opening)
LIPS_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185]
LIPS_INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]

CLOTHES = 4  # class index in the multiclass segmenter


def face_points(img_bgr: np.ndarray) -> np.ndarray:
    """(478, 2) array of landmark pixel positions for the one face in the photo."""
    try:
        pts = detect_landmarks(cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB))
    except PhotoError as e:
        raise PreviewError(str(e)) from e
    return np.array(pts, dtype=np.float32)


_segmenter = None
_seg_lock = threading.Lock()


def _get_segmenter():
    global _segmenter
    if _segmenter is None:
        if not SEGMENTER_PATH.exists():
            raise PreviewError("Clothes try-on isn't set up on the server yet (segmentation model missing).")
        from mediapipe.tasks.python import BaseOptions, vision
        _segmenter = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
            base_options=BaseOptions(model_asset_path=str(SEGMENTER_PATH)),
            output_confidence_masks=True,
            output_category_mask=False,
        ))
    return _segmenter


def clothes_mask(img_bgr: np.ndarray) -> np.ndarray:
    """Soft mask (0..1 floats, same size as the photo) of the clothes in it."""
    import mediapipe as mp
    rgb = np.ascontiguousarray(cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB))
    with _seg_lock:  # one segmenter shared by all requests
        result = _get_segmenter().segment(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb))
    masks = result.confidence_masks or []
    if len(masks) <= CLOTHES:
        raise PreviewError("Couldn't read the clothes in this photo.")
    mask = np.squeeze(np.array(masks[CLOTHES].numpy_view(), dtype=np.float32))
    if mask.shape != img_bgr.shape[:2]:
        mask = cv2.resize(mask, (img_bgr.shape[1], img_bgr.shape[0]), interpolation=cv2.INTER_LINEAR)
    return np.clip(mask, 0, 1)
