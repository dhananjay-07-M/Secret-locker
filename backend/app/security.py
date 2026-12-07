import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any, Dict, Optional
from .config import settings

SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32

# Unambiguous characters for human-readable recovery keys
RECOVERY_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"


def hash_secret(secret: str) -> str:
    """Hash a password, PIN, or recovery key using scrypt with a random 32-byte salt."""
    if not secret:
        raise ValueError("Secret cannot be empty")
    salt = secrets.token_bytes(32)
    derived = hashlib.scrypt(
        secret.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    salt_b64 = base64.b64encode(salt).decode("ascii")
    hash_b64 = base64.b64encode(derived).decode("ascii")
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt_b64}${hash_b64}"


def verify_secret(secret: str, stored_hash: str) -> bool:
    """Verify a secret against a stored scrypt hash in constant time."""
    if not secret or not stored_hash:
        return False
    try:
        parts = stored_hash.split("$")
        if len(parts) != 6 or parts[0] != "scrypt":
            return False
        n = int(parts[1])
        r = int(parts[2])
        p = int(parts[3])
        salt = base64.b64decode(parts[4])
        expected = base64.b64decode(parts[5])
        derived = hashlib.scrypt(
            secret.encode("utf-8"),
            salt=salt,
            n=n,
            r=r,
            p=p,
            dklen=len(expected),
        )
        return hmac.compare_digest(derived, expected)
    except Exception:
        return False


def generate_recovery_key() -> str:
    """Generate a 24-character recovery key formatted in 6 groups of 4."""
    raw = "".join(secrets.choice(RECOVERY_ALPHABET) for _ in range(24))
    return "-".join(raw[i : i + 4] for i in range(0, 24, 4))


def normalize_recovery_key(key: str) -> str:
    """Normalize user-entered recovery key (uppercase, strip spaces/hyphens)."""
    cleaned = "".join(ch for ch in key.upper() if ch.isalnum())
    return "-".join(cleaned[i : i + 4] for i in range(0, len(cleaned), 4))


def generate_session_token() -> str:
    """Generate a high-entropy opaque session token."""
    return secrets.token_urlsafe(36)


def hash_token(token: str) -> str:
    """One-way SHA-256 hash for storing session tokens safely in MongoDB."""
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _signing_key() -> bytes:
    return hashlib.sha256(
        f"preview-signing:{settings.vault_secret_key}".encode("utf-8")
    ).digest()


def create_preview_token(file_id: str, session_hash: str, ttl_seconds: int = 300) -> str:
    """Create a short-lived HMAC-signed preview token bound to a specific file and session."""
    payload = {
        "fid": file_id,
        "sid": session_hash[:16],
        "exp": int(time.time()) + ttl_seconds,
    }
    encoded = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ).decode("ascii").rstrip("=")
    sig = hmac.new(_signing_key(), encoded.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{encoded}.{sig_b64}"


def verify_preview_token(token: str, file_id: str) -> Optional[Dict[str, Any]]:
    """Verify a signed preview token and ensure it hasn't expired and matches file_id."""
    try:
        encoded, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(
            _signing_key(), encoded.encode("ascii"), hashlib.sha256
        ).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padded = encoded + "=" * (-len(encoded) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if payload.get("fid") != file_id:
            return None
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None
