"""Static preview (US17): try a lipstick, glasses or a clothing colour on your own photo.

Every endpoint takes multipart/form-data with the photo (JPG/PNG/WEBP, up to 8 MB) and
returns a PNG. Photos are processed in memory only and never stored.

    POST /preview/lipstick  photo, hex, intensity (0.1-1.0, default 0.7)
    POST /preview/glasses   photo, style (round/square/rectangle/cat-eye/aviator/oval/rimless), hex
    POST /preview/drape     photo, hex, neckline (round/v, default round)
"""
import re

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response

from auth.deps import get_current_user
from preview.drape import drape_preview
from preview.glasses import FRAME_STYLES, glasses_preview
from preview.overlay import PreviewError, lipstick_preview

router = APIRouter(prefix="/preview", tags=["preview"])

HEX = re.compile(r"^#?([0-9a-fA-F]{6})$")
MAX_BYTES = 8 * 1024 * 1024
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/webp"}
PNG = {200: {"content": {"image/png": {}}}}


def _clean_hex(value: str) -> str:
    m = HEX.match(value.strip())
    if not m:
        raise HTTPException(422, "Enter a 6-digit hex code like #B5485D")
    return "#" + m.group(1).upper()


async def _read_photo(photo: UploadFile) -> bytes:
    if photo.content_type not in ALLOWED_TYPES:
        raise HTTPException(415, "Upload a JPG, PNG or WEBP photo")
    data = await photo.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Photo is too big. Keep it under 8 MB.")
    return data


async def _render(func, *args) -> Response:
    try:
        # OpenCV work is CPU-heavy: run it off the event loop
        png = await run_in_threadpool(func, *args)
    except PreviewError as e:
        raise HTTPException(422, str(e))
    return Response(content=png, media_type="image/png", headers={"Cache-Control": "no-store"})


@router.post("/lipstick", response_class=Response, responses=PNG)
async def lipstick(
    photo: UploadFile = File(...),
    hex: str = Form(...),
    intensity: float = Form(0.7),
    user=Depends(get_current_user),
):
    colour = _clean_hex(hex)
    if not 0.1 <= intensity <= 1.0:
        raise HTTPException(422, "Intensity must be between 0.1 and 1.0")
    return await _render(lipstick_preview, await _read_photo(photo), colour, intensity)


@router.post("/glasses", response_class=Response, responses=PNG)
async def glasses(
    photo: UploadFile = File(...),
    style: str = Form("round"),
    hex: str = Form("#2B2B2B"),
    user=Depends(get_current_user),
):
    colour = _clean_hex(hex)
    if style not in FRAME_STYLES:
        raise HTTPException(422, f"Frame style must be one of: {', '.join(FRAME_STYLES)}")
    return await _render(glasses_preview, await _read_photo(photo), style, colour)


@router.post("/drape", response_class=Response, responses=PNG)
async def drape(
    photo: UploadFile = File(...),
    hex: str = Form(...),
    neckline: str = Form("round"),
    user=Depends(get_current_user),
):
    colour = _clean_hex(hex)
    if neckline not in ("round", "v"):
        raise HTTPException(422, "Neckline must be round or v")
    return await _render(drape_preview, await _read_photo(photo), colour, neckline)
