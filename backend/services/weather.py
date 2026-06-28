from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import httpx


OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
OPEN_METEO_GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"


class WeatherLookupError(RuntimeError):
    """Raised when live weather data cannot be fetched or parsed."""


def _clamp_int(value: int, minimum: int, maximum: int) -> int:
    return max(minimum, min(maximum, value))


def _round(value: Any) -> int | None:
    if isinstance(value, (int, float)):
        return round(value)
    return None


def _at(values: Any, index: int) -> Any:
    if not isinstance(values, list) or index >= len(values):
        return None
    return values[index]


def weather_condition(code: int | None) -> str:
    if code == 0:
        return "Clear"
    if code in {1, 2}:
        return "Partly cloudy"
    if code == 3:
        return "Cloudy"
    if code in {45, 48}:
        return "Fog"
    if code is not None and 51 <= code <= 67:
        return "Drizzle"
    if code is not None and 71 <= code <= 77:
        return "Snow"
    if code is not None and 80 <= code <= 82:
        return "Rain showers"
    if code is not None and code >= 95:
        return "Thunderstorm"
    return "Unknown"


def _risk_flags(payload: dict[str, Any]) -> list[str]:
    flags: list[str] = []
    current = payload.get("current") or {}
    daily = payload.get("daily") or []

    wind = current.get("wind_speed_kmh")
    humidity = current.get("humidity_pct")
    temp = current.get("temperature_c")
    rain_today = None
    if daily:
        rain_today = daily[0].get("precipitation_probability_pct")

    if isinstance(wind, int) and wind >= 18:
        flags.append("High wind: avoid spraying unless the product label allows it.")
    if isinstance(rain_today, int) and rain_today >= 60:
        flags.append("Rain likely: avoid irrigation and avoid spraying before rainfall.")
    if isinstance(humidity, int) and humidity >= 80:
        flags.append("High humidity: fungal disease pressure may be elevated.")
    if isinstance(temp, int) and temp >= 32:
        flags.append("Heat stress risk: check soil moisture and avoid midday spraying.")

    lows = [day.get("temperature_min_c") for day in daily[:3]]
    if any(isinstance(low, int) and low <= 2 for low in lows):
        flags.append("Cold/frost risk in the next 3 days: protect sensitive crops.")

    dry_days = [
        day
        for day in daily[:3]
        if isinstance(day.get("precipitation_probability_pct"), int)
        and day["precipitation_probability_pct"] <= 20
    ]
    if len(dry_days) >= 3:
        flags.append("Dry 3-day outlook: monitor irrigation needs.")

    return flags


async def geocode_location(location: str) -> tuple[float, float, str] | None:
    query = (location or "").strip()
    if not query:
        return None

    params = {
        "name": query,
        "count": 5,
        "language": "en",
        "format": "json",
    }
    async with httpx.AsyncClient(timeout=8.0) as client:
        response = await client.get(OPEN_METEO_GEOCODING_URL, params=params)
        response.raise_for_status()
        data = response.json()

    for item in data.get("results") or []:
        country_code = str(item.get("country_code") or "").upper()
        country = str(item.get("country") or "").lower()
        if country_code != "GE" and "georgia" not in country:
            continue
        latitude = item.get("latitude")
        longitude = item.get("longitude")
        if isinstance(latitude, (int, float)) and isinstance(longitude, (int, float)):
            name_parts = [
                item.get("name"),
                item.get("admin1"),
                item.get("country"),
            ]
            name = ", ".join(str(part) for part in name_parts if part)
            return float(latitude), float(longitude), name or query
    return None


