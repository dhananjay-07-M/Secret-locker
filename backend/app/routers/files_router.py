from datetime import datetime
import io
import re
from typing import Any, Dict, List, Optional
import uuid
from bson import ObjectId
from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import StreamingResponse
from pymongo.database import Database
from ..auth import get_current_auth, get_file_content_auth, log_audit, utcnow
from ..config import settings
from ..database import get_db
from ..models import FileUpdateRequest, serialize_doc
from ..security import create_preview_token
from ..storage import storage_backend
from ..utils import (
    CATEGORY_SUGGESTION_BY_GROUP,
    classify_file,
    extract_safe_inspection,
    is_valid_date_str,
    resolve_date_range,
    sanitize_filename,
    validate_upload_filename,
)

router = APIRouter(prefix="/api/files", tags=["files"])


def _format_file_doc(doc: Dict[str, Any]) -> Dict[str, Any]:
    out = serialize_doc(doc)
    for dt_field in ("upload_at", "updated_at", "last_opened_at", "trashed_at"):
        if out.get(dt_field) and isinstance(out[dt_field], datetime):
            out[dt_field] = out[dt_field].isoformat()
    return out


def _resolve_category(
    db: Database, user_id: str, category_id: Optional[str], file_group: str
) -> Dict[str, str]:
    if category_id and ObjectId.is_valid(category_id):
        cat = db.categories.find_one({"_id": ObjectId(category_id), "user_id": user_id})
        if cat:
            return {"id": str(cat["_id"]), "name": cat["name"], "color": cat.get("color", "#6366F1")}

    suggested_slug = CATEGORY_SUGGESTION_BY_GROUP.get(file_group, "others")
    cat = db.categories.find_one({"user_id": user_id, "slug": suggested_slug})
    if not cat:
        cat = db.categories.find_one({"user_id": user_id, "slug": "others"})
    if cat:
        return {"id": str(cat["_id"]), "name": cat["name"], "color": cat.get("color", "#6366F1")}
    return {"id": "", "name": "Others", "color": "#64748B"}


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_files(
    files: List[UploadFile] = File(...),
    entry_date: Optional[str] = Form(default=None),
    category_id: Optional[str] = Form(default=None),
    description: str = Form(default=""),
    notes: str = Form(default=""),
    tags: str = Form(default=""),
    is_favorite: bool = Form(default=False),
    is_pinned: bool = Form(default=False),
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    now_local = datetime.now()
    now_utc = utcnow()
    upload_date_str = now_local.strftime("%Y-%m-%d")
    upload_time_str = now_local.strftime("%H:%M:%S")

    selected_date = (
        entry_date.strip()
        if entry_date and is_valid_date_str(entry_date.strip())
        else upload_date_str
    )
    parsed_tags = [t.strip() for t in tags.split(",") if t.strip()][:20]

    uploaded_items: List[Dict[str, Any]] = []
    for upload in files:
        try:
            safe_name, ext = validate_upload_filename(upload.filename or "untitled")
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        # Read with strict size limit enforcement
        buf = io.BytesIO()
        total_read = 0
        chunk_read_size = 1024 * 1024
        while True:
            chunk = await upload.read(chunk_read_size)
            if not chunk:
                break
            total_read += len(chunk)
            if total_read > settings.max_file_size_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=f"'{safe_name}' exceeds maximum file size of {settings.max_file_size_mb} MB.",
                )
            buf.write(chunk)

        buf.seek(0)
        file_group, mime_type = classify_file(safe_name, upload.content_type)
        cat_info = _resolve_category(db, user_id, category_id, file_group)
        storage_key = str(uuid.uuid4())
        plain_size, sha256_hex = storage_backend.save_stream(storage_key, buf)

        doc = {
            "user_id": user_id,
            "name": safe_name,
            "original_name": safe_name,
            "extension": ext.lstrip(".").lower() or "bin",
            "mime_type": mime_type,
            "file_group": file_group,
            "size": plain_size,
            "sha256": sha256_hex,
            "storage_key": storage_key,
            "category_id": cat_info["id"],
            "category_name": cat_info["name"],
            "category_color": cat_info["color"],
            "upload_date": upload_date_str,
            "upload_time": upload_time_str,
            "upload_at": now_utc,
            "entry_date": selected_date,
            "description": description.strip(),
            "notes": notes.strip(),
            "tags": parsed_tags,
            "is_favorite": is_favorite,
            "is_pinned": is_pinned,
            "is_trashed": False,
            "trashed_at": None,
            "last_opened_at": None,
            "updated_at": now_utc,
        }
        res = db.files.insert_one(doc)
        doc["_id"] = res.inserted_id
        uploaded_items.append(_format_file_doc(doc))
        log_audit(
            db,
            user_id,
            "file_uploaded",
            {"file_id": str(res.inserted_id), "name": safe_name, "size": plain_size},
        )

    return {"files": uploaded_items, "count": len(uploaded_items)}


