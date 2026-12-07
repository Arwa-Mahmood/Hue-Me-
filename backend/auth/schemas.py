from typing import Annotated
from pydantic import AfterValidator, BaseModel, EmailStr, Field
from auth.security import MAX_PASSWORD_BYTES

def _fits_bcrypt(p: str) -> str:
    if len(p.encode()) > MAX_PASSWORD_BYTES:
        raise ValueError(f"Password is too long (up to {MAX_PASSWORD_BYTES} characters, fewer with emoji)")
    return p

NewPassword = Annotated[str, Field(min_length=8), AfterValidator(_fits_bcrypt)]

class SignupIn(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    email: EmailStr
    phone_number: str | None = Field(default=None, pattern=r"^[0-9]{11}$")
    password: NewPassword

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ForgotIn(BaseModel):
    email: EmailStr

class ResetIn(BaseModel):
    email: EmailStr
    otp: str
    new_password: NewPassword

class TokenOut(BaseModel):
    access_token: str
    role: str
    token_type: str = "bearer"

class UserOut(BaseModel):
    email: EmailStr
    role: str
    name: str | None = None
    phone_number: str | None = None

    class Config:
        from_attributes = True

class VerifyIn(BaseModel):
    email: EmailStr
    otp: str

class DeleteAccountIn(BaseModel):
    password: str
