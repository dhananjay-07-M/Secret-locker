from datetime import datetime, timedelta
import mimetypes
from pathlib import Path
import re
from typing import Dict, List, Optional, Tuple
import zipfile
import io

# Blocked dangerous executable/script extensions for upload safety
BLOCKED_EXTENSIONS = {
    ".exe", ".bat", ".cmd", ".com", ".msi", ".scr", ".pif", ".vbs", ".vbe",
    ".jse", ".wsf", ".wsh", ".ps1", ".psm1", ".dll", ".sys", ".cpl", ".hta",
}

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".svg", ".ico", ".heic", ".avif"}
VIDEO_EXTS = {".mp4", ".mov", ".webm", ".mkv", ".avi", ".m4v", ".3gp"}
AUDIO_EXTS = {".mp3", ".wav", ".ogg", ".m4a", ".flac", ".aac", ".wma"}
DOCUMENT_EXTS = {
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".csv", ".ppt", ".pptx",
    ".txt", ".md", ".rtf", ".odt", ".ods", ".odp", ".json", ".xml", ".yaml", ".yml", ".log",
}
ARCHIVE_EXTS = {".zip", ".rar", ".7z", ".tar", ".gz", ".bz2"}

MIME_OVERRIDES = {
    ".md": "text/markdown",
    ".webp": "image/webp",
    ".mkv": "video/x-matroska",
    ".mov": "video/quicktime",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    ".csv": "text/csv",
    ".json": "application/json",
    ".zip": "application/zip",
}

CATEGORY_SUGGESTION_BY_GROUP = {
    "image": "photos",
    "video": "videos",
    "document": "personal-documents",
    "audio": "memories",
    "archive": "others",
    "other": "others",
}


def sanitize_filename(filename: str) -> str:
    """Strip directory paths and unsafe control characters from uploaded filenames."""
    base = Path(filename or "untitled").name
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", base).strip()
    return cleaned or "untitled"


def get_extension(filename: str) -> str:
    return Path(filename).suffix.lower()


def validate_upload_filename(filename: str) -> Tuple[str, str]:
    safe_name = sanitize_filename(filename)
    ext = get_extension(safe_name)
    if ext in BLOCKED_EXTENSIONS:
        raise ValueError(
            f"Executable/script file type '{ext}' is blocked for vault security."
        )
    return safe_name, ext


def classify_file(filename: str, content_type: Optional[str] = None) -> Tuple[str, str]:
    """Return (file_group, mime_type)."""
    ext = get_extension(filename)
    guessed, _ = mimetypes.guess_type(filename)
    mime = MIME_OVERRIDES.get(ext) or content_type or guessed or "application/octet-stream"
    if mime == "application/octet-stream" and ext in MIME_OVERRIDES:
        mime = MIME_OVERRIDES[ext]

    if ext in IMAGE_EXTS or mime.startswith("image/"):
        group = "image"
    elif ext in VIDEO_EXTS or mime.startswith("video/"):
        group = "video"
    elif ext in AUDIO_EXTS or mime.startswith("audio/"):
        group = "audio"
    elif ext in DOCUMENT_EXTS or mime.startswith("text/") or mime == "application/pdf":
        group = "document"
    elif ext in ARCHIVE_EXTS:
        group = "archive"
    else:
        group = "other"

    return group, mime


def slugify(value: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", value.strip().lower()).strip("-")
    return s or "folder"


def is_valid_date_str(date_str: str) -> bool:
    try:
        datetime.strptime(date_str, "%Y-%m-%d")
        return True
    except ValueError:
        return False


def resolve_date_range(
    date_preset: Optional[str],
    date_from: Optional[str],
    date_to: Optional[str],
    local_today: Optional[str] = None,
) -> Tuple[Optional[str], Optional[str]]:
    """Resolve preset ('today', 'yesterday', 'last7', 'last30') or custom range into YYYY-MM-DD bounds."""
    today = (
        datetime.strptime(local_today, "%Y-%m-%d").date()
        if local_today and is_valid_date_str(local_today)
        else datetime.now().date()
    )
    if date_preset == "today":
        s = today.strftime("%Y-%m-%d")
        return s, s
    if date_preset == "yesterday":
        y = (today - timedelta(days=1)).strftime("%Y-%m-%d")
        return y, y
    if date_preset == "last7":
        return (today - timedelta(days=6)).strftime("%Y-%m-%d"), today.strftime("%Y-%m-%d")
    if date_preset == "last30":
        return (today - timedelta(days=29)).strftime("%Y-%m-%d"), today.strftime("%Y-%m-%d")

    start = date_from if date_from and is_valid_date_str(date_from) else None
    end = date_to if date_to and is_valid_date_str(date_to) else None
    return start, end


def extract_safe_inspection(data: bytes, ext: str) -> Optional[Dict[str, object]]:
    """Provide safe structured preview snippets for .docx and .zip files without exposing raw paths."""
    try:
        if ext == ".zip":
            with zipfile.ZipFile(io.BytesIO(data), "r") as zf:
                entries: List[Dict[str, object]] = []
                for info in zf.infolist()[:100]:
                    entries.append(
                        {
                            "name": info.filename,
                            "size": info.file_size,
                            "is_dir": info.is_dir(),
                        }
                    )
                return {"kind": "zip", "total_entries": len(zf.infolist()), "entries": entries}
        if ext == ".docx":
            from docx import Document

            doc = Document(io.BytesIO(data))
            paragraphs = [p.text for p in doc.paragraphs if p.text.strip()][:80]
            return {"kind": "docx", "paragraphs": paragraphs}
    except Exception:
        return None
    return None
