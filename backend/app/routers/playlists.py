"""
Playlists -- create your own, add/remove tracks, set a thumbnail.
Creating a playlist or modifying one always requires login.
Viewing a public playlist by id does not.
"""
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..deps import get_current_user
from ..utils import save_image

router = APIRouter(prefix="/playlists", tags=["playlists"])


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


def _playlist_to_out(playlist: models.Playlist) -> schemas.PlaylistOut:
    return schemas.PlaylistOut(
        id=playlist.id,
        title=playlist.title,
        description=playlist.description,
        cover_url=playlist.cover_url,
        is_public=playlist.is_public,
        created_at=playlist.created_at,
        track_count=len(playlist.track_links),
    )


@router.get("/mine", response_model=List[schemas.PlaylistOut])
def my_playlists(
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlists = (
        db.query(models.Playlist)
        .filter(models.Playlist.user_id == current_user.id)
        .order_by(models.Playlist.created_at.desc())
        .all()
    )
    return [_playlist_to_out(p) for p in playlists]


@router.post("", response_model=schemas.PlaylistOut, status_code=status.HTTP_201_CREATED)
def create_playlist(
    payload: schemas.PlaylistCreateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist = models.Playlist(
        user_id=current_user.id,
        title=payload.title,
        description=payload.description,
        is_public=payload.is_public,
    )
    db.add(playlist)
    db.commit()
    db.refresh(playlist)
    return _playlist_to_out(playlist)


@router.get("/{playlist_id}", response_model=schemas.PlaylistDetailOut)
def get_playlist(playlist_id: int, db: Session = Depends(get_db)):
    playlist = db.query(models.Playlist).filter(models.Playlist.id == playlist_id).first()
    if not playlist:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")
    base = _playlist_to_out(playlist)
    tracks = [_track_to_out(link.track) for link in playlist.track_links]
    return schemas.PlaylistDetailOut(**base.model_dump(), tracks=tracks)


@router.put("/{playlist_id}", response_model=schemas.PlaylistOut)
def update_playlist(
    playlist_id: int,
    payload: schemas.PlaylistCreateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist = db.query(models.Playlist).filter(models.Playlist.id == playlist_id).first()
    if not playlist or playlist.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")
    playlist.title = payload.title
    playlist.description = payload.description
    playlist.is_public = payload.is_public
    db.commit()
    db.refresh(playlist)
    return _playlist_to_out(playlist)


@router.post("/{playlist_id}/cover", response_model=schemas.PlaylistOut)
def update_cover(
    playlist_id: int,
    file: UploadFile = File(...),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist = db.query(models.Playlist).filter(models.Playlist.id == playlist_id).first()
    if not playlist or playlist.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")
    playlist.cover_url = save_image(file)
    db.commit()
    db.refresh(playlist)
    return _playlist_to_out(playlist)


@router.delete("/{playlist_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_playlist(
    playlist_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist = db.query(models.Playlist).filter(models.Playlist.id == playlist_id).first()
    if not playlist or playlist.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")
    db.delete(playlist)
    db.commit()
    return None


@router.post("/{playlist_id}/tracks", status_code=status.HTTP_204_NO_CONTENT)
def add_track(
    playlist_id: int,
    payload: schemas.AddTrackToPlaylistRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist = db.query(models.Playlist).filter(models.Playlist.id == playlist_id).first()
    if not playlist or playlist.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")

    track = db.query(models.Track).filter(models.Track.id == payload.track_id).first()
    if not track:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Track not found.")

    exists = (
        db.query(models.PlaylistTrack)
        .filter_by(playlist_id=playlist_id, track_id=payload.track_id)
        .first()
    )
    if exists:
        return None

    next_position = len(playlist.track_links)
    db.add(models.PlaylistTrack(playlist_id=playlist_id, track_id=payload.track_id, position=next_position))
    db.commit()
    return None


@router.delete("/{playlist_id}/tracks/{track_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_track(
    playlist_id: int,
    track_id: int,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    playlist = db.query(models.Playlist).filter(models.Playlist.id == playlist_id).first()
    if not playlist or playlist.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Playlist not found.")

    db.query(models.PlaylistTrack).filter_by(playlist_id=playlist_id, track_id=track_id).delete()
    db.commit()
    return None
