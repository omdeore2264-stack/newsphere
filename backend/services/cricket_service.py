import time
import httpx

from backend.config import settings


BASE_URL = "https://api.cricapi.com/v1"
CACHE_TTL_SECONDS = 60

_matches_cache = None
_cache_time = 0.0


def get_current_matches():
    global _matches_cache, _cache_time

    if not settings.CRICKET_API_KEY:
        raise ValueError("Cricket API key is not configured.")

    now = time.monotonic()

    if (
        _matches_cache is not None
        and now - _cache_time < CACHE_TTL_SECONDS
    ):
        return _matches_cache

    response = httpx.get(
        f"{BASE_URL}/currentMatches",
        params={
            "apikey": settings.CRICKET_API_KEY,
            "offset": 0
        },
        timeout=15
    )

    response.raise_for_status()
    result = response.json()

    if result.get("status") != "success":
        raise ValueError(
            result.get("reason", "Cricket API request failed.")
        )

    matches = result.get("data", [])

    _matches_cache = matches
    _cache_time = now

    return matches