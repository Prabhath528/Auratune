"""
Shared helpers for saving uploaded files (images / audio) to disk.
"""
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from .config import settings


def _validate_and_save(file: UploadFile, folder: Path, allowed_ext: set, max_mb: int, url_prefix: str) -> str:
    ext = Path(file.filename or "").suffix.lower()
    if ext not in allowed_ext:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(allowed_ext))}",
        )

    contents = file.file.read()
    size_mb = len(contents) / (1024 * 1024)
    if size_mb > max_mb:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File is too large ({size_mb:.1f}MB). Max allowed is {max_mb}MB.",
        )

    new_name = f"{uuid.uuid4().hex}{ext}"
    dest_path = folder / new_name
    with open(dest_path, "wb") as f:
        f.write(contents)

    return f"{url_prefix}/{new_name}"


def save_image(file: UploadFile) -> str:
    """Saves an image (thumbnail / profile pic / cover pic). Returns a public URL."""
    return _validate_and_save(
        file, settings.IMAGE_DIR, settings.ALLOWED_IMAGE_EXT, settings.MAX_IMAGE_SIZE_MB,
        url_prefix="/uploads/images",
    )


def save_audio(file: UploadFile) -> str:
    """Saves an audio file to the PROTECTED audio folder.
    Returns a relative path (not a public URL) since streaming requires login."""
    public_url = _validate_and_save(
        file, settings.AUDIO_DIR, settings.ALLOWED_AUDIO_EXT, settings.MAX_AUDIO_SIZE_MB,
        url_prefix="audio",  # not mounted publicly, just used to derive the filename
    )
    return public_url.split("/")[-1]  # just the filename, stored in tracks.audio_path
