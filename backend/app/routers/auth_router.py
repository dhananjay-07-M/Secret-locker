from datetime import timedelta
import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pymongo.database import Database
from ..auth import ensure_default_categories, ensure_utc, get_current_auth, log_audit, utcnow
from ..config import settings
from ..database import get_db
from ..models import (
    ChangePasswordRequest,
    LoginRequest,
    RecoverRequest,
    SettingsUpdateRequest,
    SetupRequest,
    VerifyPinRequest,
)
from ..security import (
    generate_recovery_key,
    generate_session_token,
    hash_secret,
    hash_token,
    normalize_recovery_key,
    verify_secret,
)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _public_user_profile(user: dict) -> dict:
    user_settings = user.get("settings", {})
    return {
        "vault_id": user["vault_id"],
        "vault_name": user_settings.get("vault_name", "SECRET VAULT"),
        "session_timeout_minutes": user_settings.get(
            "session_timeout_minutes", settings.session_timeout_minutes
        ),
        "theme": user_settings.get("theme", "dark"),
        "lock_on_tab_hide": user_settings.get("lock_on_tab_hide", False),
        "created_at": user["created_at"].isoformat() if user.get("created_at") else None,
        "last_login_at": user["last_login_at"].isoformat() if user.get("last_login_at") else None,
    }


def _create_session(db: Database, user_id: str, request: Request) -> str:
    raw_token = generate_session_token()
    now = utcnow()
    db.sessions.insert_one(
        {
            "user_id": user_id,
            "token_hash": hash_token(raw_token),
            "created_at": now,
            "last_activity_at": now,
            "revoked": False,
            "user_agent": (request.headers.get("user-agent") or "")[:200],
        }
    )
    return raw_token


@router.get("/status")
def auth_status(db: Database = Depends(get_db)):
    user = db.users.find_one({})
    if not user:
        return {
            "initialized": False,
            "vault_name": "SECRET VAULT",
            "locked": False,
            "retry_after_seconds": 0,
        }

    now = utcnow()
    locked_until = user.get("locked_until")
    retry_after = 0
    if locked_until:
        lu = ensure_utc(locked_until)
        if lu > now:
            retry_after = int((lu - now).total_seconds()) + 1

    return {
        "initialized": True,
        "vault_name": user.get("settings", {}).get("vault_name", "SECRET VAULT"),
        "locked": retry_after > 0,
        "retry_after_seconds": retry_after,
    }


@router.post("/setup", status_code=status.HTTP_201_CREATED)
def setup_vault(payload: SetupRequest, request: Request, db: Database = Depends(get_db)):
    if db.users.find_one({}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Vault is already initialized. Please unlock with your secret code.",
        )

    pin_clean = payload.pin.strip()
    if len(pin_clean) < 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Secret PIN/password must be at least 4 characters.",
        )

    vault_id = str(uuid.uuid4())
    recovery_key = generate_recovery_key()
    now = utcnow()

    user_doc = {
        "vault_id": vault_id,
        "pin_hash": hash_secret(pin_clean),
        "recovery_hash": hash_secret(recovery_key),
        "failed_attempts": 0,
        "locked_until": None,
        "settings": {
            "vault_name": payload.vault_name.strip() or "SECRET VAULT",
            "session_timeout_minutes": settings.session_timeout_minutes,
            "theme": "dark",
            "lock_on_tab_hide": False,
        },
        "created_at": now,
        "last_login_at": now,
        "updated_at": now,
    }
    db.users.insert_one(user_doc)
    ensure_default_categories(db, vault_id)
    token = _create_session(db, vault_id, request)
    log_audit(db, vault_id, "vault_initialized")

    return {
        "token": token,
        "recovery_key": recovery_key,
        "user": _public_user_profile(user_doc),
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Database = Depends(get_db)):
    user = db.users.find_one({})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vault is not initialized yet. Please create your secret code first.",
        )

    now = utcnow()
    locked_until = user.get("locked_until")
    if locked_until and ensure_utc(locked_until) > now:
        remaining = int((ensure_utc(locked_until) - now).total_seconds()) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many incorrect attempts. Try again in {remaining}s.",
            headers={"Retry-After": str(remaining)},
        )

    if not verify_secret(payload.pin.strip(), user["pin_hash"]):
        attempts = int(user.get("failed_attempts", 0)) + 1
        update: dict = {"failed_attempts": attempts, "updated_at": now}
        msg = "Incorrect secret PIN or password."
        if attempts >= settings.max_login_attempts:
            lock_until = now + timedelta(seconds=settings.lockout_seconds)
            update["locked_until"] = lock_until
            update["failed_attempts"] = 0
            msg = f"Too many failed attempts. Vault locked for {settings.lockout_seconds} seconds."
        else:
            left = settings.max_login_attempts - attempts
            msg = f"Incorrect secret code. {left} attempt(s) remaining before temporary lock."

        db.users.update_one({"_id": user["_id"]}, {"$set": update})
        log_audit(db, user["vault_id"], "login_failed", {"attempts": attempts})
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail=msg)

    db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"failed_attempts": 0, "locked_until": None, "last_login_at": now}},
    )
    ensure_default_categories(db, user["vault_id"])
    token = _create_session(db, user["vault_id"], request)
    log_audit(db, user["vault_id"], "login_success")

    updated_user = db.users.find_one({"_id": user["_id"]})
    return {
        "token": token,
        "user": _public_user_profile(updated_user),
    }


