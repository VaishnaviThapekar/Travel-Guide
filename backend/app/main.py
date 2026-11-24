import base64
import json
import os
import re
import hashlib
import urllib.request
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text

from .db import SessionLocal, engine
from .models import Base, Trip, TripRevision, User
from .planner import TripPlannerAgent
from .catalog import DESTINATION_SUGGESTIONS
from .countries import resolve_country, GLOBAL_COUNTRIES, COUNTRY_ALIASES
from .travel_api import build_route, build_weather_response, nearby_places, search_places
from .research import build_research_report
from .schemas import (
    ChatRequest,
    ChatResponse,
    ChecklistItem,
    ChecklistUpdate,
    CompareRequest,
    ExpenseRequest,
    GroupPlannerRequest,
    JournalEntry,
    JournalUpdate,
    DisruptionRequest,
    ReplanRequest,
    RevisionResponse,
    TripListItem,
    TripRequest,
    TripResponse,
    UploadMetaResponse,
    UserCreate,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    LoginRequest,
    TokenResponse,
    DiscoveryRequest,
    ProfileResponse,
    ProfileUpdate,
    TravelProfile,
)
from .auth import hash_password, verify_password, create_access_token, decode_access_token


def _utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


planner = TripPlannerAgent()
def get_db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


api_router = APIRouter()

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True, parents=True)


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="AI Travel Guide API", version="0.2.0", lifespan=lifespan)
Base.metadata.create_all(bind=engine)


def _ensure_owner_column():
    # For existing SQLite DBs, add owner_id column if missing (simple migration for dev)
    try:
        with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                res = conn.execute(text("PRAGMA table_info('trips')"))
                cols = [row[1] for row in res.fetchall()]
                if 'owner_id' not in cols:
                    conn.execute(text("ALTER TABLE trips ADD COLUMN owner_id VARCHAR(36)"))
                    conn.commit()
    except Exception:
        pass


def _ensure_profile_column():
    try:
        with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                res = conn.execute(text("PRAGMA table_info('users')"))
                cols = [row[1] for row in res.fetchall()]
                if 'profile_json' not in cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN profile_json JSON NOT NULL DEFAULT '{}' "))
                    conn.commit()
    except Exception:
        pass


def _ensure_checklist_column():
    try:
        with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                res = conn.execute(text("PRAGMA table_info('trips')"))
                cols = [row[1] for row in res.fetchall()]
                if 'checklist_json' not in cols:
                    conn.execute(text("ALTER TABLE trips ADD COLUMN checklist_json JSON NOT NULL DEFAULT '[]'"))
                    conn.commit()
    except Exception:
        pass


def _ensure_journal_column():
    try:
        with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                res = conn.execute(text("PRAGMA table_info('trips')"))
                cols = [row[1] for row in res.fetchall()]
                if 'journal_json' not in cols:
                    conn.execute(text("ALTER TABLE trips ADD COLUMN journal_json JSON NOT NULL DEFAULT '[]'"))
                    conn.commit()
    except Exception:
        pass


def _ensure_reset_columns():
    try:
        with engine.connect() as conn:
            if engine.dialect.name == "sqlite":
                res = conn.execute(text("PRAGMA table_info('users')"))
                cols = [row[1] for row in res.fetchall()]
                if 'reset_nonce' not in cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN reset_nonce VARCHAR(64)"))
                if 'reset_expires_at' not in cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN reset_expires_at DATETIME"))
                conn.commit()
    except Exception:
        pass


_ensure_owner_column()
_ensure_profile_column()
_ensure_checklist_column()
_ensure_journal_column()
_ensure_reset_columns()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in os.getenv('CORS_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:8000,http://127.0.0.1:8000').split(',') if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _serialize_trip_context(trip: Trip | None) -> dict[str, Any] | None:
    if trip is None:
        return None
    return {
        "trip_id": trip.id,
        "destination": trip.destination,
        "style": trip.style,
        "budget": trip.budget,
        "summary": trip.summary,
    }


