import hashlib
import os
import re
from typing import Any
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select

from ..db import SessionLocal
from ..deps import (
    build_pre_trip_checklist,
    get_current_user_from_auth_header,
    get_upload_dir,
    planner,
    require_owned_trip,
    require_user,
    trip_to_list_item,
    trip_to_response,
    utcnow,
)
from ..models import Trip, TripRevision, User
from ..schemas import (
    ChecklistItem,
    ChecklistUpdate,
    DisruptionRequest,
    ExpenseRequest,
    JournalEntry,
    JournalUpdate,
    ReplanRequest,
    RevisionResponse,
    TripListItem,
    TripRequest,
    TripResponse,
    UploadMetaResponse,
)
from ..travel_api import build_weather_response

router = APIRouter()


def _journal_diary(entries: list[dict[str, Any]]) -> str:
    notes = [entry["text"] for entry in entries if entry.get("kind") == "note" and entry.get("text")]
    places = [entry["place"] for entry in entries if entry.get("place")]
    expenses = [entry for entry in entries if entry.get("amount_inr") is not None]
    total_expenses = sum(float(entry["amount_inr"]) for entry in expenses)
    parts = ["Your India travel diary is taking shape."]
    if places:
        parts.append(f"You visited {', '.join(dict.fromkeys(places))}.")
    if notes:
        parts.append(f"Notes captured: {' '.join(notes[:3])}")
    if expenses:
        parts.append(f"Logged expenses total ₹{total_expenses:,.0f}.")
    if any(entry.get("kind") == "photo" for entry in entries):
        parts.append("Your photo memories are attached to this trip.")
    return " ".join(parts)


@router.get("/trips", response_model=list[TripListItem])
def list_trips(current_user: User | None = Depends(get_current_user_from_auth_header)) -> list[TripListItem]:
    user = require_user(current_user)
    with SessionLocal() as session:
        trips = session.scalars(select(Trip).where(Trip.owner_id == user.id).order_by(Trip.updated_at.desc())).all()
        return [trip_to_list_item(trip) for trip in trips]


@router.post("/trips/{trip_id}/disrupt")
def disrupt_trip(
    trip_id: str,
    payload: DisruptionRequest,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)

        modification = planner.apply_disruption(payload.message, trip.itinerary_json or [])
        if not modification["changed"]:
            return {"trip": trip_to_response(trip), "notification": modification["reply"], "impact": []}

        trip.itinerary_json = modification["itinerary"]
        trip.data_source_notes_json = [*(trip.data_source_notes_json or []), *modification["data_source_notes"]]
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
            "trip": trip_to_response(trip),
            "notification": modification["notification"],
            "impact": modification["data_source_notes"],
        }


@router.post("/trips/{trip_id}/weather-replan")
def weather_replan_trip(
    trip_id: str,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)

        weather_data = build_weather_response(trip.destination)
        forecast = weather_data.get("forecast") or []
        wet_forecast = next(
            (item for item in forecast if any(term in str(item.get("condition", "")).lower() for term in ("rain", "storm", "showers"))),
            None,
        )
        if wet_forecast is None:
            return {"trip": trip_to_response(trip), "notification": "No heavy rain conflict was found in the current forecast.", "impact": []}

        modification = planner.apply_weather_replan(
            f"{wet_forecast.get('day', 'Tomorrow')}: {wet_forecast.get('condition', 'Heavy rain')}",
            trip.itinerary_json or [],
        )
        trip.itinerary_json = modification["itinerary"]
        trip.data_source_notes_json = [*(trip.data_source_notes_json or []), *modification["data_source_notes"]]
        next_version = max((revision.version for revision in trip.revisions), default=0) + 1
        session.add(TripRevision(trip_id=trip.id, version=next_version, note="Weather-aware itinerary replan", payload_json=modification))
        session.commit()
        session.refresh(trip)
        return {
            "trip": trip_to_response(trip),
            "notification": modification["notification"],
            "impact": modification["data_source_notes"],
            "weather": wet_forecast,
        }


