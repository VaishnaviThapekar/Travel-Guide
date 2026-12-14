# Journey AI — Autonomous Global Travel Guide & Multi-Agent Concierge

An intelligent, full-stack travel-planning application that dynamically generates, visualizes, and optimizes custom trip itineraries for **any country or city worldwide**. Powered by an autonomous multi-agent mesh, high-resolution scenery galleries, live currency conversions, verified safety hotlines, and real-time open intel.

---

## Highlights & Capabilities

### 1. Global Country Intelligence Engine
- **Universal Destination Resolution**: Dynamically resolves 50+ countries and 200+ world cities (Switzerland, Japan, France, Italy, USA, UK, Germany, Spain, UAE, Thailand, Australia, Singapore, Canada, Egypt, Greece, Turkey, Netherlands, Portugal, Austria, New Zealand, Indonesia, South Korea, Maldives, Norway, Iceland, Morocco, Brazil, Mexico, South Africa, India, and more).
- **Country-Specific Hotlines**: Live **Emergency & Safety Hub** displaying official numbers for National Emergency, Police, Ambulance, Fire, and Tourist Assistance based on the active country.
- **Cultural Etiquette & Transit Advisory**: Tailored regional guidance covering local dress codes, dining & tipping norms, public transit passes (SBB, Shinkansen, TGV, Metro, Nol), tap water safety, and electrical plug standards.
- **Real Forex & Currency Converter**: Instant conversion between local destination currencies (CHF, JPY, EUR, USD, GBP, AED, THB, SGD, AUD, CAD, IDR, KRW, NOK, ISK, etc.) and INR.

### 2. Intelligent Scenery & Photography Engine
- **Curated High-Resolution Visuals**: Authentic Unsplash photography mapped per destination for hero banners, destination thumbnails, and day-by-day itinerary stops.
- **Thematic Procedural Fallback**: Unlisted or off-the-beaten-path destinations procedurally load high-quality landscape collections ensuring zero broken visuals.

### 3. Multi-Agent Architecture
- **Route Strategist**: Optimizes daily landmark sequences to minimize commute fatigue and cluster nearby attractions.
- **Weather Sentinel**: Integrates real-time weather forecasts via Open-Meteo and triggers indoor/rainy-day activity replanning.
- **Budget Auditor**: Tracks trip expenses across lodging, food, activities, local travel, and emergency reserves.
- **Safety Guardian**: Surfaces destination-specific emergency hotlines and safety advisories.

### 4. Interactive Trip Studio & Toolkit
- **Day-by-Day Itinerary Cards**: Morning, afternoon, and evening recommendations with transit tips, estimated costs, audio tour guide (TTS), and instant chill/rainy activity swapping.
- **Offline Guide & PWA Support**: Clean print/PDF export, Markdown guide download, and offline service worker fallback ([`sw.js`](frontend/public/sw.js)).
- **Interactive OpenStreetMap Embed**: Radius-based search for cafes, museums, monuments, and nearby places.
- **Multimodal Vision Concierge**: Upload photos of hotels, tickets, or landmarks for AI recognition and itinerary fit.
- **Packing Checklist & Travel Journal**: Checkable packing essentials, categorized expense logging, and a photo-supported travel diary.

---

## Tech Stack

- **Backend**: Python 3.11+, FastAPI, Pydantic v2, SQLAlchemy 2.0 (SQLite default / PostgreSQL-ready via `psycopg`), JWT Auth (`python-jose`, `passlib`).
- **Frontend**: React 19, TypeScript, Tailwind CSS, Vite 6, React Router v6, Vitest + Testing Library.
- **External Services**: Open-Meteo (Weather & Geocoding), OpenStreetMap / Nominatim / Overpass (Places & Routes), optional OpenAI / OpenRouter vision & chat models.

---

## Project Structure

```text
├── .github/workflows/ci.yml   # GitHub Actions CI (pytest + vitest + vite build)
├── .env.example               # Environment configuration template
├── Dockerfile                 # Multi-stage single-container build
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI bootstrap, /api + root mounts, SPA fallback
│   │   ├── deps.py            # Shared auth, ownership guards, serializers
│   │   ├── routes/
│   │   │   ├── auth.py        # Auth signup/login/reset & traveler profile routes
│   │   │   ├── intel.py       # Weather, maps, POI, compare, research & eco routes
│   │   │   ├── trips.py       # Trip CRUD, revisions, checklist, journal & uploads
│   │   │   └── assistant.py   # AI Concierge chat & multimodal vision routes
│   │   ├── countries.py       # Global country intelligence registry & alias resolver
│   │   ├── catalog.py         # Destination suggestions and attraction database
│   │   ├── planner.py         # Autonomous multi-agent itinerary planner
│   │   ├── travel_api.py      # Cached Open-Meteo / Nominatim / Overpass adapters
│   │   ├── research.py        # Destination research report aggregator
│   │   ├── models.py          # SQLAlchemy models (Users, Trips, TripRevisions)
│   │   └── schemas.py         # Pydantic validation schemas
│   ├── tests/
│   │   ├── conftest.py        # Isolated temp DB/uploads & offline HTTP mocks
│   │   ├── test_planner.py    # Unit tests for planner logic
│   │   ├── test_api.py        # Integration tests for API routes & SPA fallback
│   │   └── test_poi.py        # Place search endpoint test
│   └── requirements.txt
└── frontend/
    ├── public/                # PWA manifest, icons, and service worker (sw.js)
    ├── src/
    │   ├── App.tsx            # Trip Studio shell & modal orchestration
    │   ├── LandingPage.tsx    # Global discovery showcase
    │   ├── services/api.ts    # Centralized API client with 401 session sync
    │   ├── auth/              # AuthContext & Login/Signup/Forgot/Reset views
    │   ├── components/
    │   │   ├── ErrorBoundary.tsx
    │   │   ├── common/UIComponents.tsx
    │   │   └── tabs/          # Planner, CountryIntel, Concierge, Discovery, Journal, SavedTrips
    │   ├── hooks/             # useAssistantConcierge, useMapIntel, useTripJournal, useReveal
    │   ├── types/travel.ts    # Shared domain TypeScript interfaces
    │   └── utils/             # globalTravelAtlas.ts & itineraryBuilder.ts
    ├── package.json
    ├── vite.config.ts
    └── vitest.config.ts
```

---

## Getting Started

### Prerequisites
- Python 3.11 or higher
- Node.js 18 or higher & npm

### 1. Configure Environment (Optional for Dev)
```bash
cp .env.example .env
```
In production (`APP_ENV=production`), `SECRET_KEY` must be set to a strong random string.

### 2. Run the Backend API
```bash
cd backend
pip install -r requirements.txt
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
- Backend health check: `http://127.0.0.1:8000/api/health`
- Interactive OpenAPI Swagger docs: `http://127.0.0.1:8000/docs`

### 3. Run the Frontend Dev Server
```bash
cd frontend
npm install
npm run dev
```
- Open in browser: `http://localhost:5173`

---

## Running Tests & Builds

```bash
# Backend test suite (uses isolated temp DB & mocked external HTTP APIs)
python -m pytest backend/tests -v

# Frontend unit & hook tests (Vitest + Testing Library)
npm --prefix frontend test

# Frontend TypeScript check & production Vite bundle
npm --prefix frontend run build
```

---

## License
MIT License. Built for travelers worldwide.
