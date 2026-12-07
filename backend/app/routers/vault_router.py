from datetime import datetime
import io
import json
import uuid
import zipfile
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import Response, StreamingResponse
from pymongo.database import Database
from ..auth import ensure_default_categories, get_current_auth, log_audit, utcnow
from ..database import get_db
from ..models import serialize_doc
from ..storage import storage_backend
from ..utils import sanitize_filename

router = APIRouter(prefix="/api/vault", tags=["vault"])


def _json_default(obj):
    if isinstance(obj, datetime):
        return obj.isoformat()
    return str(obj)


@router.get("/export-metadata")
def export_metadata(auth=Depends(get_current_auth), db: Database = Depends(get_db)):
    user_id = auth["user_id"]
    categories = [serialize_doc(c) for c in db.categories.find({"user_id": user_id})]
    files = [serialize_doc(f) for f in db.files.find({"user_id": user_id})]
    notes = [serialize_doc(n) for n in db.notes.find({"user_id": user_id})]

    payload = {
        "app": "SECRET VAULT",
        "exported_at": utcnow().isoformat(),
        "vault_name": auth["user"].get("settings", {}).get("vault_name", "SECRET VAULT"),
        "categories": categories,
        "files": files,
        "notes": notes,
    }
    log_audit(db, user_id, "metadata_exported")
    raw = json.dumps(payload, indent=2, default=_json_default).encode("utf-8")
    return Response(
        content=raw,
        media_type="application/json",
        headers={
            "Content-Disposition": 'attachment; filename="secret-vault-metadata.json"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/backup")
def download_backup(auth=Depends(get_current_auth), db: Database = Depends(get_db)):
    user_id = auth["user_id"]
    categories = [serialize_doc(c) for c in db.categories.find({"user_id": user_id})]
    files = [serialize_doc(f) for f in db.files.find({"user_id": user_id})]
    notes = [serialize_doc(n) for n in db.notes.find({"user_id": user_id})]

    manifest = {
        "format": "secret-vault-backup-v1",
        "exported_at": utcnow().isoformat(),
        "categories": categories,
        "files": files,
        "notes": notes,
    }

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("manifest.json", json.dumps(manifest, indent=2, default=_json_default))
        for fdoc in files:
            key = fdoc.get("storage_key")
            if key and storage_backend.exists(key):
                raw_bytes = storage_backend.read_bytes(key)
                zf.writestr(f"files/{key}", raw_bytes)

    zip_buf.seek(0)
    log_audit(db, user_id, "vault_backup_created", {"file_count": len(files)})
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    return StreamingResponse(
        zip_buf,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="secret-vault-backup-{stamp}.zip"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/restore")
async def restore_backup(
    backup_file: UploadFile = File(...),
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    ensure_default_categories(db, user_id)
    raw = await backup_file.read()
    try:
        zf = zipfile.ZipFile(io.BytesIO(raw), "r")
    except zipfile.BadZipFile:
        raise HTTPException(status_code=400, detail="Invalid backup archive (not a valid ZIP).")

    with zf:
        if "manifest.json" not in zf.namelist():
            raise HTTPException(status_code=400, detail="Backup archive is missing manifest.json.")
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        if manifest.get("format") != "secret-vault-backup-v1":
            raise HTTPException(status_code=400, detail="Unsupported backup format.")

        # Map old category IDs -> current category IDs
        cat_id_map = {}
        for cat in manifest.get("categories", []):
            old_id = cat.get("id")
            slug = cat.get("slug")
            existing = db.categories.find_one({"user_id": user_id, "slug": slug})
            if existing:
                cat_id_map[old_id] = {
                    "id": str(existing["_id"]),
                    "name": existing["name"],
                    "color": existing.get("color", "#6366F1"),
                }
            else:
                res = db.categories.insert_one(
                    {
                        "user_id": user_id,
                        "name": cat.get("name", "Restored Folder"),
                        "slug": slug or f"restored-{uuid.uuid4().hex[:6]}",
                        "icon": cat.get("icon", "Folder"),
                        "color": cat.get("color", "#6366F1"),
                        "description": cat.get("description", ""),
                        "is_default": False,
                        "order": 100,
                        "created_at": utcnow(),
                    }
                )
                cat_id_map[old_id] = {
                    "id": str(res.inserted_id),
                    "name": cat.get("name", "Restored Folder"),
                    "color": cat.get("color", "#6366F1"),
                }

        others = db.categories.find_one({"user_id": user_id, "slug": "others"})
        fallback_cat = {
            "id": str(others["_id"]) if others else "",
            "name": others["name"] if others else "Others",
            "color": others.get("color", "#64748B") if others else "#64748B",
        }

        restored_files = 0
        for fdoc in manifest.get("files", []):
            old_key = fdoc.get("storage_key")
            zip_member = f"files/{old_key}"
            if not old_key or zip_member not in zf.namelist():
                continue

            # Avoid duplicate restore if same sha256 + name + entry_date already exists
            dup = db.files.find_one(
                {
                    "user_id": user_id,
                    "sha256": fdoc.get("sha256"),
                    "name": fdoc.get("name"),
                    "entry_date": fdoc.get("entry_date"),
                }
            )
            if dup:
                continue

            file_bytes = zf.read(zip_member)
            new_key = str(uuid.uuid4())
            plain_size, sha256_hex = storage_backend.save_bytes(new_key, file_bytes)
            cat_mapped = cat_id_map.get(fdoc.get("category_id"), fallback_cat)
            now = utcnow()
            db.files.insert_one(
                {
                    "user_id": user_id,
                    "name": sanitize_filename(fdoc.get("name", "restored")),
                    "original_name": sanitize_filename(fdoc.get("original_name", "restored")),
                    "extension": fdoc.get("extension", "bin"),
                    "mime_type": fdoc.get("mime_type", "application/octet-stream"),
                    "file_group": fdoc.get("file_group", "other"),
                    "size": plain_size,
                    "sha256": sha256_hex,
                    "storage_key": new_key,
                    "category_id": cat_mapped["id"],
                    "category_name": cat_mapped["name"],
                    "category_color": cat_mapped["color"],
                    "upload_date": fdoc.get("upload_date", now.strftime("%Y-%m-%d")),
                    "upload_time": fdoc.get("upload_time", now.strftime("%H:%M:%S")),
                    "upload_at": now,
                    "entry_date": fdoc.get("entry_date", now.strftime("%Y-%m-%d")),
                    "description": fdoc.get("description", ""),
                    "notes": fdoc.get("notes", ""),
                    "tags": fdoc.get("tags", []),
                    "is_favorite": bool(fdoc.get("is_favorite", False)),
                    "is_pinned": bool(fdoc.get("is_pinned", False)),
                    "is_trashed": bool(fdoc.get("is_trashed", False)),
                    "trashed_at": None,
                    "last_opened_at": None,
                    "updated_at": now,
                }
            )
            restored_files += 1

        restored_notes = 0
        for ndoc in manifest.get("notes", []):
            dup_note = db.notes.find_one(
                {
                    "user_id": user_id,
                    "title": ndoc.get("title"),
                    "entry_date": ndoc.get("entry_date"),
                    "content": ndoc.get("content"),
                }
            )
            if dup_note:
                continue
            now = utcnow()
            db.notes.insert_one(
                {
                    "user_id": user_id,
                    "title": ndoc.get("title", "Restored Note"),
                    "content": ndoc.get("content", ""),
                    "entry_date": ndoc.get("entry_date", now.strftime("%Y-%m-%d")),
                    "is_pinned": bool(ndoc.get("is_pinned", False)),
                    "color": ndoc.get("color", "#6366F1"),
                    "created_at": now,
                    "updated_at": now,
                }
            )
            restored_notes += 1

    log_audit(
        db,
        user_id,
        "vault_restored",
        {"restored_files": restored_files, "restored_notes": restored_notes},
    )
    return {
        "ok": True,
        "restored_files": restored_files,
        "restored_notes": restored_notes,
    }
