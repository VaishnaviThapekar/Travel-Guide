import json
import math
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any

from .catalog import DESTINATION_SUGGESTIONS

_CACHE: dict[str, tuple[float, Any]] = {}
CACHE_TTL_SECONDS = 3600  # 1 hour in-memory cache for external lookups


def _fetch_json(url: str, params: dict[str, Any] | None = None, timeout: int = 4) -> Any:
    query = urllib.parse.urlencode(params or {})
    request_url = f"{url}?{query}" if query else url

    now = time.time()
    if request_url in _CACHE:
        timestamp, data = _CACHE[request_url]
        if now - timestamp < CACHE_TTL_SECONDS:
            return data

    req = urllib.request.Request(
        request_url,
        headers={"User-Agent": "JourneyAI-TravelGuide/1.0 (contact: support@journeyai.travel)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            data = json.loads(response.read().decode("utf-8"))
            _CACHE[request_url] = (now, data)
            return data
    except Exception:
        return {}


def _weather_condition(code: int | str | None) -> str:
    mapping = {
        0: "Clear sky",
        1: "Mostly clear",
        2: "Partly cloudy",
        3: "Cloudy",
        45: "Foggy",
        48: "Dense fog",
        51: "Light drizzle",
        53: "Moderate drizzle",
        55: "Heavy drizzle",
        61: "Light rain",
        63: "Moderate rain",
        65: "Heavy rain",
        71: "Light snow",
        73: "Moderate snow",
        75: "Heavy snow",
        80: "Showers",
        81: "Heavy showers",
        82: "Violent showers",
    }
    code_value = int(code) if str(code).isdigit() else None
    return mapping.get(code_value, "Variable conditions")


def _fallback_weather(city: str) -> dict[str, Any]:
    observed_at = datetime.now(timezone.utc).isoformat()
    return {
        "city": city or "Destination",
        "resolved_location": None,
        "timezone": None,
        "observed_at": observed_at,
        "forecast": [
            {"date": None, "day": "Today", "condition": "Partly cloudy", "high_c": 24, "low_c": 17},
            {"date": None, "day": "Tomorrow", "condition": "Light rain", "high_c": 22, "low_c": 16},
            {"date": None, "day": "Day 3", "condition": "Mild and sunny", "high_c": 26, "low_c": 18},
        ],
        "source": "fallback",
        "status": "unavailable",
    }


def build_weather_response(city: str) -> dict[str, Any]:
    city_name = (city or "").strip()
    if not city_name:
        return _fallback_weather(city_name or "Destination")

    geocode = _fetch_json(
        "https://geocoding-api.open-meteo.com/v1/search",
        {
            "name": city_name,
            "count": 1,
            "language": "en",
            "format": "json",
        },
        timeout=4,
    )

    results = geocode.get("results") or []
    if not results:
        return _fallback_weather(city_name)

    place = results[0]
    lat = place.get("latitude")
    lon = place.get("longitude")
    if not _valid_coordinates(lat, lon):
        return _fallback_weather(city_name)

    weather = _fetch_json(
        "https://api.open-meteo.com/v1/forecast",
        {
            "latitude": lat,
            "longitude": lon,
            "daily": "temperature_2m_max,temperature_2m_min,weather_code",
            "timezone": "auto",
            "forecast_days": 3,
        },
        timeout=4,
    )

    daily = weather.get("daily") or {}
    days = daily.get("time") or []
    highs = daily.get("temperature_2m_max") or []
    lows = daily.get("temperature_2m_min") or []
    codes = daily.get("weather_code") or []

    if not days or len(days) < 3:
        return _fallback_weather(city_name)

    day_labels = ["Today", "Tomorrow", "Day 3"]
    forecast: list[dict[str, Any]] = []
    for idx in range(min(3, len(days))):
        forecast.append(
            {
                "date": days[idx],
                "day": day_labels[idx],
                "condition": _weather_condition(codes[idx] if idx < len(codes) else None),
                "high_c": round(float(highs[idx])) if idx < len(highs) and highs[idx] is not None else 25,
                "low_c": round(float(lows[idx])) if idx < len(lows) and lows[idx] is not None else 18,
            }
        )

    resolved_location = {
        "name": place.get("name") or city_name,
        "country": place.get("country"),
        "latitude": lat,
        "longitude": lon,
    }

    return {
        "city": city_name,
        "resolved_location": resolved_location,
        "timezone": weather.get("timezone"),
        "observed_at": datetime.now(timezone.utc).isoformat(),
        "forecast": forecast,
        "source": "open-meteo",
        "status": "live_forecast",
    }


def _distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    radius = 6371.0
    delta_lat = math.radians(lat2 - lat1)
    delta_lon = math.radians(lon2 - lon1)
    lat1_r = math.radians(lat1)
    lat2_r = math.radians(lat2)

    a = (
        math.sin(delta_lat / 2) ** 2
        + math.cos(lat1_r) * math.cos(lat2_r) * math.sin(delta_lon / 2) ** 2
    )
    c = 2 * radius * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return c


def _valid_coordinates(lat: Any, lng: Any) -> bool:
    try:
        return -90 <= float(lat) <= 90 and -180 <= float(lng) <= 180
    except (TypeError, ValueError):
        return False


def nearby_places(lat: float, lng: float) -> dict[str, Any]:
    if not _valid_coordinates(lat, lng):
        return {"center": None, "places": [], "source": "unavailable", "status": "invalid_coordinates"}
    overpass_query = (
        "[out:json][timeout:10];"
        "(node[\"amenity\"](around:2000,{lat},{lng});"
        "node[\"tourism\"](around:2000,{lat},{lng});"
        "node[\"shop\"](around:2000,{lat},{lng}););"
        "out center 8;"
    ).format(lat=lat, lng=lng)

    payload = _fetch_json(
        "https://overpass-api.de/api/interpreter",
        {"data": overpass_query},
        timeout=4,
    )

    elements = payload.get("elements") or []
    places: list[dict[str, Any]] = []
    for item in elements[:8]:
        tags = item.get("tags") or {}
        name = tags.get("name") or tags.get("amenity") or tags.get("tourism") or tags.get("shop") or "Nearby spot"
        lat_value = item.get("lat")
        lon_value = item.get("lon")
        if lat_value is None or lon_value is None:
            lat_value = item.get("center", {}).get("lat")
            lon_value = item.get("center", {}).get("lon")
        if not _valid_coordinates(lat_value, lon_value):
            continue
        category = tags.get("amenity") or tags.get("tourism") or tags.get("shop") or "landmark"
        places.append(
            {
                "name": name,
                "category": category,
                "distance_km": round(_distance_km(float(lat), float(lng), float(lat_value), float(lon_value)), 1),
                "lat": float(lat_value),
                "lng": float(lon_value),
            }
        )

    if places:
        return {"center": {"lat": lat, "lng": lng}, "places": places, "source": "overpass", "status": "live"}

    return {
        "center": {"lat": lat, "lng": lng},
        "places": [],
        "source": "fallback",
        "status": "no_results",
    }


def search_places(query: str = "") -> dict[str, Any]:
    q = (query or "").strip()
    if not q:
        return {"query": q, "results": [], "source": "fallback", "status": "empty_query"}

    nominatim = _fetch_json(
        "https://nominatim.openstreetmap.org/search",
        {
            "q": q,
            "format": "jsonv2",
            "limit": 5,
            "addressdetails": 1,
        },
        timeout=4,
    )

    results: list[dict[str, Any]] = []
    for item in nominatim[:5] if isinstance(nominatim, list) else []:
        display_name = item.get("display_name") or item.get("name") or q
        category = item.get("type") or "poi"
        if not _valid_coordinates(item.get("lat"), item.get("lon")):
            continue
        results.append(
            {
                "name": display_name.split(",")[0].strip(),
                "category": category,
                "lat": float(item["lat"]),
                "lng": float(item["lon"]),
            }
        )

    if results:
        return {"query": q, "results": results, "source": "nominatim", "status": "live"}

    for key, items in DESTINATION_SUGGESTIONS.items():
        if q.lower() in key.lower() or key.lower().startswith(q.lower()):
            return {
                "query": q,
                "results": [{"name": name, "category": "poi"} for name in items[:5]],
                "source": "fallback",
                "status": "estimated_without_coordinates",
            }

    return {"query": q, "results": [], "source": "fallback", "status": "no_results"}


def build_route(stops: list[str]) -> dict[str, Any]:
    route: list[dict[str, Any]] = []
    previous: dict[str, Any] | None = None
    for stop in stops[:8]:
        result = search_places(stop)
        place = (result.get("results") or [None])[0]
        if not place:
            continue
        distance = 0.0
        if previous and place.get("lat") is not None and previous.get("lat") is not None:
            distance = round(_distance_km(float(previous["lat"]), float(previous["lng"]), float(place["lat"]), float(place["lng"])), 1)
        route.append(
            {
                "name": place.get("name") or stop,
                "category": place.get("category") or "stop",
                "lat": place.get("lat"),
                "lng": place.get("lng"),
                "distance_km": distance,
                "travel_time_min": max(5, round(distance / 22 * 60)) if distance else 10,
                "mode": "walk or local transport",
                "source": result.get("source", "fallback"),
            }
        )
        previous = place
    return {"stops": route, "source": "nominatim-sequenced-route" if route else "fallback"}
