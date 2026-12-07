from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional
from fastapi import Depends, Header, HTTPException, Query, status
from pymongo.database import Database
from .config import settings
from .database import get_db
from .security import hash_token, verify_preview_token


DEFAULT_CATEGORIES = [
    {"name": "Personal Documents", "slug": "personal-documents", "icon": "FileText", "color": "#6366F1", "description": "IDs, passports, personal letters & records"},
    {"name": "Education", "slug": "education", "icon": "GraduationCap", "color": "#8B5CF6", "description": "Degrees, transcripts, study notes & coursework"},
    {"name": "Certificates", "slug": "certificates", "icon": "Award", "color": "#F59E0B", "description": "Awards, licenses, certifications & achievements"},
    {"name": "Projects", "slug": "projects", "icon": "FolderKanban", "color": "#3B82F6", "description": "Work, research, code & creative projects"},
    {"name": "Memories", "slug": "memories", "icon": "Heart", "color": "#EC4899", "description": "Personal milestones, keepsakes & diary entries"},
    {"name": "Photos", "slug": "photos", "icon": "Image", "color": "#06B6D4", "description": "Private photographs, scans & snapshots"},
    {"name": "Videos", "slug": "videos", "icon": "Video", "color": "#EF4444", "description": "Personal recordings, clips & video memories"},
    {"name": "Financial Documents", "slug": "financial-documents", "icon": "Landmark", "color": "#10B981", "description": "Statements, tax filings, receipts & contracts"},
    {"name": "Important Files", "slug": "important-files", "icon": "ShieldAlert", "color": "#A855F7", "description": "Critical documents requiring priority protection"},
    {"name": "Others", "slug": "others", "icon": "Archive", "color": "#64748B", "description": "Miscellaneous archives and general files"},
]


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def ensure_default_categories(db: Database, user_id: str) -> None:
    """Create the 10 default folders if they do not exist for this user."""
    now = utcnow()
    for idx, cat in enumerate(DEFAULT_CATEGORIES):
        existing = db.categories.find_one({"user_id": user_id, "slug": cat["slug"]})
        if not existing:
            db.categories.insert_one(
                {
                    "user_id": user_id,
                    "name": cat["name"],
                    "slug": cat["slug"],
                    "icon": cat["icon"],
                    "color": cat["color"],
                    "description": cat["description"],
                    "is_default": True,
                    "order": idx,
                    "created_at": now,
                }
            )


def log_audit(
    db: Database, user_id: str, action: str, details: Optional[Dict[str, Any]] = None
) -> None:
    db.audit_logs.insert_one(
        {
            "user_id": user_id,
            "action": action,
            "details": details or {},
            "created_at": utcnow(),
        }
    )


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    return parts[1].strip() or None


def _validate_session_doc(db: Database, session: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not session or session.get("revoked"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or revoked. Please unlock your vault again.",
        )

    user = db.users.find_one({"vault_id": session["user_id"]})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Vault user not found.",
        )

    timeout_minutes = int(
        user.get("settings", {}).get(
            "session_timeout_minutes", settings.session_timeout_minutes
        )
    )
    now = utcnow()
    last_active = ensure_utc(session["last_activity_at"])
    if now - last_active > timedelta(minutes=timeout_minutes):
        db.sessions.update_one(
            {"_id": session["_id"]},
            {"$set": {"revoked": True, "revoked_reason": "inactivity_timeout"}},
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Vault locked due to inactivity timeout.",
        )

    # Slide activity window
    db.sessions.update_one(
        {"_id": session["_id"]},
        {"$set": {"last_activity_at": now}},
    )
    return {
        "user": user,
        "session": session,
        "user_id": user["vault_id"],
        "timeout_minutes": timeout_minutes,
    }


def get_current_auth(
    authorization: Optional[str] = Header(default=None),
    db: Database = Depends(get_db),
) -> Dict[str, Any]:
    token = _extract_bearer_token(authorization)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to access SECRET VAULT.",
        )
    token_hash = hash_token(token)
    session = db.sessions.find_one({"token_hash": token_hash})
    ctx = _validate_session_doc(db, session)
    ctx["token_hash"] = token_hash
    return ctx


def get_file_content_auth(
    file_id: str,
    authorization: Optional[str] = Header(default=None),
    preview_token: Optional[str] = Query(default=None),
    db: Database = Depends(get_db),
) -> Dict[str, Any]:
    """
    Authenticate file streaming either via Authorization Bearer header OR
    a short-lived HMAC-signed preview_token tied to an active, non-revoked session.
    """
    bearer = _extract_bearer_token(authorization)
    if bearer:
        token_hash = hash_token(bearer)
        session = db.sessions.find_one({"token_hash": token_hash})
        ctx = _validate_session_doc(db, session)
        ctx["token_hash"] = token_hash
        return ctx

    if preview_token:
        payload = verify_preview_token(preview_token, file_id)
        if not payload:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired preview token.",
            )
        sid_prefix = payload.get("sid", "")
        session = db.sessions.find_one(
            {"token_hash": {"$regex": f"^{sid_prefix}"}, "revoked": {"$ne": True}}
        )
        ctx = _validate_session_doc(db, session)
        ctx["token_hash"] = session["token_hash"]
        return ctx

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required.",
    )
