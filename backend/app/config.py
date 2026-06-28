"""
App configuration, loaded from environment variables / .env file.
"""
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent  # backend/
load_dotenv(BASE_DIR / ".env")


def _get_bool(name: str, default: bool) -> bool:
    val = os.getenv(name)
    if val is None:
        return default
    return val.strip().lower() in ("1", "true", "yes", "on")


class Settings:
    DATABASE_URL: str = os.getenv(
        "DATABASE_URL", "mysql+pymysql://root:@localhost:3306/musicrate"
    )
    SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-secret-change-me")
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080"))

    UPLOAD_DIR: Path = BASE_DIR / os.getenv("UPLOAD_DIR", "uploads")
    IMAGE_DIR: Path = UPLOAD_DIR / "images"
    AUDIO_DIR: Path = UPLOAD_DIR / "audio"

    MAX_AUDIO_SIZE_MB: int = int(os.getenv("MAX_AUDIO_SIZE_MB", "30"))
    MAX_IMAGE_SIZE_MB: int = int(os.getenv("MAX_IMAGE_SIZE_MB", "5"))

    ALLOWED_AUDIO_EXT = {".mp3", ".wav", ".ogg", ".m4a"}
    ALLOWED_IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}

    WEATHER_TYPES = [
        "sunny", "cloudy", "rainy", "snowy", "stormy", "clear_night", "any"
    ]


settings = Settings()

# Make sure upload folders exist on startup.
settings.IMAGE_DIR.mkdir(parents=True, exist_ok=True)
settings.AUDIO_DIR.mkdir(parents=True, exist_ok=True)
