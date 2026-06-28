from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

import httpx


LOOKBACK_DAYS = 120
NASA_POWER_URL = "https://power.larc.nasa.gov/api/temporal/daily/point"
OPEN_METEO_ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
SOILGRIDS_URL = "https://rest.isric.org/soilgrids/v2.0/properties/query"


class LandEnvironmentError(RuntimeError):
    """Raised when no usable land environment data can be fetched."""


def _to_iso(value: date) -> str:
    return value.isoformat()


def _to_nasa_date(value: str) -> str:
    return value.replace("-", "")


def _recent_range(years_ago: int = 0) -> dict[str, Any]:
    end = datetime.now(timezone.utc).date() - timedelta(days=2 + years_ago * 365)
    start = end - timedelta(days=LOOKBACK_DAYS)
    return {"start_date": _to_iso(start), "end_date": _to_iso(end), "days": LOOKBACK_DAYS}


def _valid_number(value: Any, minimum: float, maximum: float) -> float | None:
    if not isinstance(value, (int, float)):
        return None
    number = float(value)
    if minimum <= number <= maximum:
        return number
    return None


def _filter_values(values: Any, minimum: float, maximum: float) -> list[float]:
    if isinstance(values, dict):
        iterable = values.values()
    elif isinstance(values, list):
        iterable = values
    else:
        iterable = []
    return [
        number
        for value in iterable
        if (number := _valid_number(value, minimum, maximum)) is not None
    ]


def _average(values: list[float | None]) -> float | None:
    usable = [value for value in values if isinstance(value, (int, float))]
    if not usable:
        return None
    return sum(usable) / len(usable)


def _sum(values: list[float]) -> float | None:
    return sum(values) if values else None


def _round(value: float | None, digits: int = 1) -> float | None:
    if value is None:
        return None
    return round(value, digits)


def _clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


async def _fetch_json(client: httpx.AsyncClient, url: str, params: Any) -> dict[str, Any]:
    response = await client.get(url, params=params)
    response.raise_for_status()
    data = response.json()
    if not isinstance(data, dict):
        raise LandEnvironmentError("Unexpected response shape.")
    return data


def _nasa_values(data: dict[str, Any], parameter: str, minimum: float, maximum: float) -> list[float]:
    values = ((data.get("properties") or {}).get("parameter") or {}).get(parameter) or {}
    return _filter_values(values, minimum, maximum)


async def _fetch_nasa_power(
    client: httpx.AsyncClient,
    latitude: float,
    longitude: float,
    date_range: dict[str, Any],
) -> dict[str, float | None]:
    data = await _fetch_json(
        client,
        NASA_POWER_URL,
        {
            "parameters": "T2M,PRECTOTCORR,RH2M,ALLSKY_SFC_SW_DWN,WS2M",
            "community": "AG",
            "latitude": latitude,
            "longitude": longitude,
            "start": _to_nasa_date(date_range["start_date"]),
            "end": _to_nasa_date(date_range["end_date"]),
            "format": "JSON",
        },
    )
    result = {
        "avg_temp_c": _average(_nasa_values(data, "T2M", -45, 55)),
        "precipitation_mm": _sum(_nasa_values(data, "PRECTOTCORR", 0, 500)),
        "avg_humidity_pct": _average(_nasa_values(data, "RH2M", 0, 100)),
        "avg_solar_radiation": _average(_nasa_values(data, "ALLSKY_SFC_SW_DWN", 0, 40)),
        "avg_wind_speed": _average(_nasa_values(data, "WS2M", 0, 80)),
    }
    if result["avg_temp_c"] is None and result["precipitation_mm"] is None:
        raise LandEnvironmentError("NASA POWER returned no usable weather values.")
    return result


async def _fetch_open_meteo_archive(
    client: httpx.AsyncClient,
    latitude: float,
    longitude: float,
    date_range: dict[str, Any],
) -> dict[str, float | int | None]:
    data = await _fetch_json(
        client,
        OPEN_METEO_ARCHIVE_URL,
        {
            "latitude": latitude,
            "longitude": longitude,
            "start_date": date_range["start_date"],
            "end_date": date_range["end_date"],
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_sum",
            "timezone": "auto",
        },
    )
    daily = data.get("daily") or {}
    max_temps = _filter_values(daily.get("temperature_2m_max"), -45, 55)
    min_temps = _filter_values(daily.get("temperature_2m_min"), -55, 45)
    precipitation = _filter_values(daily.get("precipitation_sum"), 0, 500)
    avg_max = _average(max_temps)
    avg_min = _average(min_temps)
    result = {
        "avg_temp_c": (avg_max + avg_min) / 2 if avg_max is not None and avg_min is not None else None,
        "min_temp_c": _average(min_temps),
        "max_temp_c": _average(max_temps),
        "precipitation_mm": _sum(precipitation),
        "rainy_days": len([value for value in precipitation if value > 1]),
    }
    if result["avg_temp_c"] is None and result["precipitation_mm"] is None:
        raise LandEnvironmentError("Open-Meteo archive returned no usable weather values.")
    return result


