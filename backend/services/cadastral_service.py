import json
import re
import urllib.parse
import urllib.request
from dataclasses import dataclass


MAPS_BASE_URL = "https://maps.gov.ge/map/portal"
CADASTRAL_CODE_RE = re.compile(r"^\d{2}(?:\.\d{2}){1,2}(?:\.\d{3}){0,2}$")
Coordinate = dict[str, float]


@dataclass(frozen=True)
class CadastralParcel:
    cadastral_code: str
    name: str
    region_name: str | None = None
    area_hectares: float | None = None
    source_id: str | None = None
    source_url: str | None = None
    longitude: float | None = None
    latitude: float | None = None
    boundary: list[Coordinate] | None = None
    notes: str | None = None


def normalize_cadastral_code(value: str | None) -> str | None:
    if not value:
        return None
    cleaned = re.sub(r"\s+", "", value.strip())
    if not cleaned:
        return None
    if "." not in cleaned and cleaned.isdigit():
        parts = [cleaned[:2], cleaned[2:4], cleaned[4:6], cleaned[6:9], cleaned[9:12]]
        cleaned = ".".join(part for part in parts if part)
    return cleaned


def is_valid_cadastral_code(value: str | None) -> bool:
    code = normalize_cadastral_code(value)
    return bool(code and CADASTRAL_CODE_RE.fullmatch(code))


async def lookup_cadastral_parcel(cadastral_code: str) -> CadastralParcel | None:
    """Best-effort lookup against maps.gov.ge's public search endpoint.

    The maps.gov.ge portal does not publish a stable API contract, so this
    adapter keeps the dependency isolated and gracefully returns None if the
    portal changes, is unavailable, or does not find a parcel.
    """
    import asyncio

    code = normalize_cadastral_code(cadastral_code)
    if not is_valid_cadastral_code(code):
        return None

    return await asyncio.to_thread(_lookup_cadastral_parcel_sync, code)


async def lookup_cadastral_parcel_at_point(longitude: float, latitude: float) -> CadastralParcel | None:
    """Best-effort maps.gov.ge reverse lookup for the parcel under a point."""
    import asyncio

    if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
        return None

    return await asyncio.to_thread(_lookup_cadastral_parcel_at_point_sync, longitude, latitude)


def _lookup_cadastral_parcel_sync(cadastral_code: str) -> CadastralParcel | None:
    data = _search_maps(f"{cadastral_code}")
    if not data or not data.get("status"):
        return None

    results = data.get("result")
    if not isinstance(results, list) or not results:
        return None

    result = _select_parcel_result(results, cadastral_code)
    if not result:
        return None

    return _parcel_from_result(result, cadastral_code)


def _lookup_cadastral_parcel_at_point_sync(longitude: float, latitude: float) -> CadastralParcel | None:
    data = _search_maps(f"{longitude:.14f},{latitude:.14f}")
    if not data or not data.get("status"):
        return None

    results = data.get("result")
    if not isinstance(results, list) or not results:
        return None

    result = _select_point_parcel_result(results)
    if not result:
        return None

    cadastral_code = _extract_cadastral_code(result)
    if not cadastral_code:
        return None

    return _parcel_from_result(result, cadastral_code)


