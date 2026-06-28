"""
Browsing tracks is public (no login needed) so the Home page works before
signing in -- matching the "view like Spotify" requirement. Actually
PLAYING audio (the /stream endpoint) requires a logged-in account, which is
the "no account, no playback" rule.
"""
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import or_

from .. import models, schemas
from ..config import settings
from ..database import get_db
from ..deps import get_current_user, get_current_user_optional
from ..weather_utils import fetch_current_weather

router = APIRouter(prefix="/tracks", tags=["tracks"])


def _track_to_out(track: models.Track) -> schemas.TrackOut:
    return schemas.TrackOut(
        id=track.id,
        title=track.title,
        description=track.description,
        thumbnail_url=track.thumbnail_url,
        weather_type=track.weather_type,
        duration_seconds=track.duration_seconds,
        play_count=track.play_count,
        created_at=track.created_at,
        creator_id=track.creator_id,
        creator_name=(track.creator.channel.channel_name if track.creator and track.creator.channel else
                      (f"{track.creator.first_name} {track.creator.last_name}" if track.creator else None)),
        tags=[t.name for t in track.tags],
    )


@router.get("", response_model=List[schemas.TrackOut])
def browse_tracks(
    weather_type: Optional[str] = None,
    limit: int = Query(40, le=100),
    db: Session = Depends(get_db),
):
    q = db.query(models.Track)
    if weather_type:
        q = q.filter(or_(models.Track.weather_type == weather_type, models.Track.weather_type == "any"))
    tracks = q.order_by(models.Track.created_at.desc()).limit(limit).all()
    return [_track_to_out(t) for t in tracks]


@router.get("/new-releases", response_model=List[schemas.TrackOut])
def new_releases(limit: int = Query(10, le=50), db: Session = Depends(get_db)):
    tracks = db.query(models.Track).order_by(models.Track.created_at.desc()).limit(limit).all()
    return [_track_to_out(t) for t in tracks]


@router.get("/suggested", response_model=List[schemas.TrackOut])
async def suggested_tracks(
    lat: float,
    lon: float,
    limit: int = Query(12, le=50),
    db: Session = Depends(get_db),
):
    """The core 'weather mode' feature: looks up live weather for the
    user's coordinates, maps it to a mood, and returns matching tracks."""
    weather = await fetch_current_weather(lat, lon)
    mood = weather["mood"]

    tracks = (
        db.query(models.Track)
        .filter(or_(models.Track.weather_type == mood, models.Track.weather_type == "any"))
        .order_by(models.Track.play_count.desc())
        .limit(limit)
        .all()
    )
    return [_track_to_out(t) for t in tracks]


@router.get("/recently-played", response_model=List[schemas.TrackOut])
def recently_played(
    limit: int = Query(10, le=50),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    history = (
        db.query(models.PlayHistory)
        .filter(models.PlayHistory.user_id == current_user.id)
        .order_by(models.PlayHistory.played_at.desc())
        .limit(limit)
        .all()
    )
    seen = set()
    out = []
    for h in history:
        if h.track_id in seen:
            continue
        seen.add(h.track_id)
        out.append(_track_to_out(h.track))
    return out


@router.get("/{track_id}", response_model=schemas.TrackOut)
def get_track(track_id: int, db: Session = Depends(get_db)):
    track = db.query(models.Track).filter(models.Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Track not found.")
    return _track_to_out(track)


@router.post("/{track_id}/play", status_code=status.HTTP_204_NO_CONTENT)
def log_play(
    track_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Requires login -- this is also the gate that proves an account exists
    before any playback is allowed."""
    track = db.query(models.Track).filter(models.Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Track not found.")
    track.play_count += 1
    db.add(models.PlayHistory(user_id=current_user.id, track_id=track_id))
    db.commit()
    return None


@router.get("/{track_id}/stream")
def stream_track(
    track_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The actual audio bytes. Locked behind login on purpose."""
    track = db.query(models.Track).filter(models.Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Track not found.")

    file_path: Path = settings.AUDIO_DIR / track.audio_path
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file is missing on the server.")

    return FileResponse(path=str(file_path), media_type="audio/mpeg", filename=file_path.name)


# ---------------- Favorites ----------------

@router.post("/{track_id}/favorite", status_code=status.HTTP_204_NO_CONTENT)
def add_favorite(
    track_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    exists = db.query(models.Favorite).filter_by(user_id=current_user.id, track_id=track_id).first()
    if not exists:
        db.add(models.Favorite(user_id=current_user.id, track_id=track_id))
        db.commit()
    return None


@router.delete("/{track_id}/favorite", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(
    track_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(models.Favorite).filter_by(user_id=current_user.id, track_id=track_id).delete()
    db.commit()
    return None


@router.get("/favorites/mine", response_model=List[schemas.TrackOut])
def my_favorites(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    favs = db.query(models.Favorite).filter_by(user_id=current_user.id).all()
    return [_track_to_out(f.track) for f in favs]
