from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.database import Database
from ..auth import ensure_default_categories, get_current_auth, log_audit, utcnow
from ..database import get_db
from ..models import CategoryCreateRequest, CategoryUpdateRequest, serialize_doc
from ..utils import slugify

router = APIRouter(prefix="/api/categories", tags=["categories"])


@router.get("")
def list_categories(auth=Depends(get_current_auth), db: Database = Depends(get_db)):
    user_id = auth["user_id"]
    ensure_default_categories(db, user_id)

    cats = list(db.categories.find({"user_id": user_id}).sort([("is_default", -1), ("order", 1), ("name", 1)]))

    # Aggregate active file counts and sizes per category
    pipeline = [
        {"$match": {"user_id": user_id, "is_trashed": {"$ne": True}}},
        {
            "$group": {
                "_id": "$category_id",
                "file_count": {"$sum": 1},
                "total_size": {"$sum": "$size"},
            }
        },
    ]
    counts = {row["_id"]: row for row in db.files.aggregate(pipeline)}

    result = []
    for cat in cats:
        item = serialize_doc(cat)
        cid = item["id"]
        stats = counts.get(cid, {})
        item["file_count"] = stats.get("file_count", 0)
        item["total_size"] = stats.get("total_size", 0)
        result.append(item)

    return {"categories": result}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_category(
    payload: CategoryCreateRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    name = payload.name.strip()
    base_slug = slugify(name)
    slug = base_slug
    counter = 1
    while db.categories.find_one({"user_id": user_id, "slug": slug}):
        counter += 1
        slug = f"{base_slug}-{counter}"

    doc = {
        "user_id": user_id,
        "name": name,
        "slug": slug,
        "icon": payload.icon,
        "color": payload.color,
        "description": payload.description.strip(),
        "is_default": False,
        "order": 100,
        "created_at": utcnow(),
    }
    res = db.categories.insert_one(doc)
    doc["_id"] = res.inserted_id
    log_audit(db, user_id, "category_created", {"name": name})
    item = serialize_doc(doc)
    item["file_count"] = 0
    item["total_size"] = 0
    return {"category": item}


@router.patch("/{cat_id}")
def update_category(
    cat_id: str,
    payload: CategoryUpdateRequest,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(cat_id):
        raise HTTPException(status_code=400, detail="Invalid category ID")

    cat = db.categories.find_one({"_id": ObjectId(cat_id), "user_id": user_id})
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")

    updates = {}
    if payload.name is not None:
        updates["name"] = payload.name.strip()
    if payload.color is not None:
        updates["color"] = payload.color
    if payload.icon is not None:
        updates["icon"] = payload.icon
    if payload.description is not None:
        updates["description"] = payload.description.strip()

    if updates:
        db.categories.update_one({"_id": cat["_id"]}, {"$set": updates})
        if "name" in updates:
            db.files.update_many(
                {"user_id": user_id, "category_id": cat_id},
                {"$set": {"category_name": updates["name"]}},
            )

    updated = db.categories.find_one({"_id": cat["_id"]})
    return {"category": serialize_doc(updated)}


@router.delete("/{cat_id}")
def delete_category(
    cat_id: str,
    auth=Depends(get_current_auth),
    db: Database = Depends(get_db),
):
    user_id = auth["user_id"]
    if not ObjectId.is_valid(cat_id):
        raise HTTPException(status_code=400, detail="Invalid category ID")

    cat = db.categories.find_one({"_id": ObjectId(cat_id), "user_id": user_id})
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")

    if cat.get("is_default"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Default system folders cannot be deleted.",
        )

    # Reassign files from deleted custom folder to "Others"
    others = db.categories.find_one({"user_id": user_id, "slug": "others"})
    if others:
        others_id = str(others["_id"])
        db.files.update_many(
            {"user_id": user_id, "category_id": cat_id},
            {"$set": {"category_id": others_id, "category_name": others["name"]}},
        )

    db.categories.delete_one({"_id": cat["_id"]})
    log_audit(db, user_id, "category_deleted", {"name": cat["name"]})
    return {"ok": True}