def _search_maps(keyword: str) -> dict | None:
    payload = urllib.parse.urlencode(
        {"keyword": keyword, "keyword_description": ""}
    ).encode("utf-8")
    request = urllib.request.Request(
        f"{MAPS_BASE_URL}/search",
        data=payload,
        headers={
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "User-Agent": "AGROSI/0.1 cadastral lookup",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=8) as response:
            return json.loads(response.read().decode("utf-8"))
    except Exception:
        return None


def _parcel_from_result(result: dict, cadastral_code: str) -> CadastralParcel:
    details = result.get("details") if isinstance(result.get("details"), dict) else {}
    parcel_detail = _load_parcel_detail(details.get("info_link"))
    geometry_link = details.get("geometry_link")
    geometry_points: list[tuple[float, float]] = []
    longitude, latitude = _extract_point_from_result(result)
    if isinstance(geometry_link, str):
        geometry_points = _load_geometry_points(geometry_link)
    if (longitude is None or latitude is None) and geometry_points:
        longitude, latitude = _centroid(geometry_points)

    name = _clean_text(result.get("name")) or f"Land {cadastral_code}"
    raw_region_name = (
        parcel_detail.get("address")
        or _clean_text(result.get("descript"))
        or _clean_text(result.get("resulttext"))
    )
    region_name = _shorten_georgian_address(raw_region_name)
    source_url = _absolute_maps_url(result.get("resultlink") or details.get("info_link"))

    return CadastralParcel(
        cadastral_code=cadastral_code,
        name=name[:160],
        region_name=region_name[:160] if region_name else None,
        area_hectares=parcel_detail.get("area_hectares"),
        source_id=str(result.get("id")) if result.get("id") is not None else None,
        source_url=source_url,
        longitude=longitude,
        latitude=latitude,
        boundary=_boundary_from_points(geometry_points),
        notes=None,
    )


def _select_point_parcel_result(results: list[dict]) -> dict | None:
    def score(result: dict) -> tuple[int, float]:
        haystack = " ".join(
            str(result.get(key) or "")
            for key in ("name", "descript", "resulttext", "resultlink", "shape_wkt")
        )
        details = result.get("details") if isinstance(result.get("details"), dict) else {}
        haystack += " " + " ".join(str(value or "") for value in details.values())
        value = 0
        if _extract_cadastral_code(result):
            value += 100
        if "lr_parcels" in haystack.lower() or "parcel" in haystack.lower():
            value += 40
        if result.get("sdo_gtype") in ("2003", 2003):
            value += 20
        if str(result.get("dist") or "") == "0":
            value += 10
        try:
            distance = float(result.get("dist") or result.get("distance") or 999999)
        except (TypeError, ValueError):
            distance = 999999
        return value, -distance

    scored = sorted(((score(result), result) for result in results), key=lambda item: item[0], reverse=True)
    best_score, best_result = scored[0]
    return best_result if best_score[0] > 0 else None


def _select_parcel_result(results: list[dict], cadastral_code: str) -> dict | None:
    compact_code = cadastral_code.replace(".", "")

    def score(result: dict) -> int:
        haystack = " ".join(
            str(result.get(key) or "")
            for key in ("name", "descript", "resulttext", "resultlink", "shape_wkt")
        )
        details = result.get("details") if isinstance(result.get("details"), dict) else {}
        haystack += " " + " ".join(str(value or "") for value in details.values())
        compact_haystack = haystack.replace(".", "")

        value = 0
        if cadastral_code in haystack:
            value += 100
        if compact_code in compact_haystack:
            value += 80
        if "LR_PARCELS" in haystack or "parcel" in haystack.lower():
            value += 30
        if result.get("sdo_gtype") in ("2003", 2003):
            value += 10
        return value

    scored = sorted(((score(result), result) for result in results), key=lambda item: item[0], reverse=True)
    best_score, best_result = scored[0]
    return best_result if best_score > 0 else None


def _extract_cadastral_code(result: dict) -> str | None:
    parts = [
        str(result.get(key) or "")
        for key in ("name", "descript", "resulttext", "resultlink", "shape_wkt")
    ]
    details = result.get("details") if isinstance(result.get("details"), dict) else {}
    parts.extend(str(value or "") for value in details.values())
    text = " ".join(parts)
    for match in re.finditer(r"\d{2}(?:\.\d{2}){1,2}(?:\.\d{3}){0,2}", text):
        code = normalize_cadastral_code(match.group(0))
        if is_valid_cadastral_code(code):
            return code
    return None


def _load_geometry_points(geometry_link: str) -> list[tuple[float, float]]:
    url = _absolute_maps_url(geometry_link)
    if not url:
        return []
    try:
        with urllib.request.urlopen(url, timeout=8) as response:
            text = response.read().decode("utf-8", errors="ignore")
    except Exception:
        return []

    return _extract_lon_lat_pairs(text)


def _centroid(points: list[tuple[float, float]]) -> tuple[float | None, float | None]:
    if not points:
        return None, None
    lon = sum(point[0] for point in points) / len(points)
    lat = sum(point[1] for point in points) / len(points)
    return lon, lat


def _boundary_from_points(points: list[tuple[float, float]]) -> list[Coordinate] | None:
    if len(points) < 3:
        return None

    boundary = [{"longitude": lon, "latitude": lat} for lon, lat in points]
    if len(boundary) > 1 and boundary[0] == boundary[-1]:
        boundary = boundary[:-1]
    return boundary if len(boundary) >= 3 else None


def _load_parcel_detail(info_link: object) -> dict[str, object]:
    url = _absolute_maps_url(info_link)
    if not url:
        return {}
    separator = "&" if "?" in url else "?"
    url = f"{url}{separator}fmt=json"

    try:
        with urllib.request.urlopen(url, timeout=8) as response:
            data = json.loads(response.read().decode("utf-8"))
    except Exception:
        return {}

    records = data.get("data") if isinstance(data, dict) else None
    if not isinstance(records, list) or not records:
        return {}
    first = records[0]
    if not isinstance(first, dict):
        return {}
    detail = first.get("_obj_detail_")
    if not isinstance(detail, dict):
        return {}

    return {
        "address": _clean_text(detail.get("_address_")),
        "area_hectares": _area_hectares_from_detail(detail),
    }


def _area_hectares_from_detail(detail: dict) -> float | None:
    area_text = _clean_text(detail.get("_area_measured_"))
    if not area_text:
        return None
    normalized = area_text.replace(",", ".")
    match = re.search(r"\d+(?:\.\d+)?", normalized)
    if not match:
        return None

    area = float(match.group(0))
    unit = _clean_text(detail.get("_unit_")) or ""
    if "კვ.მ" in unit or "m2" in unit.lower() or "sq" in unit.lower():
        area = area / 10_000
    return round(area, 4)


def _extract_point_from_result(result: dict) -> tuple[float | None, float | None]:
    for key in ("shape_wkt", "geo_coords"):
        value = result.get(key)
        if isinstance(value, str):
            points = _extract_lon_lat_pairs(value)
            if points:
                lon = sum(point[0] for point in points) / len(points)
                lat = sum(point[1] for point in points) / len(points)
                return lon, lat
    return None, None


def _extract_lon_lat_pairs(text: str) -> list[tuple[float, float]]:
    matches = re.findall(r"(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)", text)
    points: list[tuple[float, float]] = []
    for lon_text, lat_text in matches:
        lon = float(lon_text)
        lat = float(lat_text)
        if -180 <= lon <= 180 and -90 <= lat <= 90:
            points.append((lon, lat))
    return points


def _absolute_maps_url(value: object) -> str | None:
    if not isinstance(value, str) or not value:
        return None
    if value.startswith("http://") or value.startswith("https://"):
        return value
    if value.startswith("/"):
        return f"https://maps.gov.ge{value}"
    return f"{MAPS_BASE_URL}/{value.lstrip('/')}"


def _clean_text(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    cleaned = re.sub(r"\s+", " ", value).strip()
    return cleaned or None


def _shorten_georgian_address(value: object) -> str | None:
    text = _clean_text(value)
    if not text:
        return None

    parts = [part.strip() for part in re.split(r"[,;]", text) if part.strip()]
    shortened: list[str] = []
    for part in parts:
        cleaned = part
        cleaned = re.sub(r"^მუნიციპალიტეტი\s+", "", cleaned).strip()
        cleaned = re.sub(r"^სოფელი\s+", "", cleaned).strip()
        cleaned = re.sub(r"^ქალაქი\s+", "", cleaned).strip()
        cleaned = re.sub(r"^დაბა\s+", "", cleaned).strip()
        if cleaned:
            shortened.append(cleaned)

    if shortened:
        return ", ".join(shortened[:2])
    return text[:160]
