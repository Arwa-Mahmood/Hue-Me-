import bcrypt, hashlib, jwt, os
from datetime import datetime, timedelta

SECRET = os.getenv("JWT_SECRET")
MAX_PASSWORD_BYTES = 72  # bcrypt can't take more

def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()

def verify_password(p: str, h: str) -> bool:
    raw = p.encode()
    return len(raw) <= MAX_PASSWORD_BYTES and bcrypt.checkpw(raw, h.encode())

def password_stamp(user) -> str:
    """Changes whenever the password does, so a reset (or a deleted account) ends old logins."""
    return hashlib.sha256(user["password_hash"].encode()).hexdigest()[:16]

def create_token(user) -> str:
    payload = {"sub": user["email"], "role": user["role"], "pwd": password_stamp(user),
               "exp": datetime.utcnow() + timedelta(hours=12)}
    return jwt.encode(payload, SECRET, algorithm="HS256")

def decode_token(token: str) -> dict:
    return jwt.decode(token, SECRET, algorithms=["HS256"])