"""Accessibility settings (US19): text size, day/night theme, colour-blind mode, high contrast.

Saved per user so they follow the user to any device. The frontend applies them to every page.
"""
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator

from accessibility import store
from auth.deps import get_current_user

router = APIRouter(prefix="/accessibility", tags=["accessibility"])

FONT_SCALE_MIN, FONT_SCALE_MAX, FONT_SCALE_STEP = 80, 150, 10


class AccessibilitySettings(BaseModel):
    font_scale: int = Field(100, ge=FONT_SCALE_MIN, le=FONT_SCALE_MAX)  # % of normal text size
    theme: Literal["day", "night"] = "day"
    colour_vision: Literal["none", "protanopia", "deuteranopia", "tritanopia"] = "none"
    high_contrast: bool = False

    @field_validator("font_scale")
    @classmethod
    def check_step(cls, v):
        if v % FONT_SCALE_STEP:
            raise ValueError(f"Text size must be a multiple of {FONT_SCALE_STEP}%")
        return v


@router.get("", response_model=AccessibilitySettings)
def get_settings(user=Depends(get_current_user)):
    # Users who never changed anything get the defaults
    return store.get_settings(user["user_id"]) or AccessibilitySettings()


@router.put("", response_model=AccessibilitySettings)
def save_settings(data: AccessibilitySettings, user=Depends(get_current_user)):
    return store.save_settings(user["user_id"], data.model_dump())
