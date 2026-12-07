import secrets
from datetime import datetime, timedelta

from fastapi import HTTPException

from auth.security import hash_password, verify_password
from auth import store

# Wrong guesses allowed per email. Asking for a new code doesn't reset the count, or someone
# could keep guessing forever by requesting codes; it resets after LOCK_FOR or a correct code.
MAX_TRIES = 10
LOCK_FOR = timedelta(hours=1)

def create_otp(email, purpose="reset") -> str:
    code = f"{secrets.randbelow(10**6):06d}"
    now = datetime.utcnow()
    store.save_otp(f"{purpose}:{email}", hash_password(code), now + timedelta(minutes=10),
                   now, now - LOCK_FOR)
    return code

def check_otp(email, code, purpose="reset") -> bool:
    key = f"{purpose}:{email}"
    row = store.get_otp(key)
    if not row or row["expires_at"] < datetime.utcnow():
        return False
    # Count the try before checking it, so guesses sent at the same time all count
    code_hash = store.use_otp_try(key, MAX_TRIES)
    if not code_hash:
        raise HTTPException(429, "Too many wrong codes. Wait an hour, then ask for a new code.")
    if not verify_password(code, code_hash):
        return False
    return store.delete_otp(key, code_hash)  # False if the code was used a moment ago
