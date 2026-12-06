"""MediaPipe model files used by the try-on previews.

They live in cv/models/ next to Arwa's face_landmarker.task (that folder is git-ignored).
The Dockerfile downloads them when Railway builds; locally run once from the repo root:

    python backend/preview/models.py

Only the standard library is used here, so this runs before anything else is installed.
"""
import os
import urllib.request
from pathlib import Path

MODELS_DIR = Path(__file__).resolve().parents[2] / "cv" / "models"

# Labels every pixel: 0 background, 1 hair, 2 body skin, 3 face skin, 4 clothes, 5 accessories
SEGMENTER_URL = ("https://storage.googleapis.com/mediapipe-models/image_segmenter/"
                 "selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite")
SEGMENTER_PATH = Path(os.getenv("SELFIE_SEGMENTER_MODEL", MODELS_DIR / "selfie_multiclass_256x256.tflite"))


def download(url: str = SEGMENTER_URL, dest: Path = SEGMENTER_PATH) -> Path:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        urllib.request.urlretrieve(url, dest)
    return dest


if __name__ == "__main__":
    print("Saved", download())