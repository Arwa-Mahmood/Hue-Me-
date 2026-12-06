"""Static try-on (US17), wardrobe part: see a clothing colour on your own outfit.

MediaPipe's multiclass selfie segmenter marks which pixels are clothes. Only those pixels
are recoloured, so hands, arms, face, hair and the background stay exactly as they were.
The original folds, creases and shading are kept, so it looks like the same top dyed a
new colour (a patterned top keeps its pattern, in the new colour).
"""
import cv2
import numpy as np

from preview.face import clothes_mask
from preview.overlay import PreviewError, decode_image, encode_png, hex_to_bgr

MIN_CLOTHES_SHARE = 0.03  # under 3% of the photo is clothes: nothing useful to recolour


def recolour_clothes(img: np.ndarray, mask: np.ndarray, hex_code: str) -> np.ndarray:
    """Recolour the masked pixels in LAB, keeping the fabric's own light and shadow."""
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    target = cv2.cvtColor(np.uint8([[hex_to_bgr(hex_code)]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32)

    inside = mask > 0.5
    light = lab[:, :, 0]
    mean_l = float(np.median(light[inside]))
    spread = float(np.percentile(light[inside], 90) - np.percentile(light[inside], 10)) or 1.0
    # Keep the fabric's shading, but squeeze it so very light or very dark tops
    # don't push the new colour to white/black
    shading = np.clip((light - mean_l) / spread, -1.2, 1.2) * min(spread, 45) * 0.85

    out = lab.copy()
    out[:, :, 0] = np.clip(target[0] + shading, 0, 255)
    # a little of the original a*/b* variation keeps light reflections natural
    out[:, :, 1] = target[1] + (lab[:, :, 1] - np.median(lab[:, :, 1][inside])) * 0.15
    out[:, :, 2] = target[2] + (lab[:, :, 2] - np.median(lab[:, :, 2][inside])) * 0.15

    soft = cv2.GaussianBlur(mask, (0, 0), 1.2)[:, :, None]
    blended = lab * (1 - soft) + out * soft
    return cv2.cvtColor(np.clip(blended, 0, 255).astype(np.uint8), cv2.COLOR_LAB2BGR)


def clothes_preview(photo: bytes, hex_code: str) -> bytes:
    """Whole pipeline: photo bytes in, PNG bytes out."""
    img = decode_image(photo)
    mask = clothes_mask(img)
    if (mask > 0.5).mean() < MIN_CLOTHES_SHARE:
        raise PreviewError("We couldn't see your clothes. Use a photo that shows your top, from the chest up.")
    return encode_png(recolour_clothes(img, mask, hex_code))
