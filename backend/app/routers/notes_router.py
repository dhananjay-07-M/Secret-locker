from datetime import datetime
from typing import Any, Dict, Optional
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.database import Database
from ..auth import get_current_auth, log_audit, utcnow
from ..database import get_db
from ..models import NoteCreateRequest, NoteUpdateRequest, serialize_doc
from ..utils import is_valid_date_str

router = APIRouter(prefix="/api/notes", tags=["notes"])


def _format_note(doc: Dict[str, Any]) -> Dict[str, Any]:
    out = serialize_doc(doc)
    for k in ("created_at", "updated_at"):
        if out.get(k) and isinstance(out[k], datetime):
            out[k] = out[k].isoformat()
    return out


@router.get("")
def list_notes(
    entry_date: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None),
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    query: Dict[str, Any] = {"user_id": auth["user_id"]}
    if entry_date and is_valid_date_str(entry_date):
        query["entry_date"] = entry_date
    if q and q.strip():
        query["$or"] = [
            {"title": {"$regex": q.strip(), "$options": "i"}},
            {"content": {"$regex": q.strip(), "$options": "i"}},
        ]
    notes = list(
        db.notes.find(query).sort([("is_pinned", -1), ("entry_date", -1), ("created_at", -1)])
    )
    return {"notes": [_format_note(n) for n in notes]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_note(
    payload: NoteCreateRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    if not is_valid_date_str(payload.entry_date):
        raise HTTPException(status_code=400, detail="Invalid entry_date (YYYY-MM-DD)")
    now = utcnow()
    doc = {
        "user_id": auth["user_id"],
        "title": payload.title.strip(),
        "content": payload.content,
        "entry_date": payload.entry_date,
        "is_pinned": payload.is_pinned,
        "color": payload.color,
        "created_at": now,
        "updated_at": now,
    }
    res = db.notes.insert_one(doc)
    doc["_id"] = res.inserted_id
    log_audit(db, auth["user_id"], "note_created", {"title": doc["title"]})
    return {"note": _format_note(doc)}


@router.patch("/{note_id}")
def update_note(
    note_id: str,
    payload: NoteUpdateRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    if not ObjectId.is_valid(note_id):
        raise HTTPException(status_code=400, detail="Invalid note ID")
    note = db.notes.find_one({"_id": ObjectId(note_id), "user_id": auth["user_id"]})
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")

    updates: Dict[str, Any] = {"updated_at": utcnow()}
    if payload.title is not None:
        updates["title"] = payload.title.strip()
    if payload.content is not None:
        updates["content"] = payload.content
    if payload.entry_date is not None:
        if not is_valid_date_str(payload.entry_date):
            raise HTTPException(status_code=400, detail="Invalid entry_date (YYYY-MM-DD)")
        updates["entry_date"] = payload.entry_date
    if payload.is_pinned is not None:
        updates["is_pinned"] = payload.is_pinned
    if payload.color is not None:
        updates["color"] = payload.color

    db.notes.update_one({"_id": note["_id"]}, {"$set": updates})
    updated = db.notes.find_one({"_id": note["_id"]})
    return {"note": _format_note(updated)}


@router.delete("/{note_id}")
def delete_note(
    note_id: str,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    if not ObjectId.is_valid(note_id):
        raise HTTPException(status_code=400, detail="Invalid note ID")
    res = db.notes.delete_one({"_id": ObjectId(note_id), "user_id": auth["user_id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Note not found")
    log_audit(db, auth["user_id"], "note_deleted", {"note_id": note_id})
    return {"ok": True}
