"""
MusiCrate backend entry point.

Run with:
    uvicorn app.main:app --reload

Serves:
  - /api/...            -> JSON API (see routers/)
  - /uploads/images/... -> public static images (thumbnails, profile/cover pics)
  - /                   -> the frontend (static HTML/CSS/JS)

Audio files are intentionally NOT served as static files -- they only come
through /api/tracks/{id}/stream, which requires a logged-in user.
"""
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .database import Base, engine
from . import models  # noqa: F401  (ensures models are registered before create_all)
from .routers import auth, users, tracks, creator, playlists, search, weather

BASE_DIR = Path(__file__).resolve().parent.parent          # backend/
FRONTEND_DIR = BASE_DIR.parent / "frontend"                  # project_root/frontend

app = FastAPI(title="MusiCrate API")

# Permissive CORS so the API also works if you ever run the frontend
# separately (e.g. a Live Server on another port) instead of through
# this app's own static file serving. Not needed for the normal setup
# described in README.md, where everything is served from one origin.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    # Convenience for first run -- safe to leave in for a student/demo project.
    # If you'd rather manage the schema purely through schema.sql, you can
    # delete this block; it only creates tables that don't already exist.
    try:
        Base.metadata.create_all(bind=engine)
    except Exception as exc:  # pragma: no cover
        print(f"[startup] Could not auto-create tables ({exc}). "
              f"Make sure MySQL is running in XAMPP and schema.sql has been imported.")


# ---- JSON API ----
app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(tracks.router, prefix="/api")
app.include_router(creator.router, prefix="/api")
app.include_router(playlists.router, prefix="/api")
app.include_router(search.router, prefix="/api")
app.include_router(weather.router, prefix="/api")


@app.get("/api/health")
def health_check():
    return {"status": "ok"}


# ---- Public static images (thumbnails / profile / cover pics) ----
app.mount("/uploads/images", StaticFiles(directory=str(settings.IMAGE_DIR)), name="images")

# ---- Frontend (must be mounted LAST so it doesn't swallow /api or /uploads) ----
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
