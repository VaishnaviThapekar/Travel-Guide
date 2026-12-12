import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from .auth import decode_access_token
from .db import SessionLocal
from .models import Trip, User
from .planner import TripPlannerAgent
from .schemas import TripListItem, TripResponse

planner = TripPlannerAgent()

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True, parents=True)


def get_upload_dir() -> Path:
    main_mod = sys.modules.get("app.main")
    if main_mod is not None and hasattr(main_mod, "UPLOAD_DIR"):
        return Path(main_mod.UPLOAD_DIR)
    return UPLOAD_DIR


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def get_current_user_from_auth_header(
    authorization: str | None = Header(None),
    session: Session = Depends(get_db),
) -> User | None:
    if not authorization:
        return None
    try:
        scheme, token = authorization.split()
        if scheme.lower() != "bearer":
            return None
    except Exception:
        return None
    user_id = decode_access_token(token)
    if not user_id:
        return None
    return session.get(User, user_id)


def require_user(current_user: User | None) -> User:
    if current_user is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    return current_user


def require_owned_trip(session: Session, trip_id: str, current_user: User | None) -> Trip:
    user = require_user(current_user)
    trip = session.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden")
    return trip


def serialize_trip_context(trip: Trip | None) -> dict[str, Any] | None:
    if trip is None:
        return None
    return {
        "trip_id": trip.id,
        "destination": trip.destination,
        "style": trip.style,
        "budget": trip.budget,
        "summary": trip.summary,
    }


def trip_to_response(trip: Trip) -> TripResponse:
    return TripResponse(
        trip_id=trip.id,
        destination=trip.destination,
        summary=trip.summary,
        budget=trip.budget,
        style=trip.style,
        start_date=trip.start_date,
        end_date=trip.end_date,
        interests=trip.interests_json or [],
        food_preferences=trip.food_preferences_json or [],
        budget_breakdown=trip.budget_breakdown_json or {},
        itinerary=trip.itinerary_json or [],
        data_source_notes=trip.data_source_notes_json or [],
        version=trip.revisions[-1].version if trip.revisions else 1,
        updated_at=trip.updated_at,
    )


def trip_to_list_item(trip: Trip) -> TripListItem:
    return TripListItem(
        trip_id=trip.id,
        destination=trip.destination,
        summary=trip.summary,
        budget=trip.budget,
        style=trip.style,
        version=trip.revisions[-1].version if trip.revisions else 1,
        updated_at=trip.updated_at,
    )


def build_pre_trip_checklist(destination: str) -> list[dict[str, Any]]:
    return [
        {"id": "passport", "label": "Passport or government ID", "category": "Documents", "checked": False},
        {"id": "visa", "label": f"Check visa requirements for {destination}", "category": "Documents", "checked": False},
        {"id": "tickets", "label": "Flight or train tickets", "category": "Bookings", "checked": False},
        {"id": "hotel", "label": "Hotel confirmation", "category": "Bookings", "checked": False},
        {"id": "insurance", "label": "Travel insurance", "category": "Safety", "checked": False},
        {"id": "medicines", "label": "Medicines and prescriptions", "category": "Health", "checked": False},
        {"id": "clothing", "label": "Comfortable, destination-appropriate clothing", "category": "Packing", "checked": False},
        {"id": "chargers", "label": "Chargers, adapters, and power bank", "category": "Packing", "checked": False},
        {"id": "weather", "label": "Weather-specific items: rain layer, sun protection, or warm layer", "category": "Packing", "checked": False},
    ]
