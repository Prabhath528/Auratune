"""
User profile: update bio/name, upload profile + cover pictures,
and the "become a creator" upgrade (listener -> creator).
"""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session

from .. import models, schemas
from ..database import get_db
from ..deps import get_current_user
from ..utils import save_image

router = APIRouter(prefix="/users", tags=["users"])


def _user_to_out(user: models.User) -> schemas.UserOut:
    return schemas.UserOut(
        id=user.id,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
        is_creator=user.is_creator,
        profile_pic_url=user.profile_pic_url,
        cover_pic_url=user.cover_pic_url,
        bio=user.bio,
        channel_name=user.channel.channel_name if user.channel else None,
    )


@router.get("/me", response_model=schemas.UserOut)
def get_me(current_user: models.User = Depends(get_current_user)):
    return _user_to_out(current_user)


@router.put("/me", response_model=schemas.UserOut)
def update_me(
    payload: schemas.UserUpdateRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.first_name is not None:
        current_user.first_name = payload.first_name
    if payload.last_name is not None:
        current_user.last_name = payload.last_name
    if payload.bio is not None:
        current_user.bio = payload.bio
    db.commit()
    db.refresh(current_user)
    return _user_to_out(current_user)


@router.post("/me/profile-pic", response_model=schemas.UserOut)
def upload_profile_pic(
    file: UploadFile = File(...),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.profile_pic_url = save_image(file)
    db.commit()
    db.refresh(current_user)
    return _user_to_out(current_user)


@router.post("/me/cover-pic", response_model=schemas.UserOut)
def upload_cover_pic(
    file: UploadFile = File(...),
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.cover_pic_url = save_image(file)
    db.commit()
    db.refresh(current_user)
    return _user_to_out(current_user)


@router.post("/me/become-creator", response_model=schemas.UserOut)
def become_creator(
    payload: schemas.BecomeCreatorRequest,
    current_user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.is_creator:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You're already a creator.")

    channel = models.CreatorChannel(
        user_id=current_user.id,
        channel_name=payload.channel_name,
        description=payload.description,
    )
    current_user.is_creator = True
    db.add(channel)
    db.commit()
    db.refresh(current_user)
    return _user_to_out(current_user)


@router.get("/{user_id}", response_model=schemas.UserOut)
def get_public_profile(user_id: int, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    return _user_to_out(user)
