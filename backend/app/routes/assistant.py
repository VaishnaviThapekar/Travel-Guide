import base64
import json
import os
import urllib.request
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from ..db import SessionLocal
from ..deps import (
    get_current_user_from_auth_header,
    planner,
    serialize_trip_context,
    trip_to_response,
)
from ..models import Trip, TripRevision, User
from ..schemas import ChatRequest, ChatResponse

router = APIRouter()


@router.post("/assistant/chat", response_model=ChatResponse)
def assistant_chat(
    payload: ChatRequest,
    current_user: User | None = Depends(get_current_user_from_auth_header),
) -> ChatResponse:
    with SessionLocal() as session:
        trip: Trip | None = None
        if payload.trip_id:
            trip = session.get(Trip, payload.trip_id)
            if trip is None:
                raise HTTPException(status_code=404, detail="Trip not found")
            if current_user is None or trip.owner_id != current_user.id:
                raise HTTPException(status_code=403, detail="Forbidden")

        result = planner.chat_reply(payload.message, serialize_trip_context(trip))
        if trip is not None:
            lowered = payload.message.lower()
            if any(term in lowered for term in ("rain", "storm", "showers", "weather")):
                modification = planner.apply_weather_replan(payload.message, trip.itinerary_json or [])
            elif any(term in lowered for term in ("delay", "delayed", "cancelled", "canceled", "disruption")):
                modification = planner.apply_disruption(payload.message, trip.itinerary_json or [])
            else:
                modification = planner.modify_existing_plan(
                    payload.message,
                    trip.destination,
                    trip.style,
                    trip.budget,
                    trip.itinerary_json or [],
                )
            if modification["changed"]:
                trip.itinerary_json = modification["itinerary"]
                trip.summary = modification.get("summary", trip.summary)
                if "budget" in modification:
                    trip.budget = modification["budget"]
                    trip.budget_breakdown_json = modification["budget_breakdown"]
                trip.data_source_notes_json = [*(trip.data_source_notes_json or []), *modification["data_source_notes"]]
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
                result["reply"] = modification["reply"]
                result["trip_update"] = trip_to_response(trip).model_dump(mode="json")
                result["sources"].append("Existing itinerary updated and saved as a new revision")
        return ChatResponse(**result)


@router.post("/assistant/vision")
async def vision_assistant(
    files: list[UploadFile] = File(...),
    prompt: str = "Which option fits my itinerary best?",
) -> dict[str, Any]:
    images: list[dict[str, Any]] = []
    for file in files[:5]:
        content = await file.read()
        if not (file.content_type or "").startswith("image/"):
            continue
        images.append({
            "name": file.filename or "travel-image",
            "media": f"data:{file.content_type};base64,{base64.b64encode(content).decode('ascii')}",
        })
    api_key = os.getenv("OPENAI_API_KEY") or os.getenv("OPENROUTER_API_KEY")
    if not images:
        raise HTTPException(status_code=400, detail="Upload at least one image")
    if not api_key:
        return {
            "provider": "unconfigured",
            "analysis": "Image analysis is ready, but no vision model key is configured. Add OPENAI_API_KEY or OPENROUTER_API_KEY to compare hotels or identify monuments.",
            "files": [image["name"] for image in images],
        }

    model = os.getenv("AI_VISION_MODEL") or ("openai/gpt-4o-mini" if os.getenv("OPENROUTER_API_KEY") else "gpt-4o-mini")
    base_url = os.getenv("OPENAI_BASE_URL") or ("https://openrouter.ai/api/v1" if os.getenv("OPENROUTER_API_KEY") else "https://api.openai.com/v1")
    content: list[dict[str, Any]] = [{"type": "text", "text": prompt}]
    content.extend({"type": "image_url", "image_url": {"url": image["media"]}} for image in images)
    request = urllib.request.Request(
        f"{base_url}/chat/completions",
        data=json.dumps({"model": model, "messages": [{"role": "user", "content": content}], "temperature": 0.2}).encode("utf-8"),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {api_key}"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            data = json.loads(response.read().decode("utf-8"))
        analysis = ((data.get("choices") or [{}])[0].get("message") or {}).get("content", "No visual analysis returned.")
        return {"provider": model, "analysis": str(analysis), "files": [image["name"] for image in images]}
    except Exception:
        return {
            "provider": "unavailable",
            "analysis": "The vision provider could not be reached. Your images were received; try again when the model service is available.",
            "files": [image["name"] for image in images],
        }
