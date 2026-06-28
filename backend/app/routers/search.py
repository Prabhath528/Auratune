"""
Search bar backend: matches track title/description plus tags.
Public endpoint -- browsing/search doesn't require an account, only playback does.
"""
from typing import List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import or_

from .. import models, schemas
from ..database import get_db

router = APIRouter(prefix="/search", tags=["search"])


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
        creator_name=track.creator.channel.channel_name if track.creator and track.creator.channel else None,
        tags=[t.name for t in track.tags],
    )


@router.get("", response_model=List[schemas.TrackOut])
def search_tracks(
    q: Optional[str] = Query(None, description="Free-text search over title, description and tags"),
    weather_type: Optional[str] = None,
    limit: int = Query(30, le=100),
    db: Session = Depends(get_db),
):
    query = db.query(models.Track)

    if weather_type:
        query = query.filter(models.Track.weather_type == weather_type)

    if q:
        like = f"%{q.strip()}%"
        query = (
            query.outerjoin(models.Track.tags)
            .filter(
                or_(
                    models.Track.title.ilike(like),
                    models.Track.description.ilike(like),
                    models.Tag.name.ilike(like),
                )
            )
            .distinct()
        )

    tracks = query.order_by(models.Track.play_count.desc()).limit(limit).all()
    return [_track_to_out(t) for t in tracks]


@router.get("/tags", response_model=List[schemas.TagOut])
def list_tags(db: Session = Depends(get_db)):
    tags = db.query(models.Tag).order_by(models.Tag.name).all()
    return tags
