"""Makeup and glasses preferences, shown and edited on the profile page."""
import re
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator

from auth.deps import get_current_user
from preferences import store

router = APIRouter(prefix="/preferences", tags=["preferences"])

HEX = re.compile(r"^#?([0-9a-fA-F]{6})$")

MakeupCategory = Literal["Foundation", "Concealer", "Lipstick", "Blush"]
FrameStyle = Literal["round", "square", "rectangle", "cat-eye", "aviator", "oval", "rimless"]


class NamedColour(BaseModel):
    name: str = Field(max_length=60)
    hex: str

    @field_validator("hex")
    @classmethod
    def check_hex(cls, v):
        m = HEX.match(v.strip())
        if not m:
            raise ValueError("Enter a 6-digit hex code like #B5485D")
        return "#" + m.group(1).upper()


class Preferences(BaseModel):
    # makeup
    makeup_style: Literal["natural", "everyday", "glam", "bold"] = "natural"
    finish: Literal["matte", "satin", "dewy"] = "satin"
    coverage: Literal["light", "medium", "full"] = "medium"
    interested_in: list[MakeupCategory] = []
    favourite_lip_colours: list[NamedColour] = Field(default_factory=list, max_length=12)
    # glasses
    wears_glasses: bool = False
    face_shape: Literal["oval", "round", "square", "heart", "diamond", "oblong"] | None = None
    frame_styles: list[FrameStyle] = []
    frame_colours: list[NamedColour] = Field(default_factory=list, max_length=12)


@router.get("", response_model=Preferences)
def get_preferences(user=Depends(get_current_user)):
    # Users who never saved any get the defaults
    return store.get_preferences(user["user_id"]) or Preferences()


@router.put("", response_model=Preferences)
def save_preferences(data: Preferences, user=Depends(get_current_user)):
    return store.save_preferences(user["user_id"], data.model_dump())
