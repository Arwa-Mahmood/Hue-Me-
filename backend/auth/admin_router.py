from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from auth.deps import require_admin
from auth import store

router = APIRouter(prefix="/admin", tags=["admin-users"])


class ActiveIn(BaseModel):
    is_active: bool


def _target(user_id: int):
    t = store.get_user_by_id(user_id)
    if not t:
        raise HTTPException(404, "User not found")
    if t["role"] == "admin":
        raise HTTPException(400, "Cannot modify an admin account")
    return t


@router.get("/users")
def list_users(admin=Depends(require_admin)):
    return store.list_users()


@router.patch("/users/{user_id}/active")
def set_active(user_id: int, data: ActiveIn, admin=Depends(require_admin)):
    _target(user_id)
    store.set_active(user_id, data.is_active)
    return {"message": "User activated" if data.is_active else "User deactivated"}


@router.delete("/users/{user_id}")
def delete_user(user_id: int, admin=Depends(require_admin)):
    t = _target(user_id)
    store.delete_user(user_id, t["email"])
    return {"message": "User deleted"}