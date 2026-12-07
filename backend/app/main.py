from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .database import db_manager
from .routers import (
    auth_router,
    categories_router,
    files_router,
    notes_router,
    vault_router,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        db_manager.connect()
    except Exception as exc:
        # Allow app boot and surface clear status on health endpoint if MongoDB starts slightly later
        print(f"[SECRET VAULT] Warning: MongoDB connection deferred ({exc})")
    yield
    db_manager.close()


app = FastAPI(
    title="SECRET VAULT API",
    description="Private Digital Diary & Encrypted Document Locker REST API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Range"],
    expose_headers=["Content-Disposition", "Content-Range", "Accept-Ranges"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/api/health")
def health_check():
    mongo_ok = db_manager.ping()
    return {
        "status": "ok" if mongo_ok else "degraded",
        "mongodb": "connected" if mongo_ok else "unreachable",
        "storage_backend": settings.storage_backend,
    }


app.include_router(auth_router.router)
app.include_router(categories_router.router)
app.include_router(files_router.router)
app.include_router(notes_router.router)
app.include_router(vault_router.router)
