"""Static preview (US17): try a lipstick, glasses or a clothing colour on your own photo.

Every endpoint takes multipart/form-data with the photo (JPG/PNG/WEBP, up to 8 MB) and
returns a PNG. Photos are processed in memory only and never stored.

    POST /preview/lipstick  photo, hex, intensity (0.1-1.0, default 0.7)
    POST /preview/glasses   photo, style (round/square/rectangle/cat-eye/aviator/oval/rimless/wayfarer/browline/oversized), hex
    POST /preview/clothes   photo, hex  (recolours the clothes you're wearing)

Each also takes an optional `label` (what the user picked, e.g. "Velvet Lip (Brick)"); after a
successful preview it is saved to the user's try-on history (the photo never is).
"""
import re

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response

from activity import store as activity_store
from auth.deps import get_current_user
from preview.clothes import clothes_preview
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


def _clean_label(label: str, fallback: str) -> str:
    return (label or "").strip()[:120] or fallback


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
    label: str = Form(""),
    user=Depends(get_current_user),
):
    colour = _clean_hex(hex)
    if not 0.1 <= intensity <= 1.0:
        raise HTTPException(422, "Intensity must be between 0.1 and 1.0")
    result = await _render(lipstick_preview, await _read_photo(photo), colour, intensity)
    await run_in_threadpool(activity_store.save_tryon, user["user_id"], "lipstick", _clean_label(label, f"Lipstick {colour}"), colour)
    return result


@router.post("/glasses", response_class=Response, responses=PNG)
async def glasses(
    photo: UploadFile = File(...),
    style: str = Form("round"),
    hex: str = Form("#2B2B2B"),
    label: str = Form(""),
    user=Depends(get_current_user),
):
    colour = _clean_hex(hex)
    if style not in FRAME_STYLES:
        raise HTTPException(422, f"Frame style must be one of: {', '.join(FRAME_STYLES)}")
    result = await _render(glasses_preview, await _read_photo(photo), style, colour)
    await run_in_threadpool(activity_store.save_tryon, user["user_id"], "glasses", _clean_label(label, f"{style} frames"), colour, style)
    return result


@router.post("/clothes", response_class=Response, responses=PNG)
async def clothes(
    photo: UploadFile = File(...),
    hex: str = Form(...),
    label: str = Form(""),
    user=Depends(get_current_user),
):
    colour = _clean_hex(hex)
    result = await _render(clothes_preview, await _read_photo(photo), colour)
    await run_in_threadpool(activity_store.save_tryon, user["user_id"], "clothes", _clean_label(label, f"Colour {colour}"), colour)
    return result