def _layer_mean(data: dict[str, Any], name: str) -> float | None:
    layers = ((data.get("properties") or {}).get("layers") or [])
    for layer in layers:
        if layer.get("name") != name:
            continue
        values = [
            ((depth.get("values") or {}).get("mean"))
            for depth in layer.get("depths") or []
            if isinstance(depth, dict)
        ]
        return _average(_filter_values(values, -100000, 100000))
    return None


def _normalise_soil_value(property_name: str, value: float | None) -> float | None:
    if value is None:
        return None
    if property_name in {"phh2o", "clay", "sand", "silt"}:
        return value / 10
    if property_name in {"soc", "bdod"}:
        return value / 100
    return value


async def _fetch_soilgrids(
    client: httpx.AsyncClient,
    latitude: float,
    longitude: float,
) -> dict[str, float | None]:
    params = [
        ("lon", longitude),
        ("lat", latitude),
        ("property", "phh2o"),
        ("property", "clay"),
        ("property", "sand"),
        ("property", "silt"),
        ("property", "soc"),
        ("property", "bdod"),
        ("depth", "0-5cm"),
        ("depth", "5-15cm"),
        ("value", "mean"),
    ]
    data = await _fetch_json(client, SOILGRIDS_URL, params)
    result = {
        "ph": _normalise_soil_value("phh2o", _layer_mean(data, "phh2o")),
        "clay_pct": _normalise_soil_value("clay", _layer_mean(data, "clay")),
        "sand_pct": _normalise_soil_value("sand", _layer_mean(data, "sand")),
        "silt_pct": _normalise_soil_value("silt", _layer_mean(data, "silt")),
        "organic_carbon_pct": _normalise_soil_value("soc", _layer_mean(data, "soc")),
        "bulk_density": _normalise_soil_value("bdod", _layer_mean(data, "bdod")),
    }
    if not any(value is not None for value in result.values()):
        raise LandEnvironmentError("SoilGrids returned no usable soil values.")
    return result


def _merge_weather(
    nasa: dict[str, Any] | None,
    open_meteo: dict[str, Any] | None,
) -> dict[str, float | int | None] | None:
    if not nasa and not open_meteo:
        return None
    return {
        "avg_temp_c": _round(_average([nasa.get("avg_temp_c") if nasa else None, open_meteo.get("avg_temp_c") if open_meteo else None])),
        "min_temp_c": _round(open_meteo.get("min_temp_c") if open_meteo else None),
        "max_temp_c": _round(open_meteo.get("max_temp_c") if open_meteo else None),
        "precipitation_mm": _round(_average([nasa.get("precipitation_mm") if nasa else None, open_meteo.get("precipitation_mm") if open_meteo else None])),
        "rainy_days": open_meteo.get("rainy_days") if open_meteo else None,
        "avg_humidity_pct": _round(nasa.get("avg_humidity_pct") if nasa else None),
        "avg_solar_radiation": _round(nasa.get("avg_solar_radiation") if nasa else None),
        "avg_wind_speed": _round(nasa.get("avg_wind_speed") if nasa else None),
    }


def _soil_suitability(soil: dict[str, Any] | None) -> float | None:
    if not soil:
        return None
    score = 1.0
    ph = soil.get("ph")
    if isinstance(ph, (int, float)):
        if ph < 5.2:
            score -= 0.12
        elif ph > 8:
            score -= 0.10
        elif 5.8 <= ph <= 7.4:
            score += 0.05
    if isinstance(soil.get("clay_pct"), (int, float)) and soil["clay_pct"] > 45:
        score -= 0.08
    if isinstance(soil.get("sand_pct"), (int, float)) and soil["sand_pct"] > 70:
        score -= 0.08
    if isinstance(soil.get("organic_carbon_pct"), (int, float)):
        if soil["organic_carbon_pct"] > 2:
            score += 0.05
        elif soil["organic_carbon_pct"] < 0.8:
            score -= 0.06
    return round(_clamp(score, 0.72, 1.12), 2)


def _derive(
    weather: dict[str, Any] | None,
    soil: dict[str, Any] | None,
    source_count: int,
) -> dict[str, float | None]:
    avg_temp = weather.get("avg_temp_c") if weather else None
    rain = weather.get("precipitation_mm") if weather else None
    humidity = weather.get("avg_humidity_pct") if weather else None
    heat_index = _clamp((avg_temp - 10) / 20, 0, 1) if isinstance(avg_temp, (int, float)) else None
    moisture_from_rain = _clamp(rain / 360, 0, 1) if isinstance(rain, (int, float)) else None
    humidity_index = _clamp(humidity / 100, 0, 1) if isinstance(humidity, (int, float)) else None
    if moisture_from_rain is not None and humidity_index is not None:
        moisture_index = _clamp(moisture_from_rain * 0.75 + humidity_index * 0.25, 0, 1)
    else:
        moisture_index = moisture_from_rain if moisture_from_rain is not None else humidity_index
    return {
        "heat_index": _round(heat_index, 2),
        "moisture_index": _round(moisture_index, 2),
        "humidity_index": _round(humidity_index, 2),
        "soil_suitability": _soil_suitability(soil),
        "confidence": _round(_clamp(0.42 + source_count * 0.18, 0.42, 0.96), 2),
    }


