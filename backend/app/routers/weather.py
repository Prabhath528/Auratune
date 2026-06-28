"""
Standalone weather endpoint -- powers the small weather widget on the
Home page. Track suggestions based on weather live in tracks.py (/tracks/suggested)
so the frontend can ask for both in two calls, or just the widget alone.
"""
from fastapi import APIRouter, HTTPException, status

from .. import schemas
from ..weather_utils import fetch_current_weather

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("/current", response_model=schemas.WeatherOut)
async def get_current_weather(lat: float, lon: float):
    try:
        data = await fetch_current_weather(lat, lon)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Couldn't reach the weather service. Try again in a moment.",
        )
    return schemas.WeatherOut(**data)
