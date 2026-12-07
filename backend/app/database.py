from typing import Optional
from pymongo import MongoClient, ASCENDING, DESCENDING
from pymongo.database import Database
from pymongo.errors import PyMongoError
from .config import settings


class DatabaseManager:
    client: Optional[MongoClient] = None
    db: Optional[Database] = None

    def connect(self) -> Database:
        if self.client is None or self.db is None:
            self.client = MongoClient(
                settings.mongodb_uri,
                serverSelectionTimeoutMS=5000,
            )
            self.db = self.client[settings.mongodb_db_name]
            self.ensure_indexes()
        return self.db

    def get_db(self) -> Database:
        if self.db is None:
            return self.connect()
        return self.db

    def ping(self) -> bool:
        try:
            db = self.get_db()
            db.command("ping")
            return True
        except PyMongoError:
            return False

    def ensure_indexes(self) -> None:
        if self.db is None:
            return
        # Users (single-owner or multi-vault ready)
        self.db.users.create_index([("vault_id", ASCENDING)], unique=True)

        # Sessions
        self.db.sessions.create_index([("token_hash", ASCENDING)], unique=True)
        self.db.sessions.create_index([("user_id", ASCENDING)])
        self.db.sessions.create_index([("last_activity_at", DESCENDING)])

        # Files
        self.db.files.create_index([("user_id", ASCENDING), ("is_trashed", ASCENDING), ("entry_date", DESCENDING)])
        self.db.files.create_index([("user_id", ASCENDING), ("category_id", ASCENDING)])
        self.db.files.create_index([("user_id", ASCENDING), ("upload_at", DESCENDING)])
        self.db.files.create_index([("user_id", ASCENDING), ("file_group", ASCENDING)])
        self.db.files.create_index([("storage_key", ASCENDING)], unique=True)

        # Categories
        self.db.categories.create_index([("user_id", ASCENDING), ("slug", ASCENDING)], unique=True)

        # Notes
        self.db.notes.create_index([("user_id", ASCENDING), ("entry_date", DESCENDING)])

        # Audit logs
        self.db.audit_logs.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])

    def close(self) -> None:
        if self.client is not None:
            self.client.close()
            self.client = None
            self.db = None


db_manager = DatabaseManager()


def get_db() -> Database:
    return db_manager.get_db()
