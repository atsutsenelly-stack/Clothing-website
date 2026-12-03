import re
from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

_NAME_RE = re.compile(r"^[^\x00-\x1f<>]{1,80}$")
_PHONE_RE = re.compile(r"^\+?[0-9 ()-]{7,20}$")

# A small deny-list of extremely common passwords (complements the length rule).
_COMMON = {"password", "password1", "12345678", "123456789", "qwerty123", "iloveyou", "nellora", "11111111"}


def validate_password_strength(pw: str) -> str:
    if len(pw) < 10:
        raise ValueError("Password must be at least 10 characters long.")
    if len(pw) > 128:
        raise ValueError("Password must be at most 128 characters long.")
    if pw.lower() in _COMMON:
        raise ValueError("This password is too common. Please choose another.")
    if not (re.search(r"[A-Za-z]", pw) and re.search(r"[0-9\W_]", pw)):
        raise ValueError("Use a mix of letters and numbers or symbols.")
    return pw


def _clean_name(v: str) -> str:
    v = " ".join(v.split())
    if not _NAME_RE.fullmatch(v):
        raise ValueError("Please enter a valid name.")
    return v


def _clean_phone(v: str | None) -> str | None:
    if v is None or v.strip() == "":
        return None
    v = v.strip()
    if not _PHONE_RE.fullmatch(v):
        raise ValueError("Please enter a valid phone number.")
    return v


class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    first_name: str
    last_name: str
    phone: str | None = None
    marketing_opt_in: bool = False

    @field_validator("password")
    @classmethod
    def _pw(cls, v):
        return validate_password_strength(v)

    @field_validator("first_name", "last_name")
    @classmethod
    def _names(cls, v):
        return _clean_name(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return _clean_phone(v)


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)


class RefreshIn(BaseModel):
    refresh_token: str | None = Field(default=None, max_length=200)


class EmailIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str = Field(min_length=10, max_length=200)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _pw(cls, v):
        return validate_password_strength(v)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str

    @field_validator("new_password")
    @classmethod
    def _pw(cls, v):
        return validate_password_strength(v)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: str
    first_name: str
    last_name: str
    phone: str | None
    role: str = Field(validation_alias="role_name")
    email_verified: bool
    marketing_opt_in: bool
    created_at: datetime


class UpdateProfileIn(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    phone: str | None = None
    marketing_opt_in: bool | None = None

    @field_validator("first_name", "last_name")
    @classmethod
    def _names(cls, v):
        return None if v is None else _clean_name(v)

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        return _clean_phone(v)


class AuthOut(BaseModel):
    user: UserOut
    # Only populated for the mobile app (X-Client-Type: mobile); browsers use httpOnly cookies.
    access_token: str | None = None
    refresh_token: str | None = None
    token_type: str = "bearer"  # noqa: S105 - OAuth token type name, not a secret


class MessageOut(BaseModel):
    message: str


class AddressIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    phone: str
    line1: str = Field(min_length=2, max_length=200)
    line2: str | None = Field(default=None, max_length=200)
    city: str = Field(min_length=2, max_length=100)
    region: str = Field(min_length=2, max_length=100)
    digital_address: str | None = Field(default=None, max_length=20, pattern=r"^[A-Za-z]{2}-?\d{3,4}-?\d{3,4}$")
    is_default: bool = False

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        p = _clean_phone(v)
        if p is None:
            raise ValueError("Phone number is required.")
        return p

    @field_validator("full_name", "line1", "line2", "city", "region")
    @classmethod
    def _no_ctrl(cls, v):
        if v is not None and re.search(r"[\x00-\x1f<>]", v):
            raise ValueError("Contains invalid characters.")
        return v.strip() if v else v


class AddressOut(AddressIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    phone: str  # type: ignore[assignment]
