from pydantic import BaseModel, EmailStr, Field

class SignupIn(BaseModel):
    name: str | None = Field(default=None, max_length=100)
    email: EmailStr
    phone_number: str | None = Field(default=None, pattern=r"^[0-9]{11}$")
    password: str = Field(min_length=8)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class ForgotIn(BaseModel):
    email: EmailStr

class ResetIn(BaseModel):
    email: EmailStr
    otp: str
    new_password: str = Field(min_length=8)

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

