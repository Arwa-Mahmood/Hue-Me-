"""Wardrobe (US14): browse the clothing catalogue and build a personal wardrobe."""
import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator

from auth.deps import get_current_user
from wardrobe import store

router = APIRouter(prefix="/wardrobe", tags=["wardrobe"])

HEX = re.compile(r"^#?([0-9a-fA-F]{6})$")


def _clean_hex(v: str) -> str:
    m = HEX.match(v.strip())
    if not m:
        raise ValueError("Enter a 6-digit hex code like #8B3A3A")
    return "#" + m.group(1).upper()


class Colour(BaseModel):
    name: str
    hex: str


class CatalogueProduct(BaseModel):
    product_id: int
    brand: str
    name: str
    category: str
    product_type: str | None = None
    buy_link: str | None = None
    colours: list[Colour]


class WardrobeItemIn(BaseModel):
    # From the catalogue: send product_id + the colour picked.
    # The user's own piece: leave product_id out and send name + category + colour.
    product_id: int | None = None
    name: str | None = Field(None, max_length=120)
    category: str | None = Field(None, max_length=40)
    colour_name: str | None = Field(None, max_length=60)
    colour_hex: str

    @field_validator("colour_hex")
    @classmethod
    def check_hex(cls, v):
        return _clean_hex(v)

    @model_validator(mode="after")
    def need_name_for_own_items(self):
        if self.product_id is None and not (self.name and self.category):
            raise ValueError("Give the item a name and category")
        return self


class WardrobeItemOut(BaseModel):
    item_id: int
    product_id: int | None
    name: str
    category: str
    colour_name: str | None
    colour_hex: str
    added_at: datetime


@router.get("/catalogue", response_model=list[CatalogueProduct])
def catalogue(category: str | None = None, user=Depends(get_current_user)):
    return store.get_catalogue(category)


@router.get("/categories", response_model=list[str])
def categories(user=Depends(get_current_user)):
    return list(store.CLOTHING_CATEGORIES)


@router.get("", response_model=list[WardrobeItemOut])
def my_wardrobe(user=Depends(get_current_user)):
    return store.list_items(user["user_id"])


@router.post("", response_model=WardrobeItemOut, status_code=201)
def add_to_wardrobe(data: WardrobeItemIn, user=Depends(get_current_user)):
    item = data.model_dump()
    if data.product_id is not None:
        product = store.get_product(data.product_id)
        if not product:
            raise HTTPException(404, "That product no longer exists")
        # name and category always come from the catalogue for catalogue items
        item["name"] = product["name"]
        item["category"] = product["category"]
    return store.add_item(user["user_id"], item)


@router.delete("/{item_id}", status_code=204)
def remove_from_wardrobe(item_id: int, user=Depends(get_current_user)):
    if not store.delete_item(user["user_id"], item_id):
        raise HTTPException(404, "Item not found in your wardrobe")
