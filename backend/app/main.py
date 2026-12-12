import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from .db import engine
from .deps import UPLOAD_DIR, get_db, planner
from .models import Base
from .routes import assistant, auth, intel, trips


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="AI Travel Guide API", version="0.2.0", lifespan=lifespan)
Base.metadata.create_all(bind=engine)


def _ensure_sqlite_columns() -> None:
    """Apply additive SQLite schema columns for local dev databases without migrations."""
    migrations = [
        ("trips", "owner_id", "VARCHAR(36)"),
        ("users", "profile_json", "JSON NOT NULL DEFAULT '{}'"),
        ("trips", "checklist_json", "JSON NOT NULL DEFAULT '[]'"),
        ("trips", "journal_json", "JSON NOT NULL DEFAULT '[]'"),
        ("users", "reset_nonce", "VARCHAR(64)"),
        ("users", "reset_expires_at", "DATETIME"),
    ]
    try:
        if engine.dialect.name != "sqlite":
            return
        with engine.connect() as conn:
            table_cols: dict[str, set[str]] = {}
            for table, column, definition in migrations:
                if table not in table_cols:
                    rows = conn.execute(text(f"PRAGMA table_info('{table}')")).fetchall()
                    table_cols[table] = {row[1] for row in rows}
                if column not in table_cols[table]:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {definition}"))
                    table_cols[table].add(column)
            conn.commit()
    except Exception:
        pass


_ensure_sqlite_columns()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:8000,http://127.0.0.1:8000",
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router = APIRouter()
api_router.include_router(intel.router)
api_router.include_router(auth.router)
api_router.include_router(trips.router)
api_router.include_router(assistant.router)

# Serve uploaded media files
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

# Include API routes under /api and root alias
app.include_router(api_router, prefix="/api")
app.include_router(api_router, prefix="", include_in_schema=False)


def mount_spa(target_app: FastAPI, static_dir: Path) -> None:
    """Serve built SPA assets and fall back to index.html for client-side routes."""
    resolved_root = static_dir.resolve()
    index_file = resolved_root / "index.html"
    if not resolved_root.exists() or not index_file.is_file():
        return

    @target_app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        normalized = full_path.lstrip("/")
        if (
            normalized == "api"
            or normalized.startswith("api/")
            or normalized == "uploads"
            or normalized.startswith("uploads/")
        ):
            raise HTTPException(status_code=404, detail="Not Found")

        if normalized:
            candidate = (resolved_root / normalized).resolve()
            if candidate.is_relative_to(resolved_root) and candidate.is_file():
                return FileResponse(candidate)

        return FileResponse(index_file)


STATIC_DIR = Path(__file__).resolve().parent.parent / "static"
mount_spa(app, STATIC_DIR)

__all__ = ["app", "api_router", "get_db", "planner", "UPLOAD_DIR", "mount_spa"]
