from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer
from auth.security import decode_token, password_stamp
from auth import store

bearer = HTTPBearer()

def get_current_user(creds=Depends(bearer)):
    try:
        data = decode_token(creds.credentials)
    except Exception:
        raise HTTPException(401, "Invalid or expired token")
    user = store.get_user(data["sub"])
    if not user:
        raise HTTPException(401, "User not found")
    if data.get("pwd") != password_stamp(user):
        raise HTTPException(401, "Please log in again")
    if user.get("is_active") is False:
        raise HTTPException(403, "Account deactivated")
    return user

def require_admin(user=Depends(get_current_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Admin only")
    return user