def _get_current_user_from_auth_header(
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


@api_router.get("/health")
def health() -> dict[str, str]:
    with SessionLocal() as session:
        trip_count = session.query(Trip).count()
    return {"status": "ok", "trips": str(trip_count)}


@api_router.get("/destinations/search")
def search_destinations(q: str = "") -> dict[str, list[dict[str, str]]]:
    catalogue: list[dict[str, str]] = []
    # Add all global countries
    for c_key, c_data in GLOBAL_COUNTRIES.items():
        catalogue.append({"name": c_data["name"], "region": c_data["region"]})
    # Add famous cities
    for city, country_key in COUNTRY_ALIASES.items():
        c_info = GLOBAL_COUNTRIES.get(country_key)
        if c_info and city.lower() != c_info['name'].lower():
            catalogue.append({"name": f"{city.title()}, {c_info['name']}", "region": c_info["region"]})

    query = q.lower().strip()
    if not query:
        return {"results": catalogue[:20]}
    results = [item for item in catalogue if query in item["name"].lower() or query in item["region"].lower()]
    return {"results": results[:20] or catalogue[:10]}


@api_router.get("/weather")
def weather(city: str = "") -> dict[str, Any]:
    return build_weather_response(city)


@api_router.get("/maps/nearby")
def nearby(lat: float, lng: float) -> dict[str, Any]:
    return nearby_places(lat, lng)


@api_router.get("/maps/route")
def route(stops: str = "Hotel,Fort,Museum,Lunch,Beach,Dinner") -> dict[str, Any]:
    return build_route([item.strip() for item in stops.split(',') if item.strip()])


@api_router.get("/places/search")
def places_search(q: str = "") -> dict[str, Any]:
    return search_places(q)


@api_router.get("/faq/search")
def faq_search(q: str = "") -> dict[str, list[dict[str, str]]]:
    faqs = [
        {"question": "How should I get around India?", "answer": "Use metro systems in larger cities, app-based taxis for point-to-point trips, and book trains early for intercity travel."},
        {"question": "What should I pack for India?", "answer": "Pack breathable layers, comfortable walking shoes, sun protection, and modest clothing for temples and heritage sites."},
        {"question": "What is the best way to pay?", "answer": "Keep a small amount of Indian rupees for local vendors and transport, while using UPI or cards where they are accepted."},
        {"question": "How should I plan around the weather?", "answer": "India varies by region and season, so check the destination forecast and leave flexibility for monsoon showers or extreme heat."},
    ]
    return {"results": faqs}


@api_router.get("/research")
def research(destination: str = "Jaipur", start_date: str | None = None, end_date: str | None = None) -> dict[str, Any]:
    try:
        parsed_start = date.fromisoformat(start_date) if start_date else None
        parsed_end = date.fromisoformat(end_date) if end_date else None
    except ValueError as error:
        raise HTTPException(status_code=400, detail="Dates must use YYYY-MM-DD format") from error
    try:
        return build_research_report(destination, parsed_start, parsed_end)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


def _trip_to_response(trip: Trip) -> TripResponse:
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


def _build_pre_trip_checklist(destination: str) -> list[dict[str, Any]]:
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


def _trip_to_list_item(trip: Trip) -> TripListItem:
    return TripListItem(
        trip_id=trip.id,
        destination=trip.destination,
        summary=trip.summary,
        budget=trip.budget,
        style=trip.style,
        version=trip.revisions[-1].version if trip.revisions else 1,
        updated_at=trip.updated_at,
    )


@api_router.get("/trips", response_model=list[TripListItem])
def list_trips(current_user: User | None = Depends(_get_current_user_from_auth_header)) -> list[TripListItem]:
    user = _require_user(current_user)
    with SessionLocal() as session:
        trips = session.scalars(select(Trip).where(Trip.owner_id == user.id).order_by(Trip.updated_at.desc())).all()
        return [_trip_to_list_item(trip) for trip in trips]


@api_router.post("/auth/signup", response_model=TokenResponse)
def signup(payload: UserCreate):
    with SessionLocal() as session:
        existing = session.scalars(select(User).where(User.email == payload.email)).first()
        if existing:
            raise HTTPException(status_code=400, detail="Email already registered")
        user_id = f"user_{uuid4().hex[:10]}"
        user = User(id=user_id, email=payload.email, hashed_password=hash_password(payload.password))
        session.add(user)
        session.commit()
        access_token = create_access_token(user_id, expires_delta=timedelta(days=7))
        return TokenResponse(access_token=access_token)


@api_router.post("/auth/login", response_model=TokenResponse)
def login(payload: LoginRequest):
    with SessionLocal() as session:
        user = session.scalars(select(User).where(User.email == payload.email)).first()
        if not user or not verify_password(payload.password, user.hashed_password):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        access_token = create_access_token(user.id, expires_delta=timedelta(days=7))
        return TokenResponse(access_token=access_token)


@api_router.post("/auth/forgot-password")
def forgot_password(payload: ForgotPasswordRequest):
    # In production, deliver this token through a trusted email provider instead of returning it.
    with SessionLocal() as session:
        user = session.scalars(select(User).where(User.email == payload.email)).first()
        if not user:
            # Don't reveal whether email exists
            return {"status": "ok"}
        nonce = uuid4().hex
        user.reset_nonce = nonce
        user.reset_expires_at = _utcnow() + timedelta(minutes=30)
        session.commit()
        reset_token = create_access_token(user.id, expires_delta=timedelta(minutes=30), token_type="password_reset", nonce=nonce)
        # Developer-only response until an email provider is configured.
        return {"status": "ok", "reset_token": reset_token}


@api_router.post("/auth/reset-password")
def reset_password(payload: ResetPasswordRequest):
    user_id = decode_access_token(payload.token, expected_type="password_reset")
    if not user_id:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    with SessionLocal() as session:
        user = session.get(User, user_id)
        if user is None or not user.reset_nonce or not user.reset_expires_at or user.reset_expires_at < _utcnow():
            raise HTTPException(status_code=400, detail="Invalid or expired reset token")
        if decode_access_token(payload.token, expected_type="password_reset", expected_nonce=user.reset_nonce) != user.id:
            raise HTTPException(status_code=400, detail="Invalid or expired reset token")
        user.hashed_password = hash_password(payload.password)
        user.reset_nonce = None
        user.reset_expires_at = None
        session.commit()
    return {"status": "ok"}


def _require_user(current_user: User | None) -> User:
    if current_user is None:
        raise HTTPException(status_code=401, detail="Authentication required")
    return current_user


def _require_owned_trip(session, trip_id: str, current_user: User | None) -> Trip:
    user = _require_user(current_user)
    trip = session.get(Trip, trip_id)
    if trip is None:
        raise HTTPException(status_code=404, detail="Trip not found")
    if trip.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Forbidden")
    return trip


@api_router.get("/profile", response_model=ProfileResponse)
def get_profile(current_user: User | None = Depends(_get_current_user_from_auth_header)) -> ProfileResponse:
    user = _require_user(current_user)
    return ProfileResponse(email=user.email, profile=TravelProfile(**(user.profile_json or {})))


@api_router.patch("/profile", response_model=ProfileResponse)
def update_profile(payload: ProfileUpdate, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> ProfileResponse:
    user = _require_user(current_user)
    with SessionLocal() as session:
        persisted_user = session.get(User, user.id)
        if persisted_user is None:
            raise HTTPException(status_code=401, detail="Authentication required")
        persisted_user.profile_json = payload.profile.model_dump()
        session.commit()
        return ProfileResponse(email=persisted_user.email, profile=payload.profile)


@api_router.post("/destinations/recommend")
def recommend_destinations(payload: DiscoveryRequest) -> dict[str, Any]:
    interests = {item.lower() for item in payload.interests}
    candidates = [
        {"name": "Switzerland", "region": "Central Europe", "best_for": ["mountains", "nature", "hiking", "adventure", "luxury"], "season": "June to September / Dec to March"},
        {"name": "Japan", "region": "East Asia", "best_for": ["culture", "food", "history", "city", "technology"], "season": "March to May / Sept to Nov"},
        {"name": "France", "region": "Western Europe", "best_for": ["culture", "art", "food", "history", "romantic"], "season": "April to June / Sept to Nov"},
        {"name": "Italy", "region": "Southern Europe", "best_for": ["history", "food", "art", "romantic", "beaches"], "season": "April to June / Sept to Oct"},
        {"name": "United States", "region": "North America", "best_for": ["city", "adventure", "nature", "shopping", "entertainment"], "season": "April to June / Sept to Nov"},
        {"name": "United Kingdom", "region": "Northern Europe", "best_for": ["history", "culture", "city", "museums", "theatre"], "season": "May to September"},
        {"name": "United Arab Emirates", "region": "Middle East", "best_for": ["luxury", "city", "desert", "shopping", "family"], "season": "November to March"},
        {"name": "Thailand", "region": "Southeast Asia", "best_for": ["beaches", "food", "culture", "backpacker", "islands"], "season": "November to February"},
        {"name": "Australia", "region": "Oceania", "best_for": ["beaches", "nature", "wildlife", "adventure", "coffee"], "season": "Sept to Nov / March to May"},
        {"name": "Singapore", "region": "Southeast Asia", "best_for": ["city", "food", "family", "architecture", "shopping"], "season": "Year-round / Nov to Jan"},
        {"name": "Greece", "region": "Southern Europe", "best_for": ["beaches", "history", "islands", "romantic", "food"], "season": "April to June / Sept to Oct"},
        {"name": "Jaipur", "region": "Rajasthan, India", "best_for": ["history", "food", "culture", "heritage"], "season": "October to March"},
        {"name": "Kerala", "region": "South India", "best_for": ["nature", "food", "relaxation", "wellness"], "season": "November to February"},
        {"name": "Goa", "region": "West India", "best_for": ["beaches", "food", "nightlife", "relaxation"], "season": "November to February"},
    ]
    ranked = sorted(
        candidates,
        key=lambda item: len(interests.intersection(item["best_for"])),
        reverse=True,
    )
    return {
        "currency": "INR",
        "duration_days": payload.duration_days,
        "results": ranked[:4],
        "reason": "Ranked for your interests, trip length, and India travel season.",
    }


@api_router.post("/destinations/compare")
def compare_destinations(payload: CompareRequest) -> dict[str, Any]:
    options: list[dict[str, Any]] = []
    for dest in (payload.first_destination, payload.second_destination):
        intel = resolve_country(dest)
        dest_title = dest.strip().title() or intel["name"]
        
        # Build authentic comparison attributes from country intelligence
        top_activities = " · ".join([s.split(" and ")[0].split(" past ")[0].strip() for s in intel["suggestions"][:3]])
        transit_note = intel["transport"][0]["note"] if intel.get("transport") else "Local flights & express rail"
        food_note = ", ".join([r["cuisine"] for r in intel.get("restaurants", [])])
        cost_factor = 0.92 if "Europe" in intel["region"] or "North America" in intel["region"] else 0.85
        estimated_cost = round(payload.budget * cost_factor)

        options.append({
            "destination": dest_title,
            "estimated_cost": estimated_cost,
            "budget_fit": estimated_cost <= payload.budget,
            "travel_time": transit_note,
            "activities": top_activities or "Heritage sites, scenic viewpoints & cultural walks",
            "weather": intel.get("best_season", "Pleasant spring and autumn seasons"),
            "food": food_note or "Regional authentic dining & street food",
            "relaxation": "High: balanced pacing with flexible downtime",
        })
    return {
        "currency": "INR",
        "budget": payload.budget,
        "duration_days": payload.duration_days,
        "options": options,
        "note": "Costs are planning estimates; confirm live transport, hotel, and event prices before booking.",
    }


@api_router.post("/destinations/group-plan")
def group_plan(payload: GroupPlannerRequest) -> dict[str, Any]:
    preferences = [f"{traveler.get('name', 'Traveler')}: {traveler.get('preference', 'flexible')}" for traveler in payload.travelers]
    preference_text = ' · '.join(preferences)
    return {
        "destination": payload.destination,
        "budget": payload.budget,
        "duration_days": payload.duration_days,
        "travelers": payload.travelers,
        "consensus": "Use a balanced base plan with one shared anchor activity each day and optional preference tracks.",
        "plan": [
            "Morning: shared low-cost or public-transport activity",
            "Afternoon: split into preference tracks, then regroup for a meal",
            "Evening: accessible local restaurant with vegetarian options",
        ],
        "constraints_applied": preference_text,
        "budget_strategy": "Reserve 15% for group changes, accessibility needs, and optional activities.",
    }


@api_router.get("/travel/eco")
def eco_recommendations(destination: str = "Jaipur") -> dict[str, Any]:
    city = destination.split(',')[0].strip() or "Jaipur"
    intel = resolve_country(destination)
    return {
        "destination": city,
        "mode": "eco-friendly",
        "priorities": intel["eco"]["priorities"],
        "hotel_preference": intel["eco"]["hotel_preference"],
    }


@api_router.get("/travel/recommendations")
def travel_recommendations(destination: str = "Jaipur", budget: float = 100000) -> dict[str, Any]:
    city = destination.split(',')[0].strip() or "Jaipur"
    intel = resolve_country(destination)
    return {
        "destination": city,
        "country": intel["name"],
        "currency": intel["currency"]["code"],
        "hotels": intel["hotels"],
        "transport": intel["transport"],
        "restaurants": intel["restaurants"],
        "route_tip": intel["route_tip"],
        "etiquette": intel.get("etiquette", {}),
        "notifications": [
            {"type": "departure", "message": f"Add your flight or train schedule for departure reminders to {city}."},
            {"type": "check-in", "message": f"Hotel check-in and reservation updates for {city} will be tracked here."},
        ],
    }


@api_router.post("/assistant/chat", response_model=ChatResponse)
def assistant_chat(payload: ChatRequest, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> ChatResponse:
    with SessionLocal() as session:
        trip: Trip | None = None
        if payload.trip_id:
            trip = session.get(Trip, payload.trip_id)
            if trip is None:
                raise HTTPException(status_code=404, detail="Trip not found")
            if current_user is None or trip.owner_id != current_user.id:
                raise HTTPException(status_code=403, detail="Forbidden")

        result = planner.chat_reply(payload.message, _serialize_trip_context(trip))
        if trip is not None:
            if any(term in payload.message.lower() for term in ('rain', 'storm', 'showers', 'weather')):
                modification = planner.apply_weather_replan(payload.message, trip.itinerary_json or [])
            elif any(term in payload.message.lower() for term in ('delay', 'delayed', 'cancelled', 'canceled', 'disruption')):
                modification = planner.apply_disruption(payload.message, trip.itinerary_json or [])
            else:
                modification = planner.modify_existing_plan(
                    payload.message,
                    trip.destination,
                    trip.style,
                    trip.budget,
                    trip.itinerary_json or [],
                )
            if modification['changed']:
                trip.itinerary_json = modification['itinerary']
                trip.summary = modification.get('summary', trip.summary)
                if 'budget' in modification:
                    trip.budget = modification['budget']
                    trip.budget_breakdown_json = modification['budget_breakdown']
                trip.data_source_notes_json = [*(trip.data_source_notes_json or []), *modification['data_source_notes']]
                next_version = max((revision.version for revision in trip.revisions), default=0) + 1
                session.add(
                    TripRevision(
                        trip_id=trip.id,
                        version=next_version,
                        note=f"Assistant update: {payload.message}",
                        payload_json=modification,
                    )
                )
                session.commit()
                session.refresh(trip)
                result['reply'] = modification['reply']
                result['trip_update'] = _trip_to_response(trip).model_dump(mode='json')
                result['sources'].append('Existing itinerary updated and saved as a new revision')
        return ChatResponse(**result)


@api_router.post("/assistant/vision")
async def vision_assistant(files: list[UploadFile] = File(...), prompt: str = "Which option fits my itinerary best?") -> dict[str, Any]:
    images: list[dict[str, Any]] = []
    for file in files[:5]:
        content = await file.read()
        if not (file.content_type or '').startswith('image/'):
            continue
        images.append({
            'name': file.filename or 'travel-image',
            'media': f"data:{file.content_type};base64,{base64.b64encode(content).decode('ascii')}",
        })
    api_key = os.getenv('OPENAI_API_KEY') or os.getenv('OPENROUTER_API_KEY')
    if not images:
        raise HTTPException(status_code=400, detail='Upload at least one image')
    if not api_key:
        return {
            'provider': 'unconfigured',
            'analysis': 'Image analysis is ready, but no vision model key is configured. Add OPENAI_API_KEY or OPENROUTER_API_KEY to compare hotels or identify monuments.',
            'files': [image['name'] for image in images],
        }

    model = os.getenv('AI_VISION_MODEL') or ('openai/gpt-4o-mini' if os.getenv('OPENROUTER_API_KEY') else 'gpt-4o-mini')
    base_url = os.getenv('OPENAI_BASE_URL') or ('https://openrouter.ai/api/v1' if os.getenv('OPENROUTER_API_KEY') else 'https://api.openai.com/v1')
    content: list[dict[str, Any]] = [{'type': 'text', 'text': prompt}]
    content.extend({'type': 'image_url', 'image_url': {'url': image['media']}} for image in images)
    request = urllib.request.Request(
        f'{base_url}/chat/completions',
        data=json.dumps({'model': model, 'messages': [{'role': 'user', 'content': content}], 'temperature': 0.2}).encode('utf-8'),
        headers={'Content-Type': 'application/json', 'Authorization': f'Bearer {api_key}'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            data = json.loads(response.read().decode('utf-8'))
        analysis = ((data.get('choices') or [{}])[0].get('message') or {}).get('content', 'No visual analysis returned.')
        return {'provider': model, 'analysis': str(analysis), 'files': [image['name'] for image in images]}
    except Exception:
        return {'provider': 'unavailable', 'analysis': 'The vision provider could not be reached. Your images were received; try again when the model service is available.', 'files': [image['name'] for image in images]}


@api_router.post("/trips/{trip_id}/disrupt")
def disrupt_trip(trip_id: str, payload: DisruptionRequest, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)

        modification = planner.apply_disruption(payload.message, trip.itinerary_json or [])
        if not modification['changed']:
            return {'trip': _trip_to_response(trip), 'notification': modification['reply'], 'impact': []}

        trip.itinerary_json = modification['itinerary']
        trip.data_source_notes_json = [*(trip.data_source_notes_json or []), *modification['data_source_notes']]
        next_version = max((revision.version for revision in trip.revisions), default=0) + 1
        session.add(
            TripRevision(
                trip_id=trip.id,
                version=next_version,
                note=f"Disruption update: {payload.message}",
                payload_json=modification,
            )
        )
        session.commit()
        session.refresh(trip)
        return {
            'trip': _trip_to_response(trip),
            'notification': modification['notification'],
            'impact': modification['data_source_notes'],
        }


@api_router.post("/trips/{trip_id}/weather-replan")
def weather_replan_trip(trip_id: str, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)

        weather_data = build_weather_response(trip.destination)
        forecast = weather_data.get('forecast') or []
        wet_forecast = next(
            (item for item in forecast if any(term in str(item.get('condition', '')).lower() for term in ('rain', 'storm', 'showers'))),
            None,
        )
        if wet_forecast is None:
            return {'trip': _trip_to_response(trip), 'notification': 'No heavy rain conflict was found in the current forecast.', 'impact': []}

        modification = planner.apply_weather_replan(
            f"{wet_forecast.get('day', 'Tomorrow')}: {wet_forecast.get('condition', 'Heavy rain')}",
            trip.itinerary_json or [],
        )
        trip.itinerary_json = modification['itinerary']
        trip.data_source_notes_json = [*(trip.data_source_notes_json or []), *modification['data_source_notes']]
        next_version = max((revision.version for revision in trip.revisions), default=0) + 1
        session.add(TripRevision(trip_id=trip.id, version=next_version, note='Weather-aware itinerary replan', payload_json=modification))
        session.commit()
        session.refresh(trip)
        return {
            'trip': _trip_to_response(trip),
            'notification': modification['notification'],
            'impact': modification['data_source_notes'],
            'weather': wet_forecast,
        }


@api_router.post("/uploads", response_model=UploadMetaResponse)
async def upload_file(
    file: UploadFile = File(...),
    trip_id: str | None = None,
    current_user: User | None = Depends(_get_current_user_from_auth_header),
) -> UploadMetaResponse:
    user = _require_user(current_user)
    max_upload_size = 10 * 1024 * 1024
    allowed_types = {'application/pdf', 'text/plain', 'image/jpeg', 'image/png', 'image/webp'}
    content_type = (file.content_type or '').lower()
    if content_type not in allowed_types:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    if trip_id:
        with SessionLocal() as session:
            _require_owned_trip(session, trip_id, user)

    safe_name = os.path.basename(file.filename or "upload.bin")[:120]
    unique_name = f"{uuid4().hex}.upload"
    file_path = UPLOAD_DIR / unique_name
    total_size = 0
    first_chunk = b''
    with file_path.open("wb") as destination:
        while True:
            chunk = await file.read(1024 * 64)
            if not chunk:
                break
            if not first_chunk:
                first_chunk = chunk[:32]
            total_size += len(chunk)
            if total_size > max_upload_size:
                file_path.unlink(missing_ok=True)
                raise HTTPException(status_code=413, detail="File exceeds the 10 MB limit")
            destination.write(chunk)

    signatures = {
        'application/pdf': lambda data: data.startswith(b'%PDF-'),
        'image/jpeg': lambda data: data.startswith(b'\xff\xd8\xff'),
        'image/png': lambda data: data.startswith(b'\x89PNG\r\n\x1a\n'),
        'image/webp': lambda data: data.startswith(b'RIFF') and data[8:12] == b'WEBP',
    }
    validator = signatures.get(content_type)
    if validator and not validator(first_chunk):
        file_path.unlink(missing_ok=True)
        raise HTTPException(status_code=415, detail="File content does not match its type")
    if content_type == 'text/plain':
        try:
            file_path.read_bytes().decode('utf-8')
        except UnicodeDecodeError as error:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=415, detail="Text uploads must be valid UTF-8") from error

    if trip_id and (file.content_type or '').startswith('image/'):
        with SessionLocal() as session:
            trip = session.get(Trip, trip_id)
            if trip is not None and trip.owner_id == user.id:
                entries = list(trip.journal_json or [])
                entries.append({
                    'id': f"journal_{uuid4().hex[:10]}",
                    'kind': 'photo',
                    'text': safe_name,
                    'amount_inr': None,
                    'place': None,
                    'file_path': f'/uploads/{unique_name}',
                    'created_at': _utcnow().isoformat(),
                })
                trip.journal_json = entries
                session.commit()

    return UploadMetaResponse(
        file_name=safe_name,
        file_path=f'/uploads/{unique_name}',
        content_type=content_type,
        size=total_size,
    )


@api_router.get("/trips/{trip_id}", response_model=TripResponse)
def get_trip(trip_id: str, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> TripResponse:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)
        return _trip_to_response(trip)


@api_router.get("/trips/{trip_id}/revisions", response_model=list[RevisionResponse])
def list_trip_revisions(trip_id: str, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> list[RevisionResponse]:
    with SessionLocal() as session:
        _require_owned_trip(session, trip_id, current_user)
        revisions = session.scalars(
            select(TripRevision).where(TripRevision.trip_id == trip_id).order_by(TripRevision.version.desc())
        ).all()
        return [
            RevisionResponse(version=item.version, note=item.note, created_at=item.created_at, payload=item.payload_json)
            for item in revisions
        ]


@api_router.get("/trips/{trip_id}/checklist", response_model=list[ChecklistItem])
def get_trip_checklist(trip_id: str, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> list[ChecklistItem]:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)
        if not trip.checklist_json:
            trip.checklist_json = _build_pre_trip_checklist(trip.destination)
            session.commit()
        return [ChecklistItem(**item) for item in trip.checklist_json]


@api_router.patch("/trips/{trip_id}/checklist", response_model=list[ChecklistItem])
def update_trip_checklist(trip_id: str, payload: ChecklistUpdate, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> list[ChecklistItem]:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)
        trip.checklist_json = [item.model_dump() for item in payload.items]
        session.commit()
        return payload.items


def _journal_diary(entries: list[dict[str, Any]]) -> str:
    notes = [entry['text'] for entry in entries if entry.get('kind') == 'note' and entry.get('text')]
    places = [entry['place'] for entry in entries if entry.get('place')]
    expenses = [entry for entry in entries if entry.get('amount_inr') is not None]
    total_expenses = sum(float(entry['amount_inr']) for entry in expenses)
    parts = ['Your India travel diary is taking shape.']
    if places:
        parts.append(f"You visited {', '.join(dict.fromkeys(places))}.")
    if notes:
        parts.append(f"Notes captured: {' '.join(notes[:3])}")
    if expenses:
        parts.append(f"Logged expenses total ₹{total_expenses:,.0f}.")
    if any(entry.get('kind') == 'photo' for entry in entries):
        parts.append('Your photo memories are attached to this trip.')
    return ' '.join(parts)


@api_router.get("/trips/{trip_id}/journal")
def get_trip_journal(trip_id: str, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)
        entries = [JournalEntry(**entry) for entry in (trip.journal_json or [])]
        return {'entries': entries, 'diary': _journal_diary([entry.model_dump() for entry in entries])}


@api_router.post("/trips/{trip_id}/journal")
def add_trip_journal_entry(trip_id: str, payload: JournalUpdate, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)
        entries = [*(trip.journal_json or []), payload.entry.model_dump(mode='json')]
        trip.journal_json = entries
        session.commit()
        return {'entry': payload.entry, 'diary': _journal_diary(entries)}


@api_router.post("/trips/{trip_id}/expenses")
def add_trip_expense(trip_id: str, payload: ExpenseRequest, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> dict[str, Any]:
    # Prioritize amount following currency symbol (₹, rs, inr), or fall back to any standalone number
    amount_match = re.search(r'(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)', payload.message.lower())
    if not amount_match:
        amount_match = re.search(r'\b([\d,]+(?:\.\d+)?)\b', payload.message)
    if not amount_match:
        raise HTTPException(status_code=400, detail="Include an amount, for example '₹850 dinner'")
    amount = float(amount_match.group(1).replace(',', ''))
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Expense amount must be greater than zero")
    normalized = payload.message.lower()
    category = 'Food' if any(word in normalized for word in ('food', 'dinner', 'lunch', 'breakfast', 'restaurant', 'chai', 'cafe', 'snack', 'thali', 'coffee')) else 'Activities' if any(word in normalized for word in ('museum', 'ticket', 'fort', 'activity', 'monument', 'entry', 'safari', 'palace')) else 'Local travel' if any(word in normalized for word in ('auto', 'taxi', 'metro', 'train', 'bus', 'cab', 'uber', 'rickshaw', 'flight')) else 'Other'
    entry = JournalEntry(
        id=f"journal_{uuid4().hex[:10]}",
        kind='expense',
        text=payload.message,
        category=category,
        amount_inr=amount,
        place=None,
        file_path=None,
        created_at=_utcnow(),
    )
    result = add_trip_journal_entry(trip_id, JournalUpdate(entry=entry), current_user)
    result['category'] = category
    return result


@api_router.post("/trips", response_model=TripResponse)
def create_trip(payload: TripRequest, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> TripResponse:
    user = _require_user(current_user)
    plan = planner.generate(payload)
    trip_id = f"trip_{uuid4().hex[:10]}"
    with SessionLocal() as session:
        request_fingerprint = hashlib.sha256(
            f'{user.id}|{payload.model_dump_json()}'.encode('utf-8')
        ).hexdigest()
        for existing in session.scalars(select(Trip).where(Trip.owner_id == user.id).order_by(Trip.created_at.desc())).all():
            existing_fingerprint = next(
                (str(revision.payload_json.get('request_fingerprint')) for revision in existing.revisions if revision.version == 1),
                None,
            )
            if existing_fingerprint == request_fingerprint:
                return _trip_to_response(existing)
        trip = Trip(
            id=trip_id,
            destination=payload.destination,
            start_date=payload.start_date,
            end_date=payload.end_date,
            budget=payload.budget,
            style=payload.style,
            interests_json=payload.interests,
            food_preferences_json=payload.food_preferences,
            summary=plan["summary"],
            budget_breakdown_json=plan["budget_breakdown"],
            itinerary_json=plan["itinerary"],
            data_source_notes_json=plan["data_source_notes"],
            checklist_json=_build_pre_trip_checklist(payload.destination),
            owner_id=user.id,
        )
        session.add(trip)
        session.add(
            TripRevision(
                trip_id=trip_id,
                version=1,
                note="Initial itinerary generated by planner workflow",
                payload_json={"request": payload.model_dump(mode="json"), "request_fingerprint": request_fingerprint, **plan},
            )
        )
        session.commit()
        session.refresh(trip)
        return _trip_to_response(trip)


@api_router.patch("/trips/{trip_id}/replan", response_model=TripResponse)
def replan_trip(trip_id: str, update: ReplanRequest, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> TripResponse:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)
        current_version = max((revision.version for revision in trip.revisions), default=1)
        if update.expected_version is not None and update.expected_version != current_version:
            raise HTTPException(status_code=409, detail=f"Trip changed since version {update.expected_version}; reload before replanning")

        current_request = TripRequest(
            destination=trip.destination,
            start_date=trip.start_date,
            end_date=trip.end_date,
            budget=trip.budget,
            style=trip.style,
            interests=trip.interests_json or [],
            food_preferences=trip.food_preferences_json or [],
        )
        plan = planner.replan(current_request, update, trip.itinerary_json or [])

        trip.style = update.style or trip.style
        trip.budget = update.budget or trip.budget
        if update.interests is not None:
            trip.interests_json = update.interests
        if update.food_preferences is not None:
            trip.food_preferences_json = update.food_preferences
        trip.summary = plan["summary"]
        trip.budget_breakdown_json = plan["budget_breakdown"]
        trip.itinerary_json = plan["itinerary"]
        trip.data_source_notes_json = plan["data_source_notes"]

        next_version = max((revision.version for revision in trip.revisions), default=0) + 1
        session.add(
            TripRevision(
                trip_id=trip.id,
                version=next_version,
                note=update.note,
                payload_json={"request": current_request.model_dump(mode="json"), "update": update.model_dump(mode="json"), **plan},
            )
        )
        session.commit()
        session.refresh(trip)
        return _trip_to_response(trip)


@api_router.delete("/trips/{trip_id}", status_code=204)
def delete_trip(trip_id: str, current_user: User | None = Depends(_get_current_user_from_auth_header)) -> None:
    with SessionLocal() as session:
        trip = _require_owned_trip(session, trip_id, current_user)
        file_paths = [entry.get('file_path') for entry in (trip.journal_json or []) if entry.get('file_path')]
        session.delete(trip)
        session.commit()
    for raw_path in file_paths:
        if raw_path:
            filename = os.path.basename(raw_path)
            path = UPLOAD_DIR / filename
            if path.parent == UPLOAD_DIR and path.is_file():
                path.unlink(missing_ok=True)


# Serve uploaded media files
app.mount('/uploads', StaticFiles(directory=str(UPLOAD_DIR)), name='uploads')

# Include API routes under /api and root alias
app.include_router(api_router, prefix='/api')
app.include_router(api_router, prefix='', include_in_schema=False)

# Optional standalone static SPA serving for single-container cloud deployments
STATIC_DIR = Path(__file__).resolve().parent.parent / 'static'
if STATIC_DIR.exists() and (STATIC_DIR / 'index.html').exists():
    app.mount('/', StaticFiles(directory=str(STATIC_DIR), html=True), name='static')
