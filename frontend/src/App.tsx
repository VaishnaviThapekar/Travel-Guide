import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.tsx';
import useReveal from './hooks/useReveal.tsx';
import { useAssistantConcierge } from './hooks/useAssistantConcierge.ts';
import { useMapIntel } from './hooks/useMapIntel.ts';
import { useTripJournal } from './hooks/useTripJournal.ts';
import api from './services/api.ts';
import {
    FEATURED_GLOBAL_DESTINATIONS,
    getCountryMetadata,
    getDestinationHeroImage,
} from './utils/globalTravelAtlas.ts';
import {
    BASE_FX_RATES,
    QUICK_CHAT_PROMPTS,
    TRAVEL_MOODS,
    buildItinerary,
    roundBudgetPortion,
} from './utils/itineraryBuilder.ts';
import type {
    FaqApiResponse,
    ItineraryDay,
    MapApiResponse,
    PlaceApiResponse,
    RevisionApiResponse,
    TripApiResponse,
    TripListItem,
    WeatherApiResponse,
} from './types/travel.ts';

import PlannerTab from './components/tabs/PlannerTab.tsx';
import CountryIntelTab from './components/tabs/CountryIntelTab.tsx';
import ConciergeTab from './components/tabs/ConciergeTab.tsx';
import DiscoveryTab from './components/tabs/DiscoveryTab.tsx';
import JournalTab from './components/tabs/JournalTab.tsx';
import SavedTripsTab from './components/tabs/SavedTripsTab.tsx';

type ActiveTab = 'planner' | 'intel' | 'chat' | 'discover' | 'journal' | 'trips';

const AGENT_TABS: Array<{ id: ActiveTab; label: string; icon: string; tag: string }> = [
    { id: 'planner', label: 'Trip Studio', icon: '✨', tag: 'Core Itinerary' },
    { id: 'intel', label: 'Live Intel & Map', icon: '🗺️', tag: 'Realtime Radar' },
    { id: 'chat', label: 'AI Concierge', icon: '🤖', tag: 'Assistant & Vision' },
    { id: 'discover', label: 'Discover & Compare', icon: '🧭', tag: 'Matrix & Toolkit' },
    { id: 'journal', label: 'Journal & Budget', icon: '📓', tag: 'Finances & Diary' },
    { id: 'trips', label: 'Saved Trips & Profile', icon: '🗂️', tag: 'Vault & Revisions' },
];