@router.post("/uploads", response_model=UploadMetaResponse)
async def upload_file(
    file: UploadFile = File(...),
    trip_id: str | None = None,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> UploadMetaResponse:
    user = require_user(current_user)
    max_upload_size = 10 * 1024 * 1024
    allowed_types = {"application/pdf", "text/plain", "image/jpeg", "image/png", "image/webp"}
    content_type = (file.content_type or "").lower()
    if content_type not in allowed_types:
        raise HTTPException(status_code=415, detail="Unsupported file type")
    if trip_id:
        with SessionLocal() as session:
            require_owned_trip(session, trip_id, user)

    upload_dir = get_upload_dir()
    upload_dir.mkdir(exist_ok=True, parents=True)

    safe_name = os.path.basename(file.filename or "upload.bin")[:120]
    unique_name = f"{uuid4().hex}.upload"
    file_path = upload_dir / unique_name
    total_size = 0
    first_chunk = b""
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
        "application/pdf": lambda data: data.startswith(b"%PDF-"),
        "image/jpeg": lambda data: data.startswith(b"\xff\xd8\xff"),
        "image/png": lambda data: data.startswith(b"\x89PNG\r\n\x1a\n"),
        "image/webp": lambda data: data.startswith(b"RIFF") and data[8:12] == b"WEBP",
    }
    validator = signatures.get(content_type)
    if validator and not validator(first_chunk):
        file_path.unlink(missing_ok=True)
        raise HTTPException(status_code=415, detail="File content does not match its type")
    if content_type == "text/plain":
        try:
            file_path.read_bytes().decode("utf-8")
        except UnicodeDecodeError as error:
            file_path.unlink(missing_ok=True)
            raise HTTPException(status_code=415, detail="Text uploads must be valid UTF-8") from error

    if trip_id and (file.content_type or "").startswith("image/"):
        with SessionLocal() as session:
            trip = session.get(Trip, trip_id)
            if trip is not None and trip.owner_id == user.id:
                entries = list(trip.journal_json or [])
                entries.append({
                    "id": f"journal_{uuid4().hex[:10]}",
                    "kind": "photo",
                    "text": safe_name,
                    "amount_inr": None,
                    "place": None,
                    "file_path": f"/uploads/{unique_name}",
                    "created_at": utcnow().isoformat(),
                })
                trip.journal_json = entries
                session.commit()

    return UploadMetaResponse(
        file_name=safe_name,
        file_path=f"/uploads/{unique_name}",
        content_type=content_type,
        size=total_size,
    )


@router.get("/trips/{trip_id}", response_model=TripResponse)
def get_trip(trip_id: str, current_user: User | None = Depends(get_current_user_from_auth_header)) -> TripResponse:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
        return trip_to_response(trip)


