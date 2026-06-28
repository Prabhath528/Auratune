"""
Pydantic schemas used for request validation and API responses.
"""
from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr, Field, ConfigDict


# ---------------- Auth ----------------

class SignupRequest(BaseModel):
    first_name: str = Field(min_length=1, max_length=100)
    last_name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=100)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


# ---------------- Users ----------------

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    first_name: str
    last_name: str
    email: EmailStr
    is_creator: bool
    profile_pic_url: Optional[str] = None
    cover_pic_url: Optional[str] = None
    bio: Optional[str] = None
    channel_name: Optional[str] = None


class UserUpdateRequest(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    bio: Optional[str] = None


class BecomeCreatorRequest(BaseModel):
    channel_name: str = Field(min_length=2, max_length=150)
    description: Optional[str] = None


# ---------------- Tags ----------------

class TagOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str


# ---------------- Tracks ----------------

class TrackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: Optional[str] = None
    thumbnail_url: Optional[str] = None
    weather_type: str
    duration_seconds: Optional[int] = None
    play_count: int
    created_at: datetime
    creator_id: int
    creator_name: Optional[str] = None
    tags: List[str] = []


class TrackUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    weather_type: Optional[str] = None
    tags: Optional[List[str]] = None


# ---------------- Playlists ----------------

class PlaylistCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    description: Optional[str] = None
    is_public: bool = True


class PlaylistOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: Optional[str] = None
    cover_url: Optional[str] = None
    is_public: bool
    created_at: datetime
    track_count: int = 0


class PlaylistDetailOut(PlaylistOut):
    tracks: List[TrackOut] = []


class AddTrackToPlaylistRequest(BaseModel):
    track_id: int


# ---------------- Weather ----------------

class WeatherOut(BaseModel):
    temperature_c: float
    weather_code: int
    is_day: bool
    mood: str
    description: str
