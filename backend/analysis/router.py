"""Arwa – Sprint 2 API: photo analysis, tone correction, ΔE product matching,
time/season recommendations and 'Why this?' reasons.

All the colour logic lives in cv/ (pure Python, unit tested); this file only
handles HTTP, auth and the database.
"""
import re
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from pydantic import BaseModel, field_validator

from auth.deps import get_current_user
from cv.color import analyse_hex, correct_analysis, hue_angle
from cv import explain, glasses, matching, photo
from cv.recommend import build_all, build_recommendations
from profiles import store as profile_store
from analysis import store
from history import store as history_store

router = APIRouter(tags=["analysis"])

Undertone = Literal["warm", "cool", "neutral", "olive"]
Depth = Literal["light", "tan", "deep"]
Weather = Literal["spring", "summer", "autumn", "winter"]
TimeOfDay = Literal["day", "night"]
Category = Literal["foundation", "concealer", "lipstick", "blush"]
FaceShape = Literal["oval", "round", "square", "heart", "oblong", "diamond"]
HEX = re.compile(r"^#?([0-9a-fA-F]{6})$")

PHOTO_STATUS = {"model_missing": 503, "too_large": 413, "invalid_image": 400}


# ---------- helpers ----------
def _with_summary(a):
    a = dict(a)
    a["hue_angle"] = round(hue_angle(a["lab"]), 1)
    a.setdefault("corrected", False)
    a.setdefault("detected_undertone", a["undertone"])
    a.setdefault("detected_depth", a["depth"])
    a.setdefault("detected_season", a["season"])
    a["summary"] = explain.season_summary(a)
    return a


def _current_analysis(user):
    """The user's analysis from their saved profile, with any correction applied."""
    p = profile_store.get_profile(user["user_id"])
    if not p:
        raise HTTPException(404, "No skin analysis yet. Upload a selfie or enter your skin hex first.")
    base = analyse_hex(p["skin_hex"])
    a = correct_analysis(base, undertone=p["undertone"], depth=p["depth"])
    a["skin_hex"] = p["skin_hex"]
    return _with_summary(a)


def _save_to_profile(user, a, source):
    """New analysis replaces the profile's tone; the user's favourite colours are kept.
    Also recorded in the analysis history (US18)."""
    old = profile_store.get_profile(user["user_id"])
    profile_store.save_profile(user["user_id"], {
        "skin_hex": a["skin_hex"],
        "undertone": a["undertone"],
        "detected_undertone": a["undertone"],
        "depth": a["depth"],
        "season": a["season"],
        "confidence": a["confidence"],
        "saved_colours": (old or {}).get("saved_colours") or [],
    })
    store.set_corrected(user["user_id"], False)
    history_store.save_analysis(user["user_id"], a, source=source)


# ---------- 1. Photo analysis (US6 / FR6) ----------
@router.post("/analysis/photo")
def analyse_selfie(file: UploadFile = File(...), save: bool = True,
                   user=Depends(get_current_user)):
    data = file.file.read(photo.MAX_BYTES + 1)     # read into memory only
    try:
        a = photo.analyse_photo(data)
    except photo.PhotoError as e:
        raise HTTPException(PHOTO_STATUS.get(e.code, 422), str(e))
    finally:
        del data
    if save:
        _save_to_profile(user, a, "photo")
        store.set_face_shape(user["user_id"], a["face_shape"])
    return _with_summary(a)


# ---------- FR7: hex entry (same output as the photo) ----------
class HexIn(BaseModel):
    hex: str
    save: bool = False

    @field_validator("hex")
    @classmethod
    def check_hex(cls, v):
        m = HEX.match(v.strip())
        if not m:
            raise ValueError("Enter a 6-digit hex code like #E0AC69")
        return "#" + m.group(1).upper()


@router.post("/analysis/hex")
def analyse_hex_code(body: HexIn, user=Depends(get_current_user)):
    a = {**analyse_hex(body.hex), "skin_hex": body.hex}
    if body.save:
        _save_to_profile(user, a, "hex")
    return _with_summary(a)


# ---------- 2. Correct tone (US10 / FR9) ----------
class CorrectIn(BaseModel):
    undertone: Undertone | None = None
    depth: Depth | None = None
    reset: bool = False      # true = go back to what was detected


@router.post("/analysis/correct")
def correct_tone(body: CorrectIn, user=Depends(get_current_user)):
    p = profile_store.get_profile(user["user_id"])
    if not p:
        raise HTTPException(404, "No skin analysis yet. Upload a selfie or enter your skin hex first.")
    if not body.reset and body.undertone is None and body.depth is None:
        raise HTTPException(400, "Choose an undertone or depth to correct.")
    base = analyse_hex(p["skin_hex"])
    if body.reset:
        a = correct_analysis(base)
    else:
        a = correct_analysis(base,
                             undertone=body.undertone or p["undertone"],
                             depth=body.depth or p["depth"])
    store.save_correction(user["user_id"], a["undertone"], a["depth"], a["season"])
    if not a["corrected"]:
        store.set_corrected(user["user_id"], False)
    a["skin_hex"] = p["skin_hex"]
    out = _with_summary(a)
    # palette recalculated straight away so the page can refresh in one call
    out["recommendations"] = build_recommendations(a)
    return out