@router.post("/logout")
def logout(auth=Depends(get_current_auth), db: Database = Depends(get_db)):
    db.sessions.update_one(
        {"_id": auth["session"]["_id"]},
        {"$set": {"revoked": True, "revoked_reason": "user_logout"}},
    )
    log_audit(db, auth["user_id"], "logout")
    return {"ok": True, "message": "Vault locked successfully."}


@router.post("/ping")
def ping_session(auth=Depends(get_current_auth)):
    return {
        "ok": True,
        "timeout_minutes": auth["timeout_minutes"],
        "user": _public_user_profile(auth["user"]),
    }


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user = auth["user"]
    if not verify_secret(payload.current_pin.strip(), user["pin_hash"]):
        log_audit(db, auth["user_id"], "change_password_failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current secret code is incorrect.",
        )

    new_pin = payload.new_pin.strip()
    if len(new_pin) < 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New secret code must be at least 4 characters.",
        )

    now = utcnow()
    db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"pin_hash": hash_secret(new_pin), "updated_at": now}},
    )
    # Revoke all other active sessions
    db.sessions.update_many(
        {"user_id": auth["user_id"], "token_hash": {"$ne": auth["token_hash"]}},
        {"$set": {"revoked": True, "revoked_reason": "password_changed"}},
    )
    log_audit(db, auth["user_id"], "password_changed")
    return {"ok": True, "message": "Secret code updated successfully."}


@router.post("/recover")
def recover_vault(
    payload: RecoverRequest, request: Request, db: Database = Depends(get_db)
):
    user = db.users.find_one({})
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Vault is not initialized.",
        )

    now = utcnow()
    locked_until = user.get("locked_until")
    if locked_until and ensure_utc(locked_until) > now:
        remaining = int((ensure_utc(locked_until) - now).total_seconds()) + 1
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Vault temporarily locked. Try again in {remaining}s.",
        )

    normalized = normalize_recovery_key(payload.recovery_key)
    if not verify_secret(normalized, user["recovery_hash"]):
        attempts = int(user.get("failed_attempts", 0)) + 1
        update: dict = {"failed_attempts": attempts, "updated_at": now}
        if attempts >= settings.max_login_attempts:
            update["locked_until"] = now + timedelta(seconds=settings.lockout_seconds)
            update["failed_attempts"] = 0
        db.users.update_one({"_id": user["_id"]}, {"$set": update})
        log_audit(db, user["vault_id"], "recovery_failed")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid recovery key.",
        )

    new_pin = payload.new_pin.strip()
    if len(new_pin) < 4:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New secret code must be at least 4 characters.",
        )

    # Rotate recovery key on successful recovery and revoke all previous sessions
    new_recovery_key = generate_recovery_key()
    db.users.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "pin_hash": hash_secret(new_pin),
                "recovery_hash": hash_secret(new_recovery_key),
                "failed_attempts": 0,
                "locked_until": None,
                "last_login_at": now,
                "updated_at": now,
            }
        },
    )
    db.sessions.update_many(
        {"user_id": user["vault_id"]},
        {"$set": {"revoked": True, "revoked_reason": "vault_recovered"}},
    )
    token = _create_session(db, user["vault_id"], request)
    log_audit(db, user["vault_id"], "vault_recovered")

    updated_user = db.users.find_one({"_id": user["_id"]})
    return {
        "token": token,
        "new_recovery_key": new_recovery_key,
        "user": _public_user_profile(updated_user),
    }


@router.post("/regenerate-recovery")
def regenerate_recovery_key(
    payload: VerifyPinRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user = auth["user"]
    if not verify_secret(payload.pin.strip(), user["pin_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect secret code.",
        )
    new_key = generate_recovery_key()
    db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"recovery_hash": hash_secret(new_key), "updated_at": utcnow()}},
    )
    log_audit(db, auth["user_id"], "recovery_key_regenerated")
    return {"recovery_key": new_key}


@router.get("/settings")
def get_settings(auth=Depends(get_current_auth), db: Database = Depends(get_db)):
    logs = list(
        db.audit_logs.find({"user_id": auth["user_id"]})
        .sort("created_at", -1)
        .limit(15)
    )
    formatted_logs = [
        {
            "id": str(log["_id"]),
            "action": log["action"],
            "details": log.get("details", {}),
            "created_at": log["created_at"].isoformat(),
        }
        for log in logs
    ]
    return {
        "user": _public_user_profile(auth["user"]),
        "recent_activity": formatted_logs,
        "max_file_size_mb": settings.max_file_size_mb,
        "storage_backend": settings.storage_backend,
    }


@router.patch("/settings")
def update_settings(
    payload: SettingsUpdateRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user = auth["user"]
    current = dict(user.get("settings", {}))
    if payload.vault_name is not None:
        current["vault_name"] = payload.vault_name.strip()
    if payload.session_timeout_minutes is not None:
        current["session_timeout_minutes"] = payload.session_timeout_minutes
    if payload.theme is not None:
        current["theme"] = payload.theme
    if payload.lock_on_tab_hide is not None:
        current["lock_on_tab_hide"] = payload.lock_on_tab_hide

    db.users.update_one(
        {"_id": user["_id"]},
        {"$set": {"settings": current, "updated_at": utcnow()}},
    )
    log_audit(db, auth["user_id"], "settings_updated")
    updated = db.users.find_one({"_id": user["_id"]})
    return {"user": _public_user_profile(updated)}
