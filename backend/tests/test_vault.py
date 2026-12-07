import io
import os
from pathlib import Path
import sys
import tempfile
import zipfile
import pytest
from fastapi.testclient import TestClient

# Point tests at isolated temporary storage & test database before importing app
TEST_TMP_DIR = Path(tempfile.mkdtemp(prefix="secret_vault_test_"))
os.environ["MONGODB_DB_NAME"] = "secret_vault_pytest"
os.environ["VAULT_STORAGE_PATH"] = str(TEST_TMP_DIR / "storage")
os.environ["VAULT_SECRET_KEY"] = "pytest-super-secret-master-key-for-aes-gcm-256"
os.environ["MAX_LOGIN_ATTEMPTS"] = "3"
os.environ["LOCKOUT_SECONDS"] = "60"

BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.main import app  # noqa: E402
from app.database import db_manager  # noqa: E402


@pytest.fixture(scope="module")
def client():
    db = db_manager.connect()
    # Clean test database before running suite
    for col in ("users", "sessions", "files", "categories", "notes", "audit_logs"):
        db[col].delete_many({})
    with TestClient(app) as c:
        yield c
    # Clean up test database after suite (lifespan closes db_manager on exit)
    db = db_manager.connect()
    for col in ("users", "sessions", "files", "categories", "notes", "audit_logs"):
        db[col].delete_many({})
    db_manager.close()


def test_unauthenticated_blocked(client: TestClient):
    assert client.get("/api/files").status_code == 401
    assert client.get("/api/categories").status_code == 401
    assert client.get("/api/notes").status_code == 401
    assert client.get("/api/vault/backup").status_code == 401