@router.get("/trips/{trip_id}/revisions", response_model=list[RevisionResponse])
def list_trip_revisions(
    trip_id: str,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> list[RevisionResponse]:
    with SessionLocal() as session:
        require_owned_trip(session, trip_id, current_user)
        revisions = session.scalars(
            select(TripRevision).where(TripRevision.trip_id == trip_id).order_by(TripRevision.version.desc())
        ).all()
        return [
            RevisionResponse(version=item.version, note=item.note, created_at=item.created_at, payload=item.payload_json)
            for item in revisions
        ]


@router.post("/trips/{trip_id}/revisions/{version}/restore", response_model=TripResponse)
def restore_trip_revision(
    trip_id: str,
    version: int,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> TripResponse:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
        target = session.scalars(
            select(TripRevision).where(TripRevision.trip_id == trip_id, TripRevision.version == version)
        ).first()
        if target is None:
            raise HTTPException(status_code=404, detail=f"Revision version {version} not found")

        snapshot = target.payload_json or {}
        request_meta = snapshot.get("request") if isinstance(snapshot.get("request"), dict) else {}
        update_meta = snapshot.get("update") if isinstance(snapshot.get("update"), dict) else {}

        if isinstance(snapshot.get("itinerary"), list):
            trip.itinerary_json = snapshot["itinerary"]
        if isinstance(snapshot.get("summary"), str) and snapshot["summary"].strip():
            trip.summary = snapshot["summary"]

        restored_budget = snapshot.get("budget") or update_meta.get("budget") or request_meta.get("budget")
        if restored_budget is not None:
            trip.budget = float(restored_budget)

        restored_style = snapshot.get("style") or update_meta.get("style") or request_meta.get("style")
        if isinstance(restored_style, str) and restored_style.strip():
            trip.style = restored_style

        if isinstance(snapshot.get("budget_breakdown"), dict):
            trip.budget_breakdown_json = snapshot["budget_breakdown"]

        restored_interests = (
            update_meta.get("interests")
            if update_meta.get("interests") is not None
            else request_meta.get("interests")
        )
        if isinstance(restored_interests, list):
            trip.interests_json = restored_interests

        restored_food = (
            update_meta.get("food_preferences")
            if update_meta.get("food_preferences") is not None
            else request_meta.get("food_preferences")
        )
        if isinstance(restored_food, list):
            trip.food_preferences_json = restored_food

        if isinstance(snapshot.get("data_source_notes"), list):
            trip.data_source_notes_json = snapshot["data_source_notes"]

        next_version = max((revision.version for revision in trip.revisions), default=0) + 1
        session.add(
            TripRevision(
                trip_id=trip.id,
                version=next_version,
                note=f"Restored from version {version}",
                payload_json={
                    "restored_from_version": version,
                    "summary": trip.summary,
                    "budget": trip.budget,
                    "style": trip.style,
                    "budget_breakdown": trip.budget_breakdown_json,
                    "itinerary": trip.itinerary_json,
                    "data_source_notes": trip.data_source_notes_json,
                },
            )
        )
        session.commit()
        session.refresh(trip)
        return trip_to_response(trip)


@router.get("/trips/{trip_id}/checklist", response_model=list[ChecklistItem])
def get_trip_checklist(
    trip_id: str,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> list[ChecklistItem]:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
        if not trip.checklist_json:
            trip.checklist_json = build_pre_trip_checklist(trip.destination)
            session.commit()
        return [ChecklistItem(**item) for item in trip.checklist_json]


@router.patch("/trips/{trip_id}/checklist", response_model=list[ChecklistItem])
def update_trip_checklist(
    trip_id: str,
    payload: ChecklistUpdate,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> list[ChecklistItem]:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
        trip.checklist_json = [item.model_dump() for item in payload.items]
        session.commit()
        return payload.items


@router.get("/trips/{trip_id}/journal")
def get_trip_journal(
    trip_id: str,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
        entries = [JournalEntry(**entry) for entry in (trip.journal_json or [])]
        return {"entries": entries, "diary": _journal_diary([entry.model_dump() for entry in entries])}


@router.post("/trips/{trip_id}/journal")
def add_trip_journal_entry(
    trip_id: str,
    payload: JournalUpdate,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> dict[str, Any]:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
        entries = [*(trip.journal_json or []), payload.entry.model_dump(mode="json")]
        trip.journal_json = entries
        session.commit()
        return {"entry": payload.entry, "diary": _journal_diary(entries)}


@router.post("/trips/{trip_id}/expenses")
def add_trip_expense(
    trip_id: str,
    payload: ExpenseRequest,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> dict[str, Any]:
    amount_match = re.search(r"(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)", payload.message.lower())
    if not amount_match:
        amount_match = re.search(r"\b([\d,]+(?:\.\d+)?)\b", payload.message)
    if not amount_match:
        raise HTTPException(status_code=400, detail="Include an amount, for example '₹850 dinner'")
    amount = float(amount_match.group(1).replace(",", ""))
    if amount <= 0:
        raise HTTPException(status_code=400, detail="Expense amount must be greater than zero")
    normalized = payload.message.lower()
    category = (
        "Food"
        if any(word in normalized for word in ("food", "dinner", "lunch", "breakfast", "restaurant", "chai", "cafe", "snack", "thali", "coffee"))
        else "Activities"
        if any(word in normalized for word in ("museum", "ticket", "fort", "activity", "monument", "entry", "safari", "palace"))
        else "Local travel"
        if any(word in normalized for word in ("auto", "taxi", "metro", "train", "bus", "cab", "uber", "rickshaw", "flight"))
        else "Other"
    )
    entry = JournalEntry(
        id=f"journal_{uuid4().hex[:10]}",
        kind="expense",
        text=payload.message,
        category=category,
        amount_inr=amount,
        place=None,
        file_path=None,
        created_at=utcnow(),
    )
    result = add_trip_journal_entry(trip_id, JournalUpdate(entry=entry), current_user)
    result["category"] = category
    return result


@router.post("/trips", response_model=TripResponse)
def create_trip(
    payload: TripRequest,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> TripResponse:
    user = require_user(current_user)
    plan = planner.generate(payload)
    trip_id = f"trip_{uuid4().hex[:10]}"
    with SessionLocal() as session:
        request_fingerprint = hashlib.sha256(
            f"{user.id}|{payload.model_dump_json()}".encode("utf-8")
        ).hexdigest()
        for existing in session.scalars(select(Trip).where(Trip.owner_id == user.id).order_by(Trip.created_at.desc())).all():
            existing_fingerprint = next(
                (str(revision.payload_json.get("request_fingerprint")) for revision in existing.revisions if revision.version == 1),
                None,
            )
            if existing_fingerprint == request_fingerprint:
                return trip_to_response(existing)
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
            checklist_json=build_pre_trip_checklist(payload.destination),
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
        return trip_to_response(trip)


@router.patch("/trips/{trip_id}/replan", response_model=TripResponse)
def replan_trip(
    trip_id: str,
    update: ReplanRequest,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> TripResponse:
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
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
        return trip_to_response(trip)


@router.delete("/trips/{trip_id}", status_code=204)
def delete_trip(trip_id: str, current_user: User | None = Depends(get_current_user_from_auth_header)) -> None:
    upload_dir = get_upload_dir()
    with SessionLocal() as session:
        trip = require_owned_trip(session, trip_id, current_user)
        file_paths = [entry.get("file_path") for entry in (trip.journal_json or []) if entry.get("file_path")]
        session.delete(trip)
        session.commit()
    for raw_path in file_paths:
        if raw_path:
            filename = os.path.basename(raw_path)
            path = upload_dir / filename
            if path.parent == upload_dir and path.is_file():
                path.unlink(missing_ok=True)
