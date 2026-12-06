"""Analysis history (US18): a list of the user's past analyses, and one analysis in full."""
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from auth.deps import get_current_user
from history import store

router = APIRouter(prefix="/history", tags=["history"])


class HistoryItem(BaseModel):
    history_id: int
    source: str            # 'hex' or 'photo'
    skin_hex: str
    undertone: str
    season: str
    confidence: float | None
    created_at: datetime


class HistoryDetail(HistoryItem):
    detected_undertone: str | None
    depth: str | None
    lab_l: float | None
    lab_a: float | None
    lab_b: float | None
    ita: float | None
    details: dict


@router.get("", response_model=list[HistoryItem])
def my_history(limit: int = Query(50, ge=1, le=200), user=Depends(get_current_user)):
    return store.list_history(user["user_id"], limit)


@router.get("/{history_id}", response_model=HistoryDetail)
def one_analysis(history_id: int, user=Depends(get_current_user)):
    entry = store.get_entry(user["user_id"], history_id)
    if not entry:
        raise HTTPException(404, "Analysis not found")
    return entry


@router.delete("/{history_id}", status_code=204)
def delete_analysis(history_id: int, user=Depends(get_current_user)):
    if not store.delete_entry(user["user_id"], history_id):
        raise HTTPException(404, "Analysis not found")