async def fetch_weather_forecast(
    *,
    latitude: float | None = None,
    longitude: float | None = None,
    location: str | None = None,
    forecast_days: int = 5,
) -> dict[str, Any]:
    """
    Fetch current and forecast weather from Open-Meteo.

    Coordinates are preferred. When they are not available, `location` is geocoded and limited
    to Georgia results so the assistant does not accidentally use the wrong country.
    """
    resolved_location = (location or "").strip() or None
    if latitude is None or longitude is None:
        geocoded = await geocode_location(resolved_location or "")
        if not geocoded:
            raise WeatherLookupError("Coordinates or a recognizable Georgian location are required.")
        latitude, longitude, resolved_location = geocoded

    days = _clamp_int(int(forecast_days or 5), 1, 7)
    params = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m",
        "daily": (
            "weather_code,temperature_2m_max,temperature_2m_min,"
            "precipitation_probability_max,precipitation_sum,wind_speed_10m_max"
        ),
        "forecast_days": days,
        "timezone": "auto",
    }

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.get(OPEN_METEO_FORECAST_URL, params=params)
            response.raise_for_status()
            data = response.json()
    except httpx.HTTPError as exc:
        raise WeatherLookupError(f"Open-Meteo request failed: {exc}") from exc

    current_raw = data.get("current") or {}
    daily_raw = data.get("daily") or {}
    if not current_raw or not daily_raw:
        raise WeatherLookupError("Open-Meteo returned no usable weather data.")

    current_code = current_raw.get("weather_code")
    current = {
        "time": current_raw.get("time"),
        "condition": weather_condition(current_code if isinstance(current_code, int) else None),
        "weather_code": current_code,
        "temperature_c": _round(current_raw.get("temperature_2m")),
        "humidity_pct": _round(current_raw.get("relative_humidity_2m")),
        "wind_speed_kmh": _round(current_raw.get("wind_speed_10m")),
        "precipitation_mm": current_raw.get("precipitation"),
    }

    daily: list[dict[str, Any]] = []
    dates = daily_raw.get("time") or []
    for index, day in enumerate(dates[:days]):
        code = _at(daily_raw.get("weather_code"), index)
        daily.append(
            {
                "date": day,
                "condition": weather_condition(code if isinstance(code, int) else None),
                "weather_code": code,
                "temperature_max_c": _round(_at(daily_raw.get("temperature_2m_max"), index)),
                "temperature_min_c": _round(_at(daily_raw.get("temperature_2m_min"), index)),
                "precipitation_probability_pct": _round(_at(daily_raw.get("precipitation_probability_max"), index)),
                "precipitation_sum_mm": _at(daily_raw.get("precipitation_sum"), index),
                "wind_speed_max_kmh": _round(_at(daily_raw.get("wind_speed_10m_max"), index)),
            }
        )

    payload = {
        "source": "Open-Meteo",
        "fetched_at_utc": datetime.now(timezone.utc).isoformat(),
        "timezone": data.get("timezone") or "auto",
        "location": resolved_location,
        "latitude": latitude,
        "longitude": longitude,
        "current": current,
        "daily": daily,
    }
    payload["agronomy_flags"] = _risk_flags(payload)
    return payload


def format_weather_for_llm(payload: dict[str, Any]) -> str:
    location = payload.get("location") or "selected land"
    lines = [
        "[LIVE WEATHER FORECAST]",
        f"Source: {payload.get('source')} fetched_at_utc={payload.get('fetched_at_utc')}",
        f"Location: {location} ({payload.get('latitude')}, {payload.get('longitude')}); timezone={payload.get('timezone')}",
    ]

    current = payload.get("current") or {}
    lines.append(
        "Current: "
        f"{current.get('temperature_c')} C, {current.get('condition')}, "
        f"humidity={current.get('humidity_pct')}%, wind={current.get('wind_speed_kmh')} km/h, "
        f"precipitation={current.get('precipitation_mm')} mm, time={current.get('time')}"
    )

    daily = payload.get("daily") or []
    if daily:
        lines.append("Forecast:")
    for day in daily:
        lines.append(
            "- "
            f"{day.get('date')}: {day.get('condition')}; "
            f"{day.get('temperature_min_c')}..{day.get('temperature_max_c')} C; "
            f"rain_probability={day.get('precipitation_probability_pct')}%; "
            f"rain_sum={day.get('precipitation_sum_mm')} mm; "
            f"max_wind={day.get('wind_speed_max_kmh')} km/h"
        )

    flags = payload.get("agronomy_flags") or []
    if flags:
        lines.append("Agronomy flags:")
        lines.extend(f"- {flag}" for flag in flags)
    else:
        lines.append("Agronomy flags: no major weather risk flags from the simple rules.")

    lines.append(
        "Use this as live weather context. Mention the forecast source/timing briefly when the "
        "answer depends on weather, and do not claim certainty beyond this forecast."
    )
    return "\n".join(lines)
