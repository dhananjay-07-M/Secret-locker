from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class SetupRequest(BaseModel):
    pin: str = Field(..., min_length=4, max_length=128)
    vault_name: str = Field(default="My Secret Vault", min_length=1, max_length=60)


class LoginRequest(BaseModel):
    pin: str = Field(..., min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_pin: str = Field(..., min_length=1, max_length=128)
    new_pin: str = Field(..., min_length=4, max_length=128)


class RecoverRequest(BaseModel):
    recovery_key: str = Field(..., min_length=8, max_length=64)
    new_pin: str = Field(..., min_length=4, max_length=128)


class VerifyPinRequest(BaseModel):
    pin: str = Field(..., min_length=1, max_length=128)


class SettingsUpdateRequest(BaseModel):
    vault_name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    session_timeout_minutes: Optional[int] = Field(default=None, ge=1, le=1440)
    theme: Optional[str] = Field(default=None, pattern="^(dark|light)$")
    lock_on_tab_hide: Optional[bool] = None


class FileUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    entry_date: Optional[str] = None
    category_id: Optional[str] = None
    description: Optional[str] = Field(default=None, max_length=2000)
    notes: Optional[str] = Field(default=None, max_length=10000)
    tags: Optional[List[str]] = None
    is_favorite: Optional[bool] = None
    is_pinned: Optional[bool] = None


class CategoryCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    color: str = Field(default="#6366F1", max_length=20)
    icon: str = Field(default="Folder", max_length=40)
    description: str = Field(default="", max_length=250)


class CategoryUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    color: Optional[str] = Field(default=None, max_length=20)
    icon: Optional[str] = Field(default=None, max_length=40)
    description: Optional[str] = Field(default=None, max_length=250)


class NoteCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=150)
    content: str = Field(default="", max_length=50000)
    entry_date: str = Field(..., min_length=10, max_length=10)
    is_pinned: bool = False
    color: str = Field(default="#6366F1", max_length=20)


class NoteUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=150)
    content: Optional[str] = Field(default=None, max_length=50000)
    entry_date: Optional[str] = Field(default=None, min_length=10, max_length=10)
    is_pinned: Optional[bool] = None
    color: Optional[str] = Field(default=None, max_length=20)


def serialize_doc(doc: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if doc is None:
        return None
    out: Dict[str, Any] = {}
    for k, v in doc.items():
        if k == "_id":
            out["id"] = str(v)
        else:
            out[k] = v
    return out