export default function App() {
    useReveal();

    const [activeTab, setActiveTab] = useState<ActiveTab>('planner');
    const location = useLocation();
    const searchParams = new URLSearchParams(location.search);
    const initialDestination = searchParams.get('destination')?.trim() || 'Jaipur';
    const initialInterest = searchParams.get('interest')?.trim() || 'Food, history, viewpoints';

    const [destination, setDestination] = useState(initialDestination);
    const [startDate, setStartDate] = useState('2026-10-10');
    const [endDate, setEndDate] = useState('2026-10-13');
    const [budget, setBudget] = useState(100000);
    const [style, setStyle] = useState('Balanced');
    const [interests, setInterests] = useState(initialInterest);
    const [ecoMode, setEcoMode] = useState(false);
    const [travelMood, setTravelMood] = useState('Foodie');
    const [tripPrompt, setTripPrompt] = useState(
        'I have ₹30,000, 5 days, and want food, nature, and a little adventure.',
    );
    const [buildRequested, setBuildRequested] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [tripSummary, setTripSummary] = useState(
        'Press Generate plan to create the first itinerary draft. The assistant will explain why each stop was selected and how the budget is distributed.',
    );
    const [budgetBreakdown, setBudgetBreakdown] = useState<Record<string, number>>({});
    const [sourceNotes, setSourceNotes] = useState<string[]>(['Mock AI draft']);
    const [tripId, setTripId] = useState('');
    const [savedTrips, setSavedTrips] = useState<TripListItem[]>([]);
    const [revisionHistory, setRevisionHistory] = useState<RevisionApiResponse[]>([]);
    const [displayDestination, setDisplayDestination] = useState(destination);
    const [displayStyle, setDisplayStyle] = useState(style);
    const [displayBudget, setDisplayBudget] = useState(budget);
    const [generatedItinerary, setGeneratedItinerary] = useState<ItineraryDay[]>(
        buildItinerary(destination, budget, startDate, endDate),
    );
    const [playingDayAudio, setPlayingDayAudio] = useState<number | null>(null);
    const [showShareModal, setShowShareModal] = useState(false);
    const [copiedShare, setCopiedShare] = useState(false);
    const [showCurrencyModal, setShowCurrencyModal] = useState(false);
    const [fxAmount, setFxAmount] = useState('100');
    const [fxCurrency, setFxCurrency] = useState<string>('USD');
    const [istTime, setIstTime] = useState(() => {
        try {
            return new Date().toLocaleTimeString('en-US', {
                timeZone: 'Asia/Kolkata',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true,
            });
        } catch {
            return '12:00 PM';
        }
    });

    const { token } = useAuth();
    const authH = useMemo<Record<string, string>>(
        () => (token ? { Authorization: 'Bearer ' + token } : ({} as Record<string, string>)),
        [token],
    );

    const countryMeta = useMemo(
        () => getCountryMetadata(destination || displayDestination),
        [destination, displayDestination],
    );

    const intel = useMapIntel({
        initialDestination,
        onDestinationSelect: setDestination,
        onError: setError,
    });

    const journal = useTripJournal({
        authH,
        token,
        tripId,
    });

    const concierge = useAssistantConcierge({
        authH,
        tripId,
        onTripUpdate: async (updatedTrip) => {
            applyTripResponse(updatedTrip, { syncInputs: false });
            setSubmitted(true);
            await refreshRevisions(updatedTrip.trip_id);
        },
        onRefreshJournal: journal.refreshJournal,
    });

    useEffect(() => {
        const timer = setInterval(() => {
            try {
                setIstTime(
                    new Date().toLocaleTimeString('en-US', {
                        timeZone: 'Asia/Kolkata',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: true,
                    }),
                );
            } catch {
                // ignore timezone errors on constrained runtimes
            }
        }, 30000);
        return () => clearInterval(timer);
    }, []);

    const fxRates: Record<string, number> = {
        ...BASE_FX_RATES,
        ...(countryMeta.currency ? { [countryMeta.currency.code]: countryMeta.currency.rateToInr } : {}),
    };
    const convertedInr = Math.round(Number(fxAmount || 0) * (fxRates[fxCurrency] ?? 86.8));

    const fallbackItinerary = useMemo(
        () => buildItinerary(destination, budget, startDate, endDate),
        [destination, budget, startDate, endDate],
    );
    const itinerary = generatedItinerary.length > 0 ? generatedItinerary : fallbackItinerary;
    const totalCost = itinerary.reduce((sum, day) => sum + day.cost, 0);
    const dailyCost = Math.round(totalCost / Math.max(itinerary.length, 1));
    const placesToday = Math.min(6, Math.max(3, itinerary.length + 2));
    const displayKey = (destination || displayDestination).split(',')[0].trim();
    const destinationImage = countryMeta.heroImage;
    const activeHeroImage =
        countryMeta.heroImage || getDestinationHeroImage(destination || displayDestination);

    function applyTripResponse(
        tripData: TripApiResponse,
        options: { syncInputs?: boolean } = { syncInputs: true },
    ) {
        setTripId(tripData.trip_id);
        setTripSummary(tripData.summary);
        setBudgetBreakdown(tripData.budget_breakdown);
        setSourceNotes(
            tripData.data_source_notes.length > 0 ? tripData.data_source_notes : ['Trip API response'],
        );
        setDisplayDestination(tripData.destination);
        setDisplayStyle(tripData.style);
        setDisplayBudget(tripData.budget);
        if (options.syncInputs !== false) {
            setDestination(tripData.destination);
            setStartDate(tripData.start_date);
            setEndDate(tripData.end_date);
            setBudget(tripData.budget);
            setStyle(tripData.style);
            setInterests(tripData.interests.join(', '));
        }
        setGeneratedItinerary(
            tripData.itinerary.map((day) => ({
                day: day.day,
                title: day.title,
                morning: day.morning,
                afternoon: day.afternoon,
                evening: day.evening,
                cost: day.cost ?? Math.max(Math.round(tripData.budget / tripData.itinerary.length), 1),
            })),
        );
    }

    function speakText(text: string, dayNum?: number) {
        if (!('speechSynthesis' in window)) {
            alert('Speech audio is not supported in this browser.');
            return;
        }
        if (playingDayAudio !== null) {
            window.speechSynthesis.cancel();
            if (playingDayAudio === (dayNum ?? 0)) {
                setPlayingDayAudio(null);
                return;
            }
        }
        const cleanText = text.replace(/[*#_~`]/g, '');
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.rate = 1.0;
        utterance.pitch = 1.0;
        utterance.onend = () => setPlayingDayAudio(null);
        utterance.onerror = () => setPlayingDayAudio(null);
        setPlayingDayAudio(dayNum ?? 0);
        window.speechSynthesis.speak(utterance);
    }

    function swapDayActivity(dayNumber: number, mode: 'chill' | 'rainy') {
        setGeneratedItinerary((prev) => {
            const base = prev.length > 0 ? prev : fallbackItinerary;
            return base.map((d) => {
                if (d.day !== dayNumber) return d;
                if (mode === 'chill') {
                    return {
                        ...d,
                        title: `${displayKey} - Day ${d.day} (Relaxed Pacing)`,
                        morning: 'Leisurely brunch at a garden cafe, followed by a quiet heritage walk and local artisan galleries',
                        afternoon: 'Low-key exploration of botanical gardens or traditional tea tasting with plenty of rest time',
                        evening: 'Sunset rooftop dining near hotel with a calm, unhurried atmosphere',
                    };
                }
                return {
                    ...d,
                    title: `${displayKey} - Day ${d.day} (Rainy Day Contingency)`,
                    morning: 'Indoor palace museum and royal textile galleries (covered architectural pavilions)',
                    afternoon: 'Covered historic bazaar walk, traditional sweet shop tasting, and handicraft emporium',
                    evening: 'Indoor classical cultural performance and heritage courtyard dining',
                };
            });
        });
    }

    function getShareableText() {
        return [
            `✈️ AI TRAVEL GUIDE: ${displayKey.toUpperCase()} (${itinerary.length} DAYS)`,
            `📅 Dates: ${startDate} to ${endDate} | Style: ${displayStyle} | Vibe: ${travelMood}`,
            `💰 Total Estimated Budget: ₹${totalCost.toLocaleString('en-IN')} (≈ ₹${dailyCost.toLocaleString('en-IN')}/day)`,
            `\n--- DAY-BY-DAY ITINERARY ---`,
            ...itinerary.map(
                (d) =>
                    `\n📍 Day ${d.day}: ${d.title} [₹${d.cost.toLocaleString('en-IN')}]\n` +
                    `   • 09:00 Morning: ${d.morning}\n` +
                    `   • 13:00 Afternoon: ${d.afternoon}\n` +
                    `   • 18:30 Evening: ${d.evening}`,
            ),
            `\n--- ESSENTIAL TRAVEL CONTACTS (${countryMeta.name.toUpperCase()}) ---`,
            `🚨 General Emergency: ${countryMeta.emergency.general}`,
            `🧳 Tourist Assistance: ${countryMeta.emergency.tourist || countryMeta.emergency.general}`,
            `🚑 Ambulance: ${countryMeta.emergency.ambulance} | 👮 Police: ${countryMeta.emergency.police}${countryMeta.emergency.fire ? ` | 🚒 Fire: ${countryMeta.emergency.fire}` : ''}`,
            `\n--- LOCAL ETIQUETTE & TRANSIT ---`,
            `🚇 Transit: ${countryMeta.etiquette.commute}`,
            `💧 Water: ${countryMeta.etiquette.water} | 🔌 Plugs: ${countryMeta.etiquette.plugs}`,
            `\nGenerated by AI Travel Agent Studio`,
        ].join('\n');
    }

    function copyTripPlan() {
        void navigator.clipboard.writeText(getShareableText());
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 2200);
    }

    function downloadOfflineGuide() {
        const text = getShareableText();
        const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${displayKey.replace(/\s+/g, '_')}_Travel_Guide.md`;
        a.click();
        URL.revokeObjectURL(url);
    }

    function buildTripFromPrompt() {
        const amount = tripPrompt.match(/₹\s*([\d,]+)/i)?.[1]?.replace(/,/g, '');
        const days = tripPrompt.match(/(\d+)\s*days?/i)?.[1];
        const knownDestination = FEATURED_GLOBAL_DESTINATIONS.find((item) =>
            tripPrompt.toLowerCase().includes(item.toLowerCase()),
        );
        if (amount) {
            setBudget(Number(amount));
        }
        if (days) {
            const start = new Date(startDate);
            const end = new Date(start);
            end.setDate(start.getDate() + Number(days) - 1);
            setEndDate(end.toISOString().slice(0, 10));
        }
        if (knownDestination) {
            setDestination(knownDestination);
            intel.setMapSearch(knownDestination);
            void intel.refreshMapForDestination(knownDestination);
            void intel.refreshRoute(knownDestination);
        }
        setInterests(`${travelMood}, ${tripPrompt}`);
        setBuildRequested(true);
    }

    useEffect(() => {
        const queryDest = searchParams.get('destination')?.trim();
        if (queryDest && queryDest.toLowerCase() !== destination.toLowerCase()) {
            setDestination(queryDest);
            setDisplayDestination(queryDest);
            intel.setMapSearch(queryDest);
            void intel.refreshMapForDestination(queryDest);
            void intel.refreshRoute(queryDest);
            void intel.refreshTravelRecommendations(queryDest, budget);
            void intel.refreshResearch(queryDest, startDate, endDate);
        }
    }, [location.search]);

    useEffect(() => {
        if (token) {
            void refreshSavedTrips();
            void journal.refreshProfile();
        } else {
            setSavedTrips([]);
        }
        void intel.refreshTravelRecommendations(destination, budget);
        void intel.refreshResearch(destination, startDate, endDate);
        void intel.refreshMapForDestination(destination);
        void intel.refreshRoute(destination);
    }, [token]);

    useEffect(() => {
        if (buildRequested) {
            setBuildRequested(false);
            void generatePlan();
        }
    }, [buildRequested]);

    useEffect(() => {
        if (ecoMode) {
            void intel.refreshEcoRecommendations(destination);
        }
    }, [ecoMode, destination]);

    async function refreshSavedTrips(preferredTripId?: string) {
        if (!token) {
            setSavedTrips([]);
            return;
        }
        try {
            const items = await api.get<TripListItem[]>('/trips', { headers: authH });
            setSavedTrips(items);
            if (preferredTripId) {
                setTripId(preferredTripId);
            }
        } catch {
            // 401 expiry handled centrally by api client
        }
    }

    async function refreshRevisions(activeTripId: string) {
        if (!token) return;
        try {
            const revisions = await api.get<RevisionApiResponse[]>(`/trips/${activeTripId}/revisions`, {
                headers: authH,
            });
            setRevisionHistory(revisions);
        } catch {
            setRevisionHistory([]);
        }
    }

    async function generatePlan() {
        if (loading) return;
        if (!token) {
            const draft = buildItinerary(destination, budget, startDate, endDate);
            setGeneratedItinerary(draft);
            setSubmitted(true);
            setDisplayDestination(destination);
            setDisplayStyle(style);
            setDisplayBudget(budget);
            setTripSummary(
                `A ${style} preview draft for ${destination}. Sign in or create an account to save this trip to your profile.`,
            );
            setError('Sign in or create an account to save trips, track expenses, and use AI features.');
            return;
        }
        setLoading(true);
        setError('');

        const payload = {
            destination,
            start_date: startDate,
            end_date: endDate,
            budget,
            style,
            interests: interests
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean),
            food_preferences: [],
        };

        if (ecoMode) {
            payload.interests.push('eco-friendly public transport and local businesses');
        }

        try {
            const tripData = await api.post<TripApiResponse>('/trips', payload, { headers: authH });
            applyTripResponse(tripData);

            const [weatherRes, faqRes, placesRes] = await Promise.allSettled([
                api.get<WeatherApiResponse>(`/weather?city=${encodeURIComponent(tripData.destination)}`),
                api.get<FaqApiResponse>(`/faq/search?q=${encodeURIComponent(tripData.destination)}`),
                api.get<PlaceApiResponse>(`/places/search?q=${encodeURIComponent(tripData.destination)}`),
            ]);

            if (weatherRes.status === 'fulfilled') {
                intel.setWeather(weatherRes.value);
            }
            if (faqRes.status === 'fulfilled') {
                intel.setFaqResults(faqRes.value.results);
            }
            if (placesRes.status === 'fulfilled') {
                const placesData = placesRes.value;
                intel.setPoiResults(
                    (placesData.results ?? []).slice(0, 6).map((place) => ({
                        name: place.name,
                        category: place.category,
                    })),
                );

                const center = placesData.results?.[0];
                if (center && typeof center.lat === 'number' && typeof center.lng === 'number') {
                    try {
                        const nearbyData = await api.get<MapApiResponse>(
                            `/maps/nearby?lat=${center.lat}&lng=${center.lng}`,
                        );
                        intel.setMapPlaces(
                            (nearbyData.places ?? []).slice(0, 3).map((place) => ({
                                name: place.name,
                                category: place.category,
                                distance_km: place.distance_km,
                            })),
                        );
                        intel.setMapStatus(
                            nearbyData.status === 'no_results'
                                ? 'No nearby mapped places found for this location.'
                                : 'Map pins matched to the selected location.',
                        );
                    } catch {
                        // non-blocking nearby lookup
                    }
                    await intel.refreshMapForDestination(tripData.destination);
                    await intel.refreshRoute(tripData.destination);
                } else {
                    intel.setMapPlaces([]);
                    intel.setMapStatus('No mapped coordinates were returned for this search.');
                }
            }

            await Promise.all([
                intel.refreshTravelRecommendations(tripData.destination, tripData.budget),
                intel.refreshResearch(tripData.destination, tripData.start_date, tripData.end_date),
                journal.refreshChecklist(tripData.trip_id),
                journal.refreshJournal(tripData.trip_id),
                refreshSavedTrips(tripData.trip_id),
                refreshRevisions(tripData.trip_id),
            ]);
            setSubmitted(true);
        } catch (submitError) {
            setError(submitError instanceof Error ? submitError.message : 'Unable to generate trip plan');
            setSubmitted(true);
            setDisplayDestination(destination);
            setDisplayStyle(style);
            setDisplayBudget(budget);
            setGeneratedItinerary(fallbackItinerary);
            setTripSummary(
                `A ${style.toLowerCase()} trip to ${destination} is ready. The plan favors walkable routes, affordable meals, and grouped attractions so the budget stays under control.`,
            );
            setBudgetBreakdown({
                lodging: roundBudgetPortion(budget, 0.4),
                food: roundBudgetPortion(budget, 0.25),
                activities: roundBudgetPortion(budget, 0.2),
                transport: roundBudgetPortion(budget, 0.15),
            });
            setSourceNotes(['Mock fallback data']);
            intel.setWeather(null);
            intel.setPoiResults([]);
            intel.setMapPlaces([]);
            intel.setFaqResults([]);
        } finally {
            setLoading(false);
        }
    }

    async function deleteTrip(tripIdToDelete: string, e?: React.MouseEvent) {
        if (e) e.stopPropagation();
        if (!window.confirm('Are you sure you want to delete this trip?')) {
            return;
        }
        try {
            await api.delete(`/trips/${tripIdToDelete}`, { headers: authH });
            if (tripId === tripIdToDelete) {
                setTripId('');
            }
            await refreshSavedTrips();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to delete trip');
        }
    }

    async function replanForWeather() {
        if (!tripId) {
            concierge.setChatError('Generate or load a trip before checking for weather conflicts.');
            return;
        }
        try {
            const data = await api.post<{ trip: TripApiResponse; notification: string }>(
                `/trips/${tripId}/weather-replan`,
                undefined,
                { headers: authH },
            );
            applyTripResponse(data.trip, { syncInputs: false });
            concierge.setChatMessages((prev) => [...prev, { role: 'assistant', text: data.notification }]);
            await refreshRevisions(data.trip.trip_id);
        } catch (err) {
            concierge.setChatError(err instanceof Error ? err.message : 'Unable to replan around the current forecast.');
        }
    }

    async function loadTrip(tripIdToLoad: string) {
        if (loading) return;
        setLoading(true);
        setError('');
        try {
            const tripData = await api.get<TripApiResponse>(`/trips/${tripIdToLoad}`, { headers: authH });
            applyTripResponse(tripData);
            journal.resetJournalAndChecklist();
            intel.resetIntelState();

            await Promise.all([
                journal.refreshChecklist(tripData.trip_id),
                journal.refreshJournal(tripData.trip_id),
                intel.refreshResearch(tripData.destination, tripData.start_date, tripData.end_date),
                intel.refreshWeatherAndFaq(tripData.destination),
                intel.refreshTravelRecommendations(tripData.destination, tripData.budget),
                intel.refreshMapForDestination(tripData.destination),
                intel.refreshRoute(tripData.destination),
            ]);
            setSubmitted(true);
            await refreshRevisions(tripData.trip_id);
        } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : 'Unable to load trip');
        } finally {
            setLoading(false);
        }
    }

    async function replanTrip() {
        if (!tripId) {
            return;
        }
        setLoading(true);
        setError('');
        try {
            const tripData = await api.patch<TripApiResponse>(
                `/trips/${tripId}/replan`,
                {
                    style,
                    budget,
                    interests: interests.split(',').map((item) => item.trim()).filter(Boolean),
                    food_preferences: [],
                    note: 'User requested a refreshed plan from current preferences',
                },
                { headers: authH },
            );
            applyTripResponse(tripData);
            setSubmitted(true);
            await refreshSavedTrips(tripData.trip_id);
            await refreshRevisions(tripData.trip_id);
        } catch (replanError) {
            setError(replanError instanceof Error ? replanError.message : 'Unable to replan trip');
        } finally {
            setLoading(false);
        }
    }

    async function restoreRevision(version: number) {
        if (!tripId || loading) {
            return;
        }
        setLoading(true);
        setError('');
        try {
            const tripData = await api.post<TripApiResponse>(
                `/trips/${tripId}/revisions/${version}/restore`,
                undefined,
                { headers: authH },
            );
            applyTripResponse(tripData);
            setSubmitted(true);
            await refreshSavedTrips(tripData.trip_id);
            await refreshRevisions(tripData.trip_id);
        } catch (restoreError) {
            setError(restoreError instanceof Error ? restoreError.message : 'Unable to restore revision');
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,113,133,0.18),_transparent_30%),radial-gradient(circle_at_top_right,_rgba(59,130,246,0.18),_transparent_28%),linear-gradient(180deg,#fffdf7_0%,#f8fafc_55%,#eef2ff_100%)] text-slate-900">
            <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
                <header
                    className="site-header travel-hero cinematic-hero mb-6 flex flex-col gap-4 rounded-[32px] border border-white/70 bg-white/70 p-5 shadow-glow backdrop-blur md:flex-row md:items-center md:justify-between"
                    style={{
                        backgroundImage: `linear-gradient(90deg, rgba(15,23,42,.8), rgba(15,23,42,.25)), url(${activeHeroImage})`,
                    }}
                >
                    <div className="max-w-2xl">
                        <p className="text-xs font-semibold uppercase tracking-[0.42em] text-coral">
                            {displayKey} · {travelMood} mode
                        </p>
                        <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-5xl hero-title md:text-6xl">
                            Where do you want to escape to?
                        </h1>
                        <p className="mt-3 max-w-xl text-sm text-slate-100/90 sm:text-base">
                            A concierge-style travel agent that builds itineraries, tracks your budget, and keeps weather and route context in view.
                        </p>
                        <div className="mt-5 flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                className="btn-cta rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-lg shadow-slate-900/10 transition hover:-translate-y-0.5"
                                onClick={() => void generatePlan()}
                            >
                                ✨ Build My Trip
                            </button>
                            <Link
                                to="/login"
                                className="rounded-full border border-white/40 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
                            >
                                View dashboard
                            </Link>
                        </div>
                    </div>
                    <div className="flex flex-col items-end gap-4">
                        <div className="hidden rounded-[24px] border border-white/30 bg-white/10 p-2 shadow-lg shadow-slate-900/10 backdrop-blur-sm md:block">
                            <img src={destinationImage} alt="Travel hero" className="h-28 w-44 rounded-[18px] object-cover shadow-md" />
                        </div>
                        <div className="flex items-center gap-4">
                            <AuthControls />
                        </div>
                    </div>
                </header>

                {/* Agent Telemetry & Live Travel Status Strip */}
                <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white/70 p-3 shadow-sm backdrop-blur-md">
                    <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-bold text-emerald-800">
                                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                                AI Agent Mesh Active
                            </span>
                            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-slate-700 font-medium">
                                🧭 Route Strategist
                            </span>
                            <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-slate-700 font-medium">
                                🌦️ Weather Sentinel
                            </span>
                            <span className="hidden lg:inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-slate-700 font-medium">
                                💰 Budget Auditor
                            </span>
                            <span className="hidden xl:inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-slate-700 font-medium">
                                🛡️ Safety Guardian
                            </span>
                        </div>

                        <div className="flex items-center gap-2.5 ml-auto">
                            <div className="flex items-center gap-1.5 rounded-full bg-slate-100 border border-slate-200 px-3 py-1 font-semibold text-slate-700">
                                <span>🕒</span>
                                <span>{istTime} IST</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    if (countryMeta.currency && countryMeta.currency.code !== 'INR') {
                                        setFxCurrency(countryMeta.currency.code);
                                    }
                                    setShowCurrencyModal(true);
                                }}
                                className="flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1 font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                                title="Open Currency Converter"
                            >
                                <span>💱</span>
                                <span>
                                    FX: 1 {countryMeta.currency.code} ≈ ₹{countryMeta.currency.rateToInr}
                                </span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowShareModal(true)}
                                className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1 font-bold text-white shadow-sm transition hover:bg-slate-800"
                                title="Export or Share Offline Guide"
                            >
                                <span>📥</span>
                                <span>Offline Guide</span>
                            </button>
                        </div>
                    </div>
                </div>

                <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <Badge label="Maps" value="Live-ready" />
                    <Badge label="Weather" value="Contextual" />
                    <Badge label="Budget" value="Tracked" />
                    <Badge label="Trips" value="Saved" />
                </div>

                {/* Agent Mode Switcher HUD */}
                <div className="sticky top-3 z-30 mb-6 rounded-[26px] border border-white/80 bg-white/85 p-2 shadow-lg shadow-slate-900/5 backdrop-blur-md">
                    <div className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-none px-1 py-1">
                        <div className="flex items-center gap-1.5 min-w-max" role="tablist" aria-label="AI Agent Modes">
                            {AGENT_TABS.map((tab) => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        onClick={() => setActiveTab(tab.id)}
                                        className={`group relative flex items-center gap-2.5 rounded-2xl px-4 py-2 text-xs font-bold transition-all duration-200 ${
                                            isActive
                                                ? 'bg-slate-950 text-white shadow-md shadow-slate-950/20'
                                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                        }`}
                                    >
                                        <span className="text-base">{tab.icon}</span>
                                        <div className="text-left">
                                            <span className="block leading-tight">{tab.label}</span>
                                            <span
                                                className={`text-[10px] uppercase tracking-wider font-semibold ${
                                                    isActive ? 'text-slate-300' : 'text-slate-400'
                                                }`}
                                            >
                                                {tab.tag}
                                            </span>
                                        </div>
                                        {tab.id === 'planner' && itinerary.length > 0 && (
                                            <span
                                                className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                                    isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                                                }`}
                                            >
                                                {itinerary.length}d
                                            </span>
                                        )}
                                        {tab.id === 'trips' && savedTrips.length > 0 && (
                                            <span
                                                className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                                    isActive
                                                        ? 'bg-emerald-500 text-white'
                                                        : 'bg-emerald-100 text-emerald-800'
                                                }`}
                                            >
                                                {savedTrips.length}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="hidden lg:flex items-center gap-3 pl-3 border-l border-slate-200 pr-2 min-w-max">
                            <div className="text-right">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    Target Region
                                </p>
                                <p className="text-xs font-extrabold text-ink">{displayKey}</p>
                            </div>
                            <div className="h-6 w-px bg-slate-200" />
                            <div className="text-right">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Budget</p>
                                <p className="text-xs font-extrabold text-emerald-600">
                                    ₹{displayBudget.toLocaleString('en-IN')}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => void generatePlan()}
                                disabled={loading}
                                className="ml-1 flex items-center gap-1.5 rounded-xl bg-[#ef775b] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-50"
                            >
                                {loading ? 'Thinking...' : '⚡ Quick Plan'}
                            </button>
                        </div>
                    </div>
                </div>

                <main className="min-h-[600px] mb-8">
                    {activeTab === 'planner' && (
                        <PlannerTab
                            loading={loading}
                            generatePlan={generatePlan}
                            refreshSavedTrips={refreshSavedTrips}
                            replanTrip={replanTrip}
                            tripId={tripId}
                            tripPrompt={tripPrompt}
                            setTripPrompt={setTripPrompt}
                            buildTripFromPrompt={buildTripFromPrompt}
                            travelMood={travelMood}
                            setTravelMood={setTravelMood}
                            travelMoods={TRAVEL_MOODS}
                            destination={destination}
                            setDestination={setDestination}
                            style={style}
                            setStyle={setStyle}
                            startDate={startDate}
                            setStartDate={setStartDate}
                            endDate={endDate}
                            setEndDate={setEndDate}
                            budget={budget}
                            setBudget={setBudget}
                            interests={interests}
                            setInterests={setInterests}
                            ecoMode={ecoMode}
                            setEcoMode={setEcoMode}
                            ecoTips={intel.ecoTips}
                            featuredDestinations={FEATURED_GLOBAL_DESTINATIONS}
                            displayBudget={displayBudget}
                            displayStyle={displayStyle}
                            displayDestination={displayDestination}
                            itinerary={itinerary}
                            submitted={submitted}
                            tripSummary={tripSummary}
                            error={error}
                            displayKey={displayKey}
                            forecast={intel.forecast}
                            dailyCost={dailyCost}
                            placesToday={placesToday}
                            totalCost={totalCost}
                            playingDayAudio={playingDayAudio}
                            speakText={speakText}
                            swapDayActivity={swapDayActivity}
                            checklist={journal.checklist}
                            newChecklistLabel={journal.newChecklistLabel}
                            setNewChecklistLabel={journal.setNewChecklistLabel}
                            newChecklistCategory={journal.newChecklistCategory}
                            setNewChecklistCategory={journal.setNewChecklistCategory}
                            addCustomChecklistItem={journal.addCustomChecklistItem}
                            toggleChecklistItem={journal.toggleChecklistItem}
                        />
                    )}

                    {activeTab === 'intel' && (
                        <CountryIntelTab
                            mapSearch={intel.mapSearch}
                            setMapSearch={intel.setMapSearch}
                            handleMapSearch={intel.handleMapSearch}
                            mapEmbedUrl={intel.mapEmbedUrl}
                            mapStatus={intel.mapStatus}
                            mapPlaces={intel.mapPlaces}
                            routeStops={intel.routeStops}
                            tripId={tripId}
                            replanForWeather={replanForWeather}
                            forecast={intel.forecast}
                            weather={intel.weather}
                            poiResults={intel.poiResults}
                            researchReport={intel.researchReport}
                        />
                    )}

                    {activeTab === 'chat' && (
                        <ConciergeTab
                            chatMessages={concierge.chatMessages}
                            chatStreaming={concierge.chatStreaming}
                            QUICK_CHAT_PROMPTS={QUICK_CHAT_PROMPTS}
                            chatInput={concierge.chatInput}
                            setChatInput={concierge.setChatInput}
                            askAssistant={concierge.askAssistant}
                            voiceActive={concierge.voiceActive}
                            toggleVoiceInput={concierge.toggleVoiceInput}
                            chatError={concierge.chatError}
                            visionFiles={concierge.visionFiles}
                            setVisionFiles={concierge.setVisionFiles}
                            visionPrompt={concierge.visionPrompt}
                            setVisionPrompt={concierge.setVisionPrompt}
                            analyzeVision={concierge.analyzeVision}
                            visionLoading={concierge.visionLoading}
                            visionResult={concierge.visionResult}
                            uploadFile={concierge.uploadFile}
                            uploading={concierge.uploading}
                            uploadError={concierge.uploadError}
                            uploadStatus={concierge.uploadStatus}
                            uploadFiles={concierge.uploadFiles}
                        />
                    )}

                    {activeTab === 'discover' && (
                        <DiscoveryTab
                            discovering={intel.discovering}
                            discoverIndia={() =>
                                intel.discoverIndia(
                                    budget,
                                    itinerary.length,
                                    journal.profile.interests,
                                    startDate,
                                )
                            }
                            destinationRecommendations={intel.destinationRecommendations}
                            setDestination={setDestination}
                            setMapSearch={intel.setMapSearch}
                            setBudget={setBudget}
                            groupMembers={intel.groupMembers}
                            setGroupMembers={intel.setGroupMembers}
                            createGroupPlan={() => intel.createGroupPlan(destination, budget, itinerary.length)}
                            grouping={intel.grouping}
                            groupPlan={intel.groupPlan}
                            compareFirst={intel.compareFirst}
                            setCompareFirst={intel.setCompareFirst}
                            compareSecond={intel.compareSecond}
                            setCompareSecond={intel.setCompareSecond}
                            compareBudget={intel.compareBudget}
                            setCompareBudget={intel.setCompareBudget}
                            compareDays={intel.compareDays}
                            setCompareDays={intel.setCompareDays}
                            compareDestinations={intel.compareDestinations}
                            comparing={intel.comparing}
                            comparison={intel.comparison}
                            displayKey={displayKey}
                            travelRecommendations={intel.travelRecommendations}
                        />
                    )}

                    {activeTab === 'journal' && (
                        <JournalTab
                            journalDiary={journal.journalDiary}
                            journalNote={journal.journalNote}
                            setJournalNote={journal.setJournalNote}
                            journalPlace={journal.journalPlace}
                            setJournalPlace={journal.setJournalPlace}
                            journalExpense={journal.journalExpense}
                            setJournalExpense={journal.setJournalExpense}
                            addJournalEntry={journal.addJournalEntry}
                            addCategorizedExpense={journal.addCategorizedExpense}
                            tripId={tripId}
                            journalEntries={journal.journalEntries}
                            budgetBreakdown={budgetBreakdown}
                            displayBudget={displayBudget}
                            displayKey={displayKey}
                            faqResults={intel.faqResults}
                            countryMeta={countryMeta}
                        />
                    )}

                    {activeTab === 'trips' && (
                        <SavedTripsTab
                            savedTrips={savedTrips}
                            refreshSavedTrips={() => refreshSavedTrips()}
                            tripId={tripId}
                            loadTrip={loadTrip}
                            deleteTrip={deleteTrip}
                            revisionHistory={revisionHistory}
                            restoreRevision={restoreRevision}
                            loading={loading}
                            profile={journal.profile}
                            setProfile={journal.setProfile}
                            saveProfile={journal.saveProfile}
                            profileStatus={journal.profileStatus}
                            sourceNotes={sourceNotes}
                        />
                    )}
                </main>

                {/* MODAL 1: SHARE & OFFLINE GUIDE */}
                {showShareModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
                        <div className="w-full max-w-2xl rounded-[32px] border border-white/60 bg-white p-6 shadow-2xl">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">
                                        Portable Briefing
                                    </p>
                                    <h3 className="text-xl font-bold text-ink">Export & Share Travel Guide</h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowShareModal(false)}
                                    className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                                >
                                    ✕
                                </button>
                            </div>
                            <div className="mt-4">
                                <p className="text-xs text-slate-500 mb-2">
                                    Save this offline summary to your notes app or forward to travel companions:
                                </p>
                                <textarea
                                    readOnly
                                    value={getShareableText()}
                                    className="h-64 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 outline-none"
                                />
                            </div>
                            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                                <div className="text-xs text-slate-500">
                                    {copiedShare ? (
                                        <span className="font-bold text-emerald-600">✓ Copied to clipboard!</span>
                                    ) : (
                                        'Includes emergency contacts & full itinerary.'
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowShareModal(false);
                                            setTimeout(() => window.print(), 250);
                                        }}
                                        className="rounded-2xl border border-coral/60 text-coral hover:bg-rose-50 px-4 py-2 text-xs font-bold transition shadow-sm"
                                        title="Format and print or export as PDF"
                                    >
                                        🖨️ Print / PDF
                                    </button>
                                    <button
                                        type="button"
                                        onClick={copyTripPlan}
                                        className="rounded-2xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                                    >
                                        📋 Copy Plan
                                    </button>
                                    <button
                                        type="button"
                                        onClick={downloadOfflineGuide}
                                        className="rounded-2xl bg-ink px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                                    >
                                        📥 Download .md File
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODAL 2: LIVE CURRENCY CONVERTER */}
                {showCurrencyModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm animate-fade-in">
                        <div className="w-full max-w-md rounded-[32px] border border-white/60 bg-white p-6 shadow-2xl">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">
                                        Forex Calculator
                                    </p>
                                    <h3 className="text-xl font-bold text-ink">Currency Converter</h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowCurrencyModal(false)}
                                    className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                                >
                                    ✕
                                </button>
                            </div>
                            <div className="mt-5 space-y-4">
                                <div className="flex gap-3">
                                    <div className="flex-1">
                                        <label className="text-xs font-semibold text-slate-500">Amount</label>
                                        <input
                                            type="number"
                                            value={fxAmount}
                                            onChange={(e) => setFxAmount(e.target.value)}
                                            className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-base font-bold text-ink outline-none focus:border-ink"
                                        />
                                    </div>
                                    <div className="w-32">
                                        <label className="text-xs font-semibold text-slate-500">Currency</label>
                                        <select
                                            value={fxCurrency}
                                            onChange={(e) => setFxCurrency(e.target.value)}
                                            className="mt-1 w-full rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-bold text-ink outline-none"
                                        >
                                            {countryMeta.currency &&
                                                !['USD', 'EUR', 'GBP', 'AUD'].includes(countryMeta.currency.code) && (
                                                    <option value={countryMeta.currency.code}>
                                                        {countryMeta.currency.code} ({countryMeta.currency.symbol})
                                                    </option>
                                                )}
                                            <option value="USD">USD ($)</option>
                                            <option value="EUR">EUR (€)</option>
                                            <option value="GBP">GBP (£)</option>
                                            <option value="AUD">AUD ($)</option>
                                            <option value="CHF">CHF (CHF)</option>
                                            <option value="JPY">JPY (¥)</option>
                                            <option value="AED">AED (AED)</option>
                                            <option value="THB">THB (฿)</option>
                                            <option value="SGD">SGD (S$)</option>
                                            <option value="CAD">CAD ($)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4 text-center">
                                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                                        Estimated Indian Rupees
                                    </p>
                                    <p className="mt-1 text-3xl font-black text-emerald-950">
                                        ₹{convertedInr.toLocaleString('en-IN')}
                                    </p>
                                    <p className="mt-1 text-[11px] text-emerald-700">
                                        Rate: 1 {fxCurrency} ≈ ₹{fxRates[fxCurrency]} INR
                                    </p>
                                </div>
                            </div>
                            <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => setShowCurrencyModal(false)}
                                    className="rounded-2xl bg-ink px-5 py-2 text-xs font-bold text-white transition hover:bg-slate-800"
                                >
                                    Done
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function Badge({ label, value }: { label: string; value: string }) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-center travel-badge">
            <div className="text-[11px] font-semibold uppercase tracking-[0.25em] text-slate-500">{label}</div>
            <div className="mt-1 text-sm font-bold text-ink">{value}</div>
        </div>
    );
}

function AuthControls() {
    const { token, logout } = useAuth();
    if (token) {
        return (
            <div className="flex items-center gap-3">
                <Link to="/" className="text-sm font-medium text-slate-700">
                    Dashboard
                </Link>
                <button className="rounded bg-slate-100 px-3 py-1 text-sm" onClick={() => logout()}>
                    Sign out
                </button>
            </div>
        );
    }
    return (
        <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-medium text-slate-700">
                Sign in
            </Link>
            <Link to="/signup" className="rounded bg-ink px-3 py-1 text-sm text-white">
                Get started
            </Link>
        </div>
    );
}
