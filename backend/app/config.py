from pathlib import Path
from typing import List
from pydantic import BaseModel
from dotenv import load_dotenv
import os

# Load backend/.env if present
BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


class Settings(BaseModel):
    mongodb_uri: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
    mongodb_db_name: str = os.getenv("MONGODB_DB_NAME", "secret_vault")
    storage_backend: str = os.getenv("STORAGE_BACKEND", "local")
    vault_storage_path: Path = Path(
        os.getenv("VAULT_STORAGE_PATH", str(BACKEND_DIR / "vault_storage"))
    )
    vault_secret_key: str = os.getenv(
        "VAULT_SECRET_KEY", "dev-insecure-fallback-change-in-env-immediately"
    )
    session_timeout_minutes: int = int(os.getenv("SESSION_TIMEOUT_MINUTES", "30"))
    max_file_size_mb: int = int(os.getenv("MAX_FILE_SIZE_MB", "200"))
    max_login_attempts: int = int(os.getenv("MAX_LOGIN_ATTEMPTS", "5"))
    lockout_seconds: int = int(os.getenv("LOCKOUT_SECONDS", "120"))
    allowed_origins: List[str] = [
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",")
        if origin.strip()
    ]
    default_storage_quota_bytes: int = int(
        os.getenv("DEFAULT_STORAGE_QUOTA_BYTES", str(10 * 1024 * 1024 * 1024))
    )  # 10 GB logical vault quota display

    @property
    def max_file_size_bytes(self) -> int:
        return self.max_file_size_mb * 1024 * 1024


settings = Settings()
if not settings.vault_storage_path.is_absolute():
    settings.vault_storage_path = (BACKEND_DIR / settings.vault_storage_path).resolve()
settings.vault_storage_path.mkdir(parents=True, exist_ok=True)