def test_full_vault_lifecycle(client: TestClient):
    # 1. Status before setup
    st = client.get("/api/auth/status").json()
    assert st["initialized"] is False

    # 2. First-launch setup
    setup_res = client.post(
        "/api/auth/setup",
        json={"pin": "VaultPass#2026", "vault_name": "Test Locker"},
    )
    assert setup_res.status_code == 201
    setup_data = setup_res.json()
    token = setup_data["token"]
    recovery_key = setup_data["recovery_key"]
    assert len(recovery_key.split("-")) == 6
    headers = {"Authorization": f"Bearer {token}"}

    # Verify PIN is hashed in MongoDB (never stored plaintext)
    db = db_manager.get_db()
    user_doc = db.users.find_one({})
    assert user_doc["pin_hash"].startswith("scrypt$")
    assert "VaultPass#2026" not in user_doc["pin_hash"]

    # Duplicate setup blocked
    dup = client.post("/api/auth/setup", json={"pin": "1234", "vault_name": "Dup"})
    assert dup.status_code == 409

    # 3. Verify 10 default categories created
    cats_res = client.get("/api/categories", headers=headers)
    assert cats_res.status_code == 200
    cats = cats_res.json()["categories"]
    cat_names = {c["name"] for c in cats}
    expected_defaults = {
        "Personal Documents",
        "Education",
        "Certificates",
        "Projects",
        "Memories",
        "Photos",
        "Videos",
        "Financial Documents",
        "Important Files",
        "Others",
    }
    assert expected_defaults.issubset(cat_names)

    edu_cat = next(c for c in cats if c["name"] == "Education")

    # 4. Upload real file & verify AES-256-GCM encryption at rest
    secret_payload = b"CONFIDENTIAL_DIARY_CONTENT_DECEMBER_7_2026"
    up_res = client.post(
        "/api/files/upload",
        headers=headers,
        files=[("files", ("College documents.txt", io.BytesIO(secret_payload), "text/plain"))],
        data={
            "entry_date": "2026-12-07",
            "category_id": edu_cat["id"],
            "description": "Semester transcripts and ID",
            "notes": "Saved on Dec 7, 2026",
            "tags": "college, important",
            "is_favorite": "true",
            "is_pinned": "true",
        },
    )
    assert up_res.status_code == 201
    uploaded = up_res.json()["files"][0]
    file_id = uploaded["id"]
    assert uploaded["entry_date"] == "2026-12-07"
    assert uploaded["category_name"] == "Education"

    # Confirm ciphertext on disk does NOT contain plaintext
    enc_file = TEST_TMP_DIR / "storage" / f"{uploaded['storage_key']}.vault"
    assert enc_file.exists()
    raw_disk = enc_file.read_bytes()
    assert raw_disk.startswith(b"SVLT1")
    assert secret_payload not in raw_disk

    # Blocked executable extension rejected
    bad_up = client.post(
        "/api/files/upload",
        headers=headers,
        files=[("files", ("malware.exe", io.BytesIO(b"MZ"), "application/octet-stream"))],
    )
    assert bad_up.status_code == 400

    # 5. File details, preview token, download, and Range streaming
    det_res = client.get(f"/api/files/{file_id}", headers=headers)
    assert det_res.status_code == 200
    preview_token = det_res.json()["file"]["preview_token"]

    dl_res = client.get(f"/api/files/{file_id}/content?download=1", headers=headers)
    assert dl_res.status_code == 200
    assert dl_res.content == secret_payload

    range_res = client.get(
        f"/api/files/{file_id}/content?preview_token={preview_token}",
        headers={"Range": "bytes=0-11"},
    )
    assert range_res.status_code == 206
    assert range_res.content == secret_payload[:12]

    # 6. Calendar & Notes
    note_res = client.post(
        "/api/notes",
        headers=headers,
        json={
            "title": "Dec 7 Reflection",
            "content": "Backed up college records.",
            "entry_date": "2026-12-07",
        },
    )
    assert note_res.status_code == 201

    cal_res = client.get("/api/files/calendar?year=2026&month=12", headers=headers)
    assert cal_res.status_code == 200
    day_entry = cal_res.json()["days"]["2026-12-07"]
    assert len(day_entry["files"]) == 1
    assert len(day_entry["notes"]) == 1

    # 7. Search & Filters + Stats
    search_res = client.get("/api/files?q=transcripts", headers=headers)
    assert search_res.json()["total"] == 1

    stats_res = client.get("/api/files/stats?local_today=2026-12-07", headers=headers)
    assert stats_res.status_code == 200
    assert stats_res.json()["total_documents"] == 1
    assert stats_res.json()["total_files"] == 1

    # 8. Custom Folder + Move + Delete Custom Folder -> moves to Others
    custom_cat_res = client.post(
        "/api/categories",
        headers=headers,
        json={"name": "Travel Archive", "color": "#06B6D4"},
    )
    assert custom_cat_res.status_code == 201
    custom_cat_id = custom_cat_res.json()["category"]["id"]

    mv_res = client.patch(
        f"/api/files/{file_id}",
        headers=headers,
        json={"category_id": custom_cat_id, "name": "Renamed College Doc.txt"},
    )
    assert mv_res.status_code == 200
    assert mv_res.json()["file"]["category_name"] == "Travel Archive"

    del_cat = client.delete(f"/api/categories/{custom_cat_id}", headers=headers)
    assert del_cat.status_code == 200
    after_del = client.get(f"/api/files/{file_id}", headers=headers).json()["file"]
    assert after_del["category_name"] == "Others"

    # 9. Export Metadata & Full Backup ZIP
    meta_res = client.get("/api/vault/export-metadata", headers=headers)
    assert meta_res.status_code == 200
    assert meta_res.json()["app"] == "SECRET VAULT"

    backup_res = client.get("/api/vault/backup", headers=headers)
    assert backup_res.status_code == 200
    backup_bytes = backup_res.content
    with zipfile.ZipFile(io.BytesIO(backup_bytes), "r") as zf:
        assert "manifest.json" in zf.namelist()
        assert f"files/{uploaded['storage_key']}" in zf.namelist()

    # 10. Trash -> Restore -> Trash -> Permanent Delete -> Restore from Backup
    assert client.post(f"/api/files/{file_id}/trash", headers=headers).status_code == 200
    assert client.get("/api/files", headers=headers).json()["total"] == 0
    assert client.get("/api/files?trashed=true", headers=headers).json()["total"] == 1

    assert client.post(f"/api/files/{file_id}/restore", headers=headers).status_code == 200
    assert client.get("/api/files", headers=headers).json()["total"] == 1

    assert client.delete(f"/api/files/{file_id}", headers=headers).status_code == 200
    assert not enc_file.exists()

    restore_res = client.post(
        "/api/vault/restore",
        headers=headers,
        files={"backup_file": ("backup.zip", io.BytesIO(backup_bytes), "application/zip")},
    )
    assert restore_res.status_code == 200
    assert restore_res.json()["restored_files"] == 1
    assert client.get("/api/files", headers=headers).json()["total"] == 1

    # 11. Change Password & Recovery Key Reset & Logout
    chg_res = client.post(
        "/api/auth/change-password",
        headers=headers,
        json={"current_pin": "VaultPass#2026", "new_pin": "NewMaster#99"},
    )
    assert chg_res.status_code == 200

    # Logout revokes session
    assert client.post("/api/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/files", headers=headers).status_code == 401

    # Recover using recovery key
    rec_res = client.post(
        "/api/auth/recover",
        json={"recovery_key": recovery_key, "new_pin": "Recovered#77"},
    )
    assert rec_res.status_code == 200
    new_token = rec_res.json()["token"]
    assert client.get("/api/files", headers={"Authorization": f"Bearer {new_token}"}).status_code == 200

    # Wrong login triggers lockout after 3 attempts
    bad1 = client.post("/api/auth/login", json={"pin": "wrong1"})
    bad2 = client.post("/api/auth/login", json={"pin": "wrong2"})
    bad3 = client.post("/api/auth/login", json={"pin": "wrong3"})
    assert bad1.status_code == 401
    assert bad2.status_code == 401
    assert bad3.status_code == 401
    locked = client.post("/api/auth/login", json={"pin": "Recovered#77"})
    assert locked.status_code == 429
