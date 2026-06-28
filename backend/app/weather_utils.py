"""
Live weather lookup + mapping to the app's mood categories.

Uses Open-Meteo (https://open-meteo.com) because it is free, has no API key,
and has generous CORS/usage terms for this kind of project. We call it from
the backend (not the browser) so the key-less endpoint is the only thing
that ever needs the user's coordinates.
"""
import httpx

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

# WMO weather codes -> app mood. See https://open-meteo.com/en/docs for the full table.
_CODE_DESCRIPTIONS = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Foggy",
    51: "Light drizzle",
    53: "Drizzle",
    55: "Heavy drizzle",
    56: "Freezing drizzle",
    57: "Freezing drizzle",
    61: "Light rain",
    63: "Rain",
    65: "Heavy rain",
    66: "Freezing rain",
    67: "Freezing rain",
    71: "Light snow",
    73: "Snow",
    75: "Heavy snow",
    77: "Snow grains",
    80: "Light showers",
    81: "Showers",
    82: "Violent showers",
    85: "Snow showers",
    86: "Snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with hail",
    99: "Thunderstorm with hail",
}


def code_to_mood(weather_code: int, is_day: bool) -> str:
    if weather_code == 0:
        return "sunny" if is_day else "clear_night"
    if weather_code in (1, 2, 3, 45, 48):
        return "cloudy"
    if weather_code in (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82):
        return "rainy"
    if weather_code in (71, 73, 75, 77, 85, 86):
        return "snowy"
    if weather_code in (95, 96, 99):
        return "stormy"
    return "any"


async def fetch_current_weather(lat: float, lon: float) -> dict:
    """Returns dict: temperature_c, weather_code, is_day, mood, description."""
    params = {
        "latitude": lat,
        "longitude": lon,
        "current_weather": "true",
    }
    async with httpx.AsyncClient(timeout=8.0) as client:
        resp = await client.get(OPEN_METEO_URL, params=params)
        resp.raise_for_status()
        data = resp.json()

    current = data.get("current_weather", {})
    code = int(current.get("weathercode", 0))
    is_day = bool(current.get("is_day", 1))
    mood = code_to_mood(code, is_day)

    return {
        "temperature_c": float(current.get("temperature", 0.0)),
        "weather_code": code,
        "is_day": is_day,
        "mood": mood,
        "description": _CODE_DESCRIPTIONS.get(code, "Unknown"),
    }
