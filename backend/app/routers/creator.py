"""
Creator Studio: upload tracks (audio + thumbnail + title + description +
weather type + tags), edit/delete them, and see your own channel's uploads.
Every endpoint here requires an account that has already become a creator
(see users.py: POST /users/me/become-creator).
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..deps import require_creator
from ..utils import save_audio, save_image

router = APIRouter(prefix="/creator", tags=["creator"])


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
        creator_name=track.creator.channel.channel_name if track.creator.channel else None,
        tags=[t.name for t in track.tags],
    )


def _get_or_create_tags(db: Session, tag_names: List[str]) -> List[models.Tag]:
    tags = []
    for raw in tag_names:
        name = raw.strip().lower()
        if not name:
            continue
        tag = db.query(models.Tag).filter(models.Tag.name == name).first()
        if not tag:
            tag = models.Tag(name=name)
            db.add(tag)
            db.flush()
        tags.append(tag)
    return tags


@router.get("/tracks", response_model=List[schemas.TrackOut])
def my_tracks(
    current_user: models.User = Depends(require_creator),
    db: Session = Depends(get_db),
):
    tracks = (
        db.query(models.Track)
        .filter(models.Track.creator_id == current_user.id)
        .order_by(models.Track.created_at.desc())
        .all()
    )
    return [_track_to_out(t) for t in tracks]


@router.post("/tracks", response_model=schemas.TrackOut, status_code=status.HTTP_201_CREATED)
def upload_track(
    title: str = Form(...),
    description: Optional[str] = Form(None),
    weather_type: str = Form("any"),
    tags: str = Form(""),  # comma separated, e.g. "chill,acoustic,evening"
    audio: UploadFile = File(...),
    thumbnail: Optional[UploadFile] = File(None),
    current_user: models.User = Depends(require_creator),
    db: Session = Depends(get_db),
):
    from ..config import settings
    if weather_type not in settings.WEATHER_TYPES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid weather type.")

    audio_filename = save_audio(audio)
    thumbnail_url = save_image(thumbnail) if thumbnail else None

    track = models.Track(
        creator_id=current_user.id,
        title=title,
        description=description,
        audio_path=audio_filename,
        thumbnail_url=thumbnail_url,
        weather_type=weather_type,
    )
    tag_names = [t for t in tags.split(",") if t.strip()]
    track.tags = _get_or_create_tags(db, tag_names)

    db.add(track)
    db.commit()
    db.refresh(track)
    return _track_to_out(track)


@router.put("/tracks/{track_id}", response_model=schemas.TrackOut)
def update_track(
    track_id: int,
    payload: schemas.TrackUpdateRequest,
    current_user: models.User = Depends(require_creator),
    db: Session = Depends(get_db),
):
    track = db.query(models.Track).filter(models.Track.id == track_id).first()
    if not track or track.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Track not found.")

    if payload.title is not None:
        track.title = payload.title
    if payload.description is not None:
        track.description = payload.description
    if payload.weather_type is not None:
        track.weather_type = payload.weather_type
    if payload.tags is not None:
        track.tags = _get_or_create_tags(db, payload.tags)

    db.commit()
    db.refresh(track)
    return _track_to_out(track)


@router.post("/tracks/{track_id}/thumbnail", response_model=schemas.TrackOut)
def update_thumbnail(
    track_id: int,
    file: UploadFile = File(...),
    current_user: models.User = Depends(require_creator),
    db: Session = Depends(get_db),
):
    track = db.query(models.Track).filter(models.Track.id == track_id).first()
    if not track or track.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Track not found.")

    track.thumbnail_url = save_image(file)
    db.commit()
    db.refresh(track)
    return _track_to_out(track)


@router.delete("/tracks/{track_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_track(
    track_id: int,
    current_user: models.User = Depends(require_creator),
    db: Session = Depends(get_db),
):
    track = db.query(models.Track).filter(models.Track.id == track_id).first()
    if not track or track.creator_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Track not found.")
    db.delete(track)
    db.commit()
    return None


@router.get("/stats")
def my_stats(
    current_user: models.User = Depends(require_creator),
    db: Session = Depends(get_db),
):
    tracks = db.query(models.Track).filter(models.Track.creator_id == current_user.id).all()
    total_plays = sum(t.play_count for t in tracks)
    return {
        "track_count": len(tracks),
        "total_plays": total_plays,
        "channel_name": current_user.channel.channel_name if current_user.channel else None,
    }
