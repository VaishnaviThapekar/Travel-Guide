import json
import os
import shutil
import tempfile
import urllib.parse
from pathlib import Path
from typing import Any
from unittest.mock import patch

import pytest

# Must be configured before any test module imports app.db / app.main
_TEST_TMP_DIR = Path(tempfile.mkdtemp(prefix="journey_ai_tests_"))
_TEST_DB_PATH = _TEST_TMP_DIR / "test_travel.db"
_TEST_UPLOAD_DIR = _TEST_TMP_DIR / "uploads"
_TEST_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB_PATH.as_posix()}"
os.environ.setdefault("SECRET_KEY", "test-secret-key-for-pytest-only")


class _MockHTTPResponse:
    def __init__(self, payload: Any):
        self._raw = json.dumps(payload).encode("utf-8")

    def read(self) -> bytes:
        return self._raw

    def __enter__(self) -> "_MockHTTPResponse":
        return self

    def __exit__(self, exc_type, exc, tb) -> bool:
        return False


def _mock_urlopen(req: Any, timeout: int = 4) -> _MockHTTPResponse:
    url = req.full_url if hasattr(req, "full_url") else str(req)
    parsed = urllib.parse.urlparse(url)
    params = urllib.parse.parse_qs(parsed.query)

    if "geocoding-api.open-meteo.com" in parsed.netloc:
        name = (params.get("name") or ["Lisbon"])[0]
        return _MockHTTPResponse(
            {
                "results": [
                    {
                        "name": name,
                        "country": "Testland",
                        "latitude": 38.7167,
                        "longitude": -9.1333,
                    }
                ]
            }
        )

    if "api.open-meteo.com" in parsed.netloc:
        return _MockHTTPResponse(
            {
                "timezone": "UTC",
                "daily": {
                    "time": ["2026-07-10", "2026-07-11", "2026-07-12"],
                    "temperature_2m_max": [27.0, 22.0, 26.0],
                    "temperature_2m_min": [18.0, 16.0, 18.0],
                    "weather_code": [0, 61, 1],
                },
            }
        )

    if "nominatim.openstreetmap.org" in parsed.netloc:
        query = (params.get("q") or ["Lisbon"])[0]
        return _MockHTTPResponse(
            [
                {
                    "display_name": f"{query} Old Town, Center",
                    "type": "attraction",
                    "lat": "38.7167",
                    "lon": "-9.1333",
                },
                {
                    "display_name": f"{query} Maritime Museum, Waterfront",
                    "type": "museum",
                    "lat": "38.6980",
                    "lon": "-9.2050",
                },
            ]
        )

    if "overpass-api.de" in parsed.netloc:
        return _MockHTTPResponse(
            {
                "elements": [
                    {
                        "lat": 38.7139,
                        "lon": -9.1334,
                        "tags": {
                            "name": "Historic Hilltop Castle",
                            "tourism": "attraction",
                            "opening_hours": "09:00-18:00",
                        },
                    },
                    {
                        "lat": 38.7106,
                        "lon": -9.1422,
                        "tags": {
                            "name": "Central Heritage Bistro",
                            "amenity": "restaurant",
                            "opening_hours": "11:00-23:00",
                        },
                    },
                ]
            }
        )

    return _MockHTTPResponse({})


@pytest.fixture(scope="session", autouse=True)
def _isolate_backend_storage():
    import app.main as main_module
    from app.db import engine
    from app.models import Base

    Base.metadata.create_all(bind=engine)
    original_upload_dir = main_module.UPLOAD_DIR
    main_module.UPLOAD_DIR = _TEST_UPLOAD_DIR
    try:
        yield
    finally:
        main_module.UPLOAD_DIR = original_upload_dir
        engine.dispose()
        shutil.rmtree(_TEST_TMP_DIR, ignore_errors=True)


@pytest.fixture(autouse=True)
def _mock_external_http():
    from app import travel_api

    travel_api._CACHE.clear()
    with patch("urllib.request.urlopen", side_effect=_mock_urlopen):
        yield
    travel_api._CACHE.clear()