@router.get("/stats")
def get_vault_stats(
    local_today: Optional[str] = Query(default=None),
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    today_str = (
        local_today
        if local_today and is_valid_date_str(local_today)
        else datetime.now().strftime("%Y-%m-%d")
    )

    active_filter = {"user_id": user_id, "is_trashed": {"$ne": True}}
    group_pipeline = [
        {"$match": active_filter},
        {
            "$group": {
                "_id": "$file_group",
                "count": {"$sum": 1},
                "size": {"$sum": "$size"},
            }
        },
    ]
    group_stats = {row["_id"]: row for row in db.files.aggregate(group_pipeline)}

    total_docs = group_stats.get("document", {}).get("count", 0)
    total_images = group_stats.get("image", {}).get("count", 0)
    total_videos = group_stats.get("video", {}).get("count", 0)
    total_audio = group_stats.get("audio", {}).get("count", 0)
    total_archives = group_stats.get("archive", {}).get("count", 0)
    total_other = group_stats.get("other", {}).get("count", 0)

    total_files = sum(row.get("count", 0) for row in group_stats.values())
    storage_used = sum(row.get("size", 0) for row in group_stats.values())

    trashed_agg = list(
        db.files.aggregate(
            [
                {"$match": {"user_id": user_id, "is_trashed": True}},
                {"$group": {"_id": None, "count": {"$sum": 1}, "size": {"$sum": "$size"}}},
            ]
        )
    )
    total_trashed = trashed_agg[0]["count"] if trashed_agg else 0
    trashed_size = trashed_agg[0]["size"] if trashed_agg else 0

    recent_files = [
        _format_file_doc(d)
        for d in db.files.find(active_filter).sort("upload_at", -1).limit(8)
    ]
    recently_opened = [
        _format_file_doc(d)
        for d in db.files.find({**active_filter, "last_opened_at": {"$ne": None}})
        .sort("last_opened_at", -1)
        .limit(6)
    ]
    pinned_files = [
        _format_file_doc(d)
        for d in db.files.find({**active_filter, "$or": [{"is_pinned": True}, {"is_favorite": True}]})
        .sort("upload_at", -1)
        .limit(8)
    ]
    today_files = [
        _format_file_doc(d)
        for d in db.files.find({**active_filter, "entry_date": today_str}).sort("upload_at", -1)
    ]
    notes_count = db.notes.count_documents({"user_id": user_id})

    return {
        "total_documents": total_docs,
        "total_images": total_images,
        "total_videos": total_videos,
        "total_audio": total_audio,
        "total_others": total_archives + total_other,
        "total_files": total_files,
        "total_trashed": total_trashed,
        "total_notes": notes_count,
        "storage_used_bytes": storage_used + trashed_size,
        "active_storage_bytes": storage_used,
        "storage_quota_bytes": settings.default_storage_quota_bytes,
        "recent_files": recent_files,
        "recently_opened": recently_opened,
        "pinned_files": pinned_files,
        "today_files": today_files,
        "today_date": today_str,
    }


@router.get("/calendar")
def get_calendar_entries(
    year: int = Query(..., ge=1970, le=2100),
    month: int = Query(..., ge=1, le=12),
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    prefix = f"{year:04d}-{month:02d}-"

    files = list(
        db.files.find(
            {
                "user_id": user_id,
                "is_trashed": {"$ne": True},
                "entry_date": {"$regex": f"^{re.escape(prefix)}"},
            }
        ).sort("upload_at", -1)
    )
    notes = list(
        db.notes.find(
            {
                "user_id": user_id,
                "entry_date": {"$regex": f"^{re.escape(prefix)}"},
            }
        ).sort("created_at", -1)
    )

    days: Dict[str, Dict[str, Any]] = {}
    for f in files:
        d = f["entry_date"]
        if d not in days:
            days[d] = {"files": [], "notes": []}
        days[d]["files"].append(_format_file_doc(f))

    for n in notes:
        d = n["entry_date"]
        if d not in days:
            days[d] = {"files": [], "notes": []}
        n_doc = serialize_doc(n)
        for k in ("created_at", "updated_at"):
            if n_doc.get(k) and isinstance(n_doc[k], datetime):
                n_doc[k] = n_doc[k].isoformat()
        days[d]["notes"].append(n_doc)

    return {"year": year, "month": month, "days": days}


@router.get("")
def list_files(
    q: Optional[str] = Query(default=None),
    category_id: Optional[str] = Query(default=None),
    file_group: Optional[str] = Query(default=None),
    extension: Optional[str] = Query(default=None),
    entry_date: Optional[str] = Query(default=None),
    date_preset: Optional[str] = Query(default=None),
    date_from: Optional[str] = Query(default=None),
    date_to: Optional[str] = Query(default=None),
    local_today: Optional[str] = Query(default=None),
    favorites_only: bool = Query(default=False),
    pinned_only: bool = Query(default=False),
    trashed: bool = Query(default=False),
    sort_by: str = Query(default="entry_date"),
    sort_dir: str = Query(default="desc"),
    limit: int = Query(default=200, ge=1, le=500),
    skip: int = Query(default=0, ge=0),
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    query: Dict[str, Any] = {
        "user_id": user_id,
        "is_trashed": True if trashed else {"$ne": True},
    }

    if category_id:
        query["category_id"] = category_id
    if file_group:
        query["file_group"] = file_group
    if extension:
        query["extension"] = extension.lstrip(".").lower()
    if favorites_only:
        query["is_favorite"] = True
    if pinned_only:
        query["is_pinned"] = True

    if entry_date and is_valid_date_str(entry_date):
        query["entry_date"] = entry_date
    else:
        start_d, end_d = resolve_date_range(date_preset, date_from, date_to, local_today)
        if start_d or end_d:
            date_cond: Dict[str, str] = {}
            if start_d:
                date_cond["$gte"] = start_d
            if end_d:
                date_cond["$lte"] = end_d
            query["entry_date"] = date_cond

    if q and q.strip():
        escaped = re.escape(q.strip())
        regex = {"$regex": escaped, "$options": "i"}
        query["$or"] = [
            {"name": regex},
            {"description": regex},
            {"notes": regex},
            {"category_name": regex},
            {"extension": regex},
            {"entry_date": regex},
            {"tags": regex},
        ]

    sort_field_map = {
        "entry_date": "entry_date",
        "upload_date": "upload_at",
        "name": "name",
        "size": "size",
        "type": "extension",
        "file_group": "file_group",
    }
    mongo_sort_field = sort_field_map.get(sort_by, "entry_date")
    direction = 1 if sort_dir.lower() == "asc" else -1

    total = db.files.count_documents(query)
    cursor = (
        db.files.find(query)
        .sort([(mongo_sort_field, direction), ("upload_at", -1)])
        .skip(skip)
        .limit(limit)
    )
    items = [_format_file_doc(doc) for doc in cursor]

    return {"files": items, "total": total}


@router.get("/{file_id}")
def get_file_details(
    file_id: str,
    mark_opened: bool = Query(default=True),
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(file_id):
        raise HTTPException(status_code=400, detail="Invalid file ID")

    doc = db.files.find_one({"_id": ObjectId(file_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found")

    if mark_opened:
        now = utcnow()
        db.files.update_one({"_id": doc["_id"]}, {"$set": {"last_opened_at": now}})
        doc["last_opened_at"] = now

    formatted = _format_file_doc(doc)
    formatted["preview_token"] = create_preview_token(
        file_id, auth["token_hash"], ttl_seconds=600
    )

    # Provide lightweight safe inspection for .docx or .zip
    ext = f".{doc.get('extension', '')}"
    if ext in (".docx", ".zip") and doc.get("size", 0) <= 20 * 1024 * 1024:
        try:
            raw = storage_backend.read_bytes(doc["storage_key"])
            inspection = extract_safe_inspection(raw, ext)
            if inspection:
                formatted["inspection"] = inspection
        except Exception:
            pass

    return {"file": formatted}


@router.get("/{file_id}/content")
def stream_file_content(
    file_id: str,
    download: bool = Query(default=False),
    range_header: Optional[str] = Header(default=None, alias="Range"),
    auth=Depends(get_file_content_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(file_id):
        raise HTTPException(status_code=400, detail="Invalid file ID")

    doc = db.files.find_one({"_id": ObjectId(file_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found")

    storage_key = doc["storage_key"]
    if not storage_backend.exists(storage_key):
        raise HTTPException(status_code=404, detail="Stored encrypted file missing")

    total_size = storage_backend.get_plain_size(storage_key)
    mime_type = doc.get("mime_type") or "application/octet-stream"
    safe_name = sanitize_filename(doc["name"])
    disposition = "attachment" if download else "inline"

    common_headers = {
        "Content-Disposition": f'{disposition}; filename="{safe_name}"',
        "Accept-Ranges": "bytes",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store, private",
    }

    if download:
        log_audit(db, user_id, "file_downloaded", {"file_id": file_id, "name": safe_name})

    # Support HTTP Range requests for video/audio seeking
    if range_header and total_size > 0:
        match = re.match(r"bytes=(\d+)-(\d*)", range_header.strip())
        if not match:
            raise HTTPException(status_code=416, detail="Invalid Range header")
        start = int(match.group(1))
        end = int(match.group(2)) if match.group(2) else total_size - 1
        if start >= total_size or end < start:
            raise HTTPException(status_code=416, detail="Requested range not satisfiable")
        end = min(end, total_size - 1)
        content_len = end - start + 1

        stream_iter, _ = storage_backend.stream_range(storage_key, start, end)
        headers = {
            **common_headers,
            "Content-Range": f"bytes {start}-{end}/{total_size}",
            "Content-Length": str(content_len),
        }
        return StreamingResponse(
            stream_iter,
            status_code=status.HTTP_206_PARTIAL_CONTENT,
            media_type=mime_type,
            headers=headers,
        )

    stream_iter, _ = storage_backend.stream_range(storage_key, 0, None)
    headers = {**common_headers, "Content-Length": str(total_size)}
    return StreamingResponse(stream_iter, media_type=mime_type, headers=headers)


@router.patch("/{file_id}")
def update_file(
    file_id: str,
    payload: FileUpdateRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(file_id):
        raise HTTPException(status_code=400, detail="Invalid file ID")

    doc = db.files.find_one({"_id": ObjectId(file_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found")

    updates: Dict[str, Any] = {"updated_at": utcnow()}
    if payload.name is not None:
        safe_name = sanitize_filename(payload.name)
        updates["name"] = safe_name
    if payload.entry_date is not None:
        if not is_valid_date_str(payload.entry_date):
            raise HTTPException(status_code=400, detail="Invalid entry_date format (expected YYYY-MM-DD)")
        updates["entry_date"] = payload.entry_date
    if payload.category_id is not None:
        if not ObjectId.is_valid(payload.category_id):
            raise HTTPException(status_code=400, detail="Invalid category_id")
        cat = db.categories.find_one(
            {"_id": ObjectId(payload.category_id), "user_id": user_id}
        )
        if not cat:
            raise HTTPException(status_code=404, detail="Target category not found")
        updates["category_id"] = str(cat["_id"])
        updates["category_name"] = cat["name"]
        updates["category_color"] = cat.get("color", "#6366F1")
    if payload.description is not None:
        updates["description"] = payload.description.strip()
    if payload.notes is not None:
        updates["notes"] = payload.notes.strip()
    if payload.tags is not None:
        updates["tags"] = [t.strip() for t in payload.tags if t.strip()][:20]
    if payload.is_favorite is not None:
        updates["is_favorite"] = payload.is_favorite
    if payload.is_pinned is not None:
        updates["is_pinned"] = payload.is_pinned

    db.files.update_one({"_id": doc["_id"]}, {"$set": updates})
    updated = db.files.find_one({"_id": doc["_id"]})
    log_audit(db, user_id, "file_updated", {"file_id": file_id, "name": updated["name"]})
    return {"file": _format_file_doc(updated)}


@router.post("/{file_id}/trash")
def move_to_trash(
    file_id: str,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(file_id):
        raise HTTPException(status_code=400, detail="Invalid file ID")

    doc = db.files.find_one({"_id": ObjectId(file_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found")

    now = utcnow()
    db.files.update_one(
        {"_id": doc["_id"]},
        {"$set": {"is_trashed": True, "trashed_at": now, "updated_at": now}},
    )
    log_audit(db, user_id, "file_trashed", {"file_id": file_id, "name": doc["name"]})
    return {"ok": True}


@router.post("/{file_id}/restore")
def restore_from_trash(
    file_id: str,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(file_id):
        raise HTTPException(status_code=400, detail="Invalid file ID")

    doc = db.files.find_one({"_id": ObjectId(file_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found")

    db.files.update_one(
        {"_id": doc["_id"]},
        {"$set": {"is_trashed": False, "trashed_at": None, "updated_at": utcnow()}},
    )
    log_audit(db, user_id, "file_restored", {"file_id": file_id, "name": doc["name"]})
    return {"ok": True}


@router.delete("/{file_id}")
def permanently_delete_file(
    file_id: str,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(file_id):
        raise HTTPException(status_code=400, detail="Invalid file ID")

    doc = db.files.find_one({"_id": ObjectId(file_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=404, detail="File not found")

    storage_backend.delete(doc["storage_key"])
    db.files.delete_one({"_id": doc["_id"]})
    log_audit(db, user_id, "file_deleted_permanently", {"file_id": file_id, "name": doc["name"]})
    return {"ok": True}


@router.post("/trash/empty")
def empty_trash(auth=Depends(get_current_auth), db: Database = Depends(get_db)):
    user_id = auth["user_id"]
    trashed = list(db.files.find({"user_id": user_id, "is_trashed": True}))
    for doc in trashed:
        storage_backend.delete(doc["storage_key"])
    res = db.files.delete_many({"user_id": user_id, "is_trashed": True})
    log_audit(db, user_id, "trash_emptied", {"deleted_count": res.deleted_count})
    return {"ok": True, "deleted_count": res.deleted_count}
