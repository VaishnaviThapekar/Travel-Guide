from datetime import date
from typing import Any

from fastapi import APIRouter, HTTPException

from ..countries import COUNTRY_ALIASES, GLOBAL_COUNTRIES, resolve_country
from ..db import SessionLocal
from ..models import Trip
from ..research import build_research_report
from ..schemas import CompareRequest, DiscoveryRequest, GroupPlannerRequest
from ..travel_api import build_route, build_weather_response, nearby_places, search_places

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    with SessionLocal() as session:
        trip_count = session.query(Trip).count()
    return {"status": "ok", "trips": str(trip_count)}


@router.get("/destinations/search")
def search_destinations(q: str = "") -> dict[str, list[dict[str, str]]]:
    catalogue: list[dict[str, str]] = []
    for c_data in GLOBAL_COUNTRIES.values():
        catalogue.append({"name": c_data["name"], "region": c_data["region"]})
    for city, country_key in COUNTRY_ALIASES.items():
        c_info = GLOBAL_COUNTRIES.get(country_key)
        if c_info and city.lower() != c_info["name"].lower():
            catalogue.append({"name": f"{city.title()}, {c_info['name']}", "region": c_info["region"]})

    query = q.lower().strip()
    if not query:
        return {"results": catalogue[:20]}
    results = [item for item in catalogue if query in item["name"].lower() or query in item["region"].lower()]
    return {"results": results[:20] or catalogue[:10]}


@router.get("/weather")
def weather(city: str = "") -> dict[str, Any]:
    return build_weather_response(city)


@router.get("/maps/nearby")
def nearby(lat: float, lng: float) -> dict[str, Any]:
    return nearby_places(lat, lng)


@router.get("/maps/route")
def route(stops: str = "Hotel,Fort,Museum,Lunch,Beach,Dinner") -> dict[str, Any]:
    return build_route([item.strip() for item in stops.split(",") if item.strip()])


@router.get("/places/search")
def places_search(q: str = "") -> dict[str, Any]:
    return search_places(q)


@router.get("/faq/search")
def faq_search(q: str = "") -> dict[str, list[dict[str, str]]]:
    faqs = [
        {"question": "How should I get around India?", "answer": "Use metro systems in larger cities, app-based taxis for point-to-point trips, and book trains early for intercity travel."},
        {"question": "What should I pack for India?", "answer": "Pack breathable layers, comfortable walking shoes, sun protection, and modest clothing for temples and heritage sites."},
        {"question": "What is the best way to pay?", "answer": "Keep a small amount of Indian rupees for local vendors and transport, while using UPI or cards where they are accepted."},
        {"question": "How should I plan around the weather?", "answer": "India varies by region and season, so check the destination forecast and leave flexibility for monsoon showers or extreme heat."},
    ]
    return {"results": faqs}


@router.get("/research")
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


@router.post("/destinations/recommend")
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


@router.post("/destinations/compare")
def compare_destinations(payload: CompareRequest) -> dict[str, Any]:
    options: list[dict[str, Any]] = []
    for dest in (payload.first_destination, payload.second_destination):
        intel = resolve_country(dest)
        dest_title = dest.strip().title() or intel["name"]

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


@router.post("/destinations/group-plan")
def group_plan(payload: GroupPlannerRequest) -> dict[str, Any]:
    preferences = [f"{traveler.get('name', 'Traveler')}: {traveler.get('preference', 'flexible')}" for traveler in payload.travelers]
    preference_text = " · ".join(preferences)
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


@router.get("/travel/eco")
def eco_recommendations(destination: str = "Jaipur") -> dict[str, Any]:
    city = destination.split(",")[0].strip() or "Jaipur"
    intel = resolve_country(destination)
    return {
        "destination": city,
        "mode": "eco-friendly",
        "priorities": intel["eco"]["priorities"],
        "hotel_preference": intel["eco"]["hotel_preference"],
    }


@router.get("/travel/recommendations")
def travel_recommendations(destination: str = "Jaipur", budget: float = 100000) -> dict[str, Any]:
    city = destination.split(",")[0].strip() or "Jaipur"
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