async def fetch_land_environment_profile(
    *,
    latitude: float,
    longitude: float,
    location: str | None = None,
) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=14.0, follow_redirects=True) as client:
        weather_errors: list[str] = []
        weather_range = _recent_range()
        nasa: dict[str, Any] | None = None
        open_meteo: dict[str, Any] | None = None
        for years_ago in (0, 1):
            date_range = _recent_range(years_ago)
            weather_range = date_range
            nasa_result = await _settle(_fetch_nasa_power(client, latitude, longitude, date_range))
            open_meteo_result = await _settle(_fetch_open_meteo_archive(client, latitude, longitude, date_range))
            if nasa_result["ok"]:
                nasa = nasa_result["value"]
            else:
                weather_errors.append(f"nasa_power: {nasa_result['error']}")
            if open_meteo_result["ok"]:
                open_meteo = open_meteo_result["value"]
            else:
                weather_errors.append(f"open_meteo_archive: {open_meteo_result['error']}")
            if nasa or open_meteo:
                break

        soil_result = await _settle(_fetch_soilgrids(client, latitude, longitude))
        soil = soil_result["value"] if soil_result["ok"] else None

    source_count = len([item for item in (nasa, open_meteo, soil) if item])
    if not source_count:
        raise LandEnvironmentError("; ".join(weather_errors + [soil_result.get("error") or "no source data"]))

    weather = _merge_weather(nasa, open_meteo)
    return {
        "source": "NASA POWER, Open-Meteo Archive, SoilGrids",
        "fetched_at_utc": datetime.now(timezone.utc).isoformat(),
        "location": (location or "").strip() or None,
        "latitude": latitude,
        "longitude": longitude,
        "range": weather_range,
        "weather": weather,
        "soil": {key: _round(value, 2) for key, value in (soil or {}).items()},
        "derived": _derive(weather, soil, source_count),
        "sources": {
            "nasa_power": "ok" if nasa else "error",
            "open_meteo_archive": "ok" if open_meteo else "error",
            "soilgrids": "ok" if soil else "error",
        },
        "errors": weather_errors + ([] if soil_result["ok"] else [f"soilgrids: {soil_result['error']}"]),
    }


async def _settle(coro):
    try:
        return {"ok": True, "value": await coro, "error": None}
    except Exception as exc:  # noqa: BLE001 - source failures are combined in the profile
        return {"ok": False, "value": None, "error": str(exc)}


def format_land_environment_for_llm(profile: dict[str, Any]) -> str:
    location = profile.get("location") or "selected land"
    lines = [
        "[LAND ENVIRONMENT PROFILE]",
        f"Source: {profile.get('source')} fetched_at_utc={profile.get('fetched_at_utc')}",
        f"Location: {location} ({profile.get('latitude')}, {profile.get('longitude')})",
        f"Recent range: {profile['range']['start_date']} to {profile['range']['end_date']} ({profile['range']['days']} days)",
    ]
    weather = profile.get("weather") or {}
    if weather:
        lines.append(
            "Recent weather: "
            f"avg_temp={weather.get('avg_temp_c')} C, "
            f"min_avg={weather.get('min_temp_c')} C, max_avg={weather.get('max_temp_c')} C, "
            f"precipitation={weather.get('precipitation_mm')} mm, "
            f"rainy_days={weather.get('rainy_days')}, humidity={weather.get('avg_humidity_pct')}%, "
            f"solar={weather.get('avg_solar_radiation')}, wind={weather.get('avg_wind_speed')}"
        )
    soil = profile.get("soil") or {}
    if soil:
        lines.append(
            "Soil: "
            f"pH={soil.get('ph')}, clay={soil.get('clay_pct')}%, sand={soil.get('sand_pct')}%, "
            f"silt={soil.get('silt_pct')}%, organic_carbon={soil.get('organic_carbon_pct')}%, "
            f"bulk_density={soil.get('bulk_density')}"
        )
    derived = profile.get("derived") or {}
    lines.append(
        "Derived indices: "
        f"heat={derived.get('heat_index')}, moisture={derived.get('moisture_index')}, "
        f"humidity={derived.get('humidity_index')}, soil_suitability={derived.get('soil_suitability')}, "
        f"confidence={derived.get('confidence')}"
    )
    lines.append(f"Sources status: {profile.get('sources')}")
    errors = profile.get("errors") or []
    if errors:
        lines.append("Partial source errors: " + "; ".join(errors[:4]))
    lines.append(
        "Use this for land-specific soil, recent moisture, recent climate, crop suitability, "
        "and planning context. Use the weather tool instead for today's live forecast."
    )
    return "\n".join(lines)
