"""Saved outfits (Outfit Builder) and try-on history, per account.

    GET    /outfits            the user's saved outfits, newest first
    POST   /outfits            save one: {"pieces": [{key, name, colour_name, hex, slot}, ...]}
    DELETE /outfits/{id}
    GET    /tryons             what the user has tried on, newest first (photos are never stored)
    DELETE /tryons/{id}

Try-ons are recorded by the /preview endpoints after each successful preview.
"""
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from auth.deps import get_current_user
from activity import store

router = APIRouter(tags=["activity"])

Slot = Literal["top", "bottom", "dress", "outerwear", "accessory"]


class Piece(BaseModel):
    key: str = Field(max_length=120)
    name: str = Field(max_length=120)
    colour_name: str | None = Field(None, max_length=60)
    hex: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    slot: Slot


class OutfitIn(BaseModel):
    pieces: list[Piece] = Field(min_length=1, max_length=8)


class Outfit(BaseModel):
    outfit_id: int
    pieces: list[Piece]
    created_at: datetime


class TryOn(BaseModel):
    tryon_id: int
    kind: str
    label: str
    hex: str
    style: str | None
    created_at: datetime


@router.get("/outfits", response_model=list[Outfit])
def my_outfits(limit: int = Query(50, ge=1, le=200), user=Depends(get_current_user)):
    return store.list_outfits(user["user_id"], limit)


@router.post("/outfits", response_model=Outfit, status_code=201)
def save_outfit(body: OutfitIn, user=Depends(get_current_user)):
    return store.save_outfit(user["user_id"], [p.model_dump() for p in body.pieces])


@router.delete("/outfits/{outfit_id}", status_code=204)
def delete_outfit(outfit_id: int, user=Depends(get_current_user)):
    if not store.delete_outfit(user["user_id"], outfit_id):
        raise HTTPException(404, "Outfit not found")


@router.get("/tryons", response_model=list[TryOn])
def my_tryons(limit: int = Query(50, ge=1, le=200), user=Depends(get_current_user)):
    return store.list_tryons(user["user_id"], limit)


@router.delete("/tryons/{tryon_id}", status_code=204)
def delete_tryon(tryon_id: int, user=Depends(get_current_user)):
    if not store.delete_tryon(user["user_id"], tryon_id):
        raise HTTPException(404, "Try-on not found")
