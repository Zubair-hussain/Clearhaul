"""Place search for the origin and destination fields, backed by Photon."""

import hashlib
from dataclasses import dataclass

import httpx
from django.conf import settings
from django.core.cache import cache
from tzfpy import get_tz

from . import http
from .errors import PlacesError

COUNTRIES = {"US", "CA", "MX"}
CACHE_SECONDS = 24 * 3600
MAX_RESULTS = 6


@dataclass(frozen=True)
class Place:
    """A searchable place."""

    name: str
    detail: str
    lat: float
    lon: float
    timezone: str


def timezone_at(lat: float, lon: float) -> str:
    """IANA timezone name for a coordinate."""
    return get_tz(lon, lat) or "UTC"


def _to_place(feature: dict) -> Place | None:
    properties = feature["properties"]
    if properties.get("countrycode") not in COUNTRIES:
        return None
    lon, lat = feature["geometry"]["coordinates"]
    street = " ".join(filter(None, [properties.get("housenumber"), properties.get("street")]))
    name = properties.get("name") or street
    if not name:
        return None
    parts = [street, properties.get("city"), properties.get("state"), properties.get("country")]
    detail = ", ".join(dict.fromkeys(part for part in parts if part and part != name))
    lat, lon = round(lat, 5), round(lon, 5)
    return Place(name, detail, lat, lon, timezone_at(lat, lon))


def search_places(query: str) -> list[Place]:
    """Places in North America matching the text, best match first."""
    normalized = " ".join(query.lower().split())
    cache_key = "places:" + hashlib.sha256(normalized.encode()).hexdigest()
    cached = cache.get(cache_key)
    if cached is not None:
        return cached
    # The bias point is the middle of the contiguous United States.
    params = {"q": normalized, "limit": 15, "lang": "en", "lat": 39.8, "lon": -98.6, "zoom": 4}
    try:
        response = http.client.get(f"{settings.PHOTON_URL}/api/", params=params)
        response.raise_for_status()
        candidates = [_to_place(feature) for feature in response.json()["features"]]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        raise PlacesError("Place search is unavailable. Try again shortly.") from error
    unique = {(place.name, place.detail): place for place in reversed(candidates) if place}
    places = list(reversed(unique.values()))[:MAX_RESULTS]
    cache.set(cache_key, places, CACHE_SECONDS)
    return places