@router.get("/analysis/me")
def my_analysis(user=Depends(get_current_user)):
    a = _current_analysis(user)
    a["face_shape"] = store.get_face_shape(user["user_id"])
    return a


# ---------- 4 + 5. Time/season recommendations with 'Why this?' ----------
@router.get("/recommendations")
def recommendations(
    hour: int | None = Query(None, ge=0, le=23, description="User's local hour (browser)"),
    month: int | None = Query(None, ge=1, le=12, description="User's local month (browser)"),
    time: TimeOfDay | None = Query(None, description="Choose: day / night"),
    weather: Weather | None = Query(None, description="Choose: spring / summer / autumn / winter"),
    hemisphere: Literal["north", "south"] = "north",
    user=Depends(get_current_user),
):
    """One view: right now (hour + month from the browser) or a chosen time + season."""
    a = _current_analysis(user)
    return build_recommendations(a, hour=hour, month=month, weather=weather, time=time,
                                 hemisphere=hemisphere)


@router.get("/recommendations/all")
def all_recommendations(
    hour: int | None = Query(None, ge=0, le=23),
    month: int | None = Query(None, ge=1, le=12),
    hemisphere: Literal["north", "south"] = "north",
    user=Depends(get_current_user),
):
    """General palette + right now + all 8 day/night x season views in one response,
    so the page can switch between them without waiting."""
    return build_all(_current_analysis(user), hour=hour, month=month, hemisphere=hemisphere)


# ---------- 3. Product ΔE matching (US11, US12, US13) ----------
@router.get("/match")
def match_everything(limit: int = Query(10, ge=1, le=50),
                     threshold: float = Query(matching.CLOSE_MATCH, gt=0, le=20),
                     user=Depends(get_current_user)):
    """Foundation, concealer, lipstick and blush together (one shade query), so every tab
    on the makeup page is ready at once."""
    a = _current_analysis(user)
    out = matching.match_all(a, store.get_all_shades(), limit=limit, threshold=threshold)
    for r in out.values():
        r["season"], r["skin_hex"] = a["season"], a["skin_hex"]
    return out


@router.get("/match/{category}")
def match(category: Category,
          limit: int = Query(10, ge=1, le=50),
          threshold: float = Query(matching.CLOSE_MATCH, gt=0, le=20),
          user=Depends(get_current_user)):
    a = _current_analysis(user)
    shades = store.get_shades(category)
    out = matching.match_products(category, a, shades, limit=limit, threshold=threshold)
    out["season"], out["skin_hex"] = a["season"], a["skin_hex"]
    if not shades:
        out["message"] = f"No {category} products in the catalogue yet."
    return out


# ---------- Glasses (FR11) ----------
class FaceShapeIn(BaseModel):
    face_shape: FaceShape


@router.post("/analysis/face-shape")
def pick_face_shape(body: FaceShapeIn, user=Depends(get_current_user)):
    """User picks their face shape by hand (hex users, or the detected one looks wrong)."""
    a = _current_analysis(user)
    store.set_face_shape(user["user_id"], body.face_shape)
    return {**glasses.recommend_glasses(body.face_shape, a["season"]), "needs_face_shape": False}


@router.get("/glasses")
def glasses_recs(face_shape: FaceShape | None = None, user=Depends(get_current_user)):
    """Frames for the saved face shape (or ?face_shape= to preview another one)."""
    a = _current_analysis(user)
    shape = face_shape or store.get_face_shape(user["user_id"])
    if not shape:
        return {"face_shape": None, "needs_face_shape": True, "options": list(glasses.FACE_SHAPES),
                "colours": glasses.frame_colours(a["season"]),
                "message": "We find your face shape from a selfie. You entered a shade instead "
                           "(or the photo was analysed before glasses were added), so pick your "
                           "face shape to see frame styles."}
    return {**glasses.recommend_glasses(shape, a["season"]), "needs_face_shape": False}


# ---------- One past analysis (History) ----------
@router.get("/history/{history_id}/results")
def past_results(history_id: int, limit: int = Query(5, ge=1, le=20), user=Depends(get_current_user)):
    """The colours and products for one past analysis: what to wear and avoid, makeup matches
    and frame colours. Colours depend only on that analysis's shade and tone, so they are the
    same as on the day; products are ranked from today's catalogue."""
    entry = history_store.get_entry(user["user_id"], history_id)
    if not entry:
        raise HTTPException(404, "Analysis not found")
    base = analyse_hex(entry["skin_hex"])
    depth = entry["depth"] if entry["depth"] in ("light", "tan", "deep") else None
    try:
        a = correct_analysis(base, undertone=entry["undertone"], depth=depth)
    except ValueError:
        a = base
    a["skin_hex"] = entry["skin_hex"]
    a = _with_summary(a)
    recs = build_all(a)
    matches = matching.match_all(a, store.get_all_shades(), limit=limit)
    return {
        "season": a["season"],
        "summary": a["summary"],
        "wear": recs["palette"]["wear"],
        "wear_note": recs["wear_note"],
        "avoid": recs["avoid"],
        "matches": matches,
        "frame_colours": glasses.frame_colours(a["season"]),
    }
