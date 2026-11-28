import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import useReveal from './hooks/useReveal.tsx';
import { Link, useLocation } from 'react-router-dom';
import { useAuth, authHeader } from './auth/AuthContext.tsx';
import { getApiBaseUrl } from './services/api.ts';
import {
    getScenicImageForDay,
    getDestinationHeroImage,
    getCountryMetadata,
    FEATURED_GLOBAL_DESTINATIONS,
    type CountryMetadata,
} from './utils/globalTravelAtlas.ts';


import type {
    ItineraryDay,
    TripApiResponse,
    TripListItem,
    WeatherApiResponse,
    FaqApiResponse,
    PlaceApiResponse,
    MapApiResponse,
    ResearchReport,
    TravelRecommendations,
    RouteStop,
    DestinationRecommendation,
    ChecklistItem,
    GroupPlan,
    ComparisonOption,
    ChatMessage,
    ChatApiResponse,
    JournalEntry,
    RevisionApiResponse,
    TravelProfile,
    UploadMeta,
} from './types/travel.ts';

import PlannerTab from './components/tabs/PlannerTab.tsx';
import CountryIntelTab from './components/tabs/CountryIntelTab.tsx';
import ConciergeTab from './components/tabs/ConciergeTab.tsx';
import DiscoveryTab from './components/tabs/DiscoveryTab.tsx';
import JournalTab from './components/tabs/JournalTab.tsx';
import SavedTripsTab from './components/tabs/SavedTripsTab.tsx';

const apiBaseUrl = getApiBaseUrl();

const featuredDestinations = FEATURED_GLOBAL_DESTINATIONS;

const travelMoods = [
    { label: 'Relaxed', icon: '🌊', color: 'sea' },
    { label: 'Adventurous', icon: '🏔️', color: 'mint' },
    { label: 'Romantic', icon: '❤️', color: 'rose' },
    { label: 'Backpacker', icon: '🎒', color: 'gold' },
    { label: 'Foodie', icon: '🍜', color: 'peach' },
    { label: 'Culture', icon: '🏛️', color: 'lavender' },
    { label: 'Luxury', icon: '✨', color: 'sand' },
    { label: 'Nature', icon: '🌿', color: 'mint' },
    { label: 'Party', icon: '🎉', color: 'rose' },
];

function buildItinerary(destination: string, budget: number, startDate: string, endDate: string): ItineraryDay[] {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const totalDays = Math.max(Math.ceil((end.getTime() - start.getTime()) / 86_400_000) + 1, 1);
    const dailyBudget = Math.max(Math.round(budget / totalDays), 1);
    const meta = getCountryMetadata(destination);
    const suggestions = meta.suggestions && meta.suggestions.length > 0 ? meta.suggestions : [
        `${destination} historic center and architecture walk`,
        `${destination} central cultural quarter and local food crawl`,
        `${destination} panoramic viewpoint and sunset dining`,
        `${destination} artisan craft bazaar and landmark museum`,
    ];

    return Array.from({ length: totalDays }, (_, index) => {
        const spot1 = suggestions[(index * 2) % suggestions.length];
        const spot2 = suggestions[(index * 2 + 1) % suggestions.length];
        return {
            day: index + 1,
            title: `${meta.name || destination} - Day ${index + 1}`,
            morning: `Morning: ${spot1}`,
            afternoon: `Afternoon: ${spot2} with transit-aware routing`,
            evening: `Evening: Authentic regional culinary dinner near accommodation with budget balance`,
            cost: dailyBudget,
        };
    });
}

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
    const [ecoTips, setEcoTips] = useState<{ destination: string; mode: string; priorities: string[]; hotel_preference: string } | null>(null);
    const [travelMood, setTravelMood] = useState('Foodie');
    const [tripPrompt, setTripPrompt] = useState('I have ₹30,000, 5 days, and want food, nature, and a little adventure.');
    const [buildRequested, setBuildRequested] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [tripSummary, setTripSummary] = useState('Press Generate plan to create the first itinerary draft. The assistant will explain why each stop was selected and how the budget is distributed.');
    const [budgetBreakdown, setBudgetBreakdown] = useState<Record<string, number>>({});
    const [weather, setWeather] = useState<WeatherApiResponse | null>(null);
    const [poiResults, setPoiResults] = useState<Array<{ name: string; category: string }>>([]);
    const [mapPlaces, setMapPlaces] = useState<Array<{ name: string; category: string; distance_km: number }>>([]);
    const [mapStatus, setMapStatus] = useState('');
    const [routeStops, setRouteStops] = useState<RouteStop[]>([]);
    const [travelRecommendations, setTravelRecommendations] = useState<TravelRecommendations | null>(null);
    const [destinationRecommendations, setDestinationRecommendations] = useState<DestinationRecommendation[]>([]);
    const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
    const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
    const [journalDiary, setJournalDiary] = useState('');
    const [journalNote, setJournalNote] = useState('');
    const [journalPlace, setJournalPlace] = useState('');
    const [journalExpense, setJournalExpense] = useState('');
    const [discovering, setDiscovering] = useState(false);
    const [compareFirst, setCompareFirst] = useState('Goa');
    const [compareSecond, setCompareSecond] = useState('Kerala');
    const [compareBudget, setCompareBudget] = useState(30000);
    const [compareDays, setCompareDays] = useState(5);
    const [comparison, setComparison] = useState<ComparisonOption[]>([]);
    const [comparing, setComparing] = useState(false);
    const [groupMembers, setGroupMembers] = useState('Vaishnavi: vegetarian\nFriend 1: adventure\nFriend 2: museums');
    const [groupPlan, setGroupPlan] = useState<GroupPlan | null>(null);
    const [grouping, setGrouping] = useState(false);
    const [researchReport, setResearchReport] = useState<ResearchReport | null>(null);
    const [mapSearch, setMapSearch] = useState(initialDestination);
    const [mapEmbedUrl, setMapEmbedUrl] = useState(
        'https://www.openstreetmap.org/export/embed.html?bbox=75.70%2C26.85%2C75.88%2C26.98&layer=mapnik&marker=26.9124%2C75.7873',
    );
    const [faqResults, setFaqResults] = useState<FaqApiResponse['results']>([]);
    const [sourceNotes, setSourceNotes] = useState<string[]>(['Mock AI draft']);
    const [tripId, setTripId] = useState('');
    const [savedTrips, setSavedTrips] = useState<TripListItem[]>([]);
    const [revisionHistory, setRevisionHistory] = useState<RevisionApiResponse[]>([]);
    const [displayDestination, setDisplayDestination] = useState(destination);
    const countryMeta = useMemo(() => getCountryMetadata(destination || displayDestination), [destination, displayDestination]);
    const [displayStyle, setDisplayStyle] = useState(style);
    const [displayBudget, setDisplayBudget] = useState(budget);
    const [generatedItinerary, setGeneratedItinerary] = useState<ItineraryDay[]>(buildItinerary(destination, budget, startDate, endDate));
    const [chatInput, setChatInput] = useState('Can you optimize day 2 for food + local culture?');
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
        { role: 'assistant', text: 'I can help refine your itinerary. Ask me for budget, route, food, or pacing adjustments.' },
    ]);
    const [chatStreaming, setChatStreaming] = useState(false);
    const [chatError, setChatError] = useState('');
    const [uploadFiles, setUploadFiles] = useState<UploadMeta[]>([]);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [uploadStatus, setUploadStatus] = useState('');
    const [visionFiles, setVisionFiles] = useState<File[]>([]);
    const [visionPrompt, setVisionPrompt] = useState('Which hotel or monument option fits my itinerary best?');
    const [visionResult, setVisionResult] = useState('');
    const [visionLoading, setVisionLoading] = useState(false);
    const [voiceActive, setVoiceActive] = useState(false);
    const [profile, setProfile] = useState<TravelProfile>({
        budget_range: 'mid-range',
        interests: ['food', 'heritage'],
        food_preferences: ['vegetarian-friendly'],
        travel_style: 'balanced',
        preferred_transport: ['train', 'metro'],
    });
    const [profileStatus, setProfileStatus] = useState('');
    const [playingDayAudio, setPlayingDayAudio] = useState<number | null>(null);
    const [showShareModal, setShowShareModal] = useState(false);
    const [copiedShare, setCopiedShare] = useState(false);
    const [showCurrencyModal, setShowCurrencyModal] = useState(false);
    const [fxAmount, setFxAmount] = useState('100');
    const [fxCurrency, setFxCurrency] = useState<string>('USD');
    const [newChecklistLabel, setNewChecklistLabel] = useState('');
    const [newChecklistCategory, setNewChecklistCategory] = useState('Packing');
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

    useEffect(() => {
        const timer = setInterval(() => {
            try {
                setIstTime(new Date().toLocaleTimeString('en-US', {
                    timeZone: 'Asia/Kolkata',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                }));
            } catch {}
        }, 30000);
        return () => clearInterval(timer);
    }, []);

    const FX_RATES: Record<string, number> = {
        USD: 86.8, EUR: 92.5, GBP: 110.2, AUD: 56.2, CHF: 97.5, JPY: 0.58, AED: 23.6,
        THB: 2.55, SGD: 64.5, CAD: 61.2, TRY: 2.50, NZD: 51.5, IDR: 0.0055, KRW: 0.062,
        MVR: 5.60, NOK: 8.10, ISK: 0.62, MAD: 8.70, BRL: 15.2, MXN: 4.30, ZAR: 4.80, INR: 1.0,
        ...(countryMeta.currency ? { [countryMeta.currency.code]: countryMeta.currency.rateToInr } : {}),
    };
    const convertedInr = Math.round(Number(fxAmount || 0) * (FX_RATES[fxCurrency] ?? 86.8));

    const QUICK_CHAT_PROMPTS = [
        'Find 3 top dinner spots for Day 1',
        'What should I pack for this weather?',
        'Any eco-friendly transit tips?',
        'Recommend a quiet sunset viewpoint',
    ];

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
                } else {
                    return {
                        ...d,
                        title: `${displayKey} - Day ${d.day} (Rainy Day Contingency)`,
                        morning: 'Indoor palace museum and royal textile galleries (covered architectural pavilions)',
                        afternoon: 'Covered historic bazaar walk, traditional sweet shop tasting, and handicraft emporium',
                        evening: 'Indoor classical cultural performance and heritage courtyard dining',
                    };
                }
            });
        });
    }

    function addCustomChecklistItem() {
        if (!newChecklistLabel.trim()) return;
        const newItem: ChecklistItem = {
            id: `custom_${Date.now()}`,
            label: newChecklistLabel.trim(),
            category: newChecklistCategory,
            checked: false,
        };
        setChecklist((prev) => [...prev, newItem]);
        setNewChecklistLabel('');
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
                    `   • 18:30 Evening: ${d.evening}`
            ),
            `\n--- ESSENTIAL TRAVEL CONTACTS (INDIA) ---`,
            `🚨 All-in-One Emergency: 112`,
            `🧳 Incredible India Tourist Helpline: 1363 (24x7)`,
            `🚑 Medical Ambulance: 108 | 👮 Police: 100`,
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
    const recognitionRef = useRef<{ stop: () => void } | null>(null);

    const { token } = useAuth();
    const authH = useMemo<Record<string, string>>(() => (token ? { Authorization: 'Bearer ' + token } : ({} as Record<string, string>)), [token]);

    const fallbackItinerary = useMemo(() => buildItinerary(destination, budget, startDate, endDate), [destination, budget, startDate, endDate]);
    const itinerary = generatedItinerary.length > 0 ? generatedItinerary : fallbackItinerary;
    const totalCost = itinerary.reduce((sum, day) => sum + day.cost, 0);
    const forecast = weather?.forecast ?? [
        { day: 'Today', condition: 'Partly cloudy', high_c: 24, low_c: 17 },
        { day: 'Tomorrow', condition: 'Light rain', high_c: 22, low_c: 16 },
    ];
    const dailyCost = Math.round(totalCost / Math.max(itinerary.length, 1));
    const placesToday = Math.min(6, Math.max(3, itinerary.length + 2));
    const activeHeroImage = countryMeta.heroImage || getDestinationHeroImage(destination || displayDestination);

    function buildTripFromPrompt() {
        const amount = tripPrompt.match(/₹\s*([\d,]+)/i)?.[1]?.replace(/,/g, '');
        const days = tripPrompt.match(/(\d+)\s*days?/i)?.[1];
        const knownDestination = FEATURED_GLOBAL_DESTINATIONS.find((item) => tripPrompt.toLowerCase().includes(item.toLowerCase()));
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
            setMapSearch(knownDestination);
            void refreshMapForDestination(knownDestination);
            void refreshRoute(knownDestination);
        }
        setInterests(`${travelMood}, ${tripPrompt}`);
        setBuildRequested(true);
    }

    useEffect(() => {
        const queryDest = searchParams.get('destination')?.trim();
        if (queryDest && queryDest.toLowerCase() !== destination.toLowerCase()) {
            setDestination(queryDest);
            setDisplayDestination(queryDest);
            setMapSearch(queryDest);
            void refreshMapForDestination(queryDest);
            void refreshRoute(queryDest);
            void refreshTravelRecommendations(queryDest, budget);
            void refreshResearch(queryDest, startDate, endDate);
        }
    }, [location.search]);

    useEffect(() => {
        if (token) {
            void refreshSavedTrips();
            void refreshProfile();
        } else {
            setSavedTrips([]);
        }
        void refreshTravelRecommendations(destination, budget);
        void refreshResearch(destination, startDate, endDate);
        void refreshMapForDestination(destination);
        void refreshRoute(destination);
    }, [token]);

    useEffect(() => {
        if (buildRequested) {
            setBuildRequested(false);
            void generatePlan();
        }
    }, [buildRequested]);

    useEffect(() => {
        if (ecoMode) {
            void refreshEcoRecommendations(destination);
        }
    }, [ecoMode, destination]);

    const displayKey = (destination || displayDestination).split(',')[0].trim();
    const destinationImage = countryMeta.heroImage;

    async function generatePlan() {
        if (loading) return;
        if (!token) {
            const draft = buildItinerary(destination, budget, startDate, endDate);
            setGeneratedItinerary(draft);
            setSubmitted(true);
            setDisplayDestination(destination);
            setDisplayStyle(style);
            setDisplayBudget(budget);
            setTripSummary(`A ${style} preview draft for ${destination}. Sign in or create an account to save this trip to your profile.`);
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
            const tripResponse = await fetch(`${apiBaseUrl}/trips`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authH },
                body: JSON.stringify(payload),
            });

            if (!tripResponse.ok) {
                throw new Error('Trip generation failed');
            }

            const tripData = (await tripResponse.json()) as TripApiResponse;
            setTripId(tripData.trip_id);
            setTripSummary(tripData.summary);
            setBudgetBreakdown(tripData.budget_breakdown);
            setSourceNotes(tripData.data_source_notes.length > 0 ? tripData.data_source_notes : ['Trip API response']);
            setDisplayDestination(tripData.destination);
            setDisplayStyle(tripData.style);
            setDisplayBudget(tripData.budget);
            setDestination(tripData.destination);
            setStartDate(tripData.start_date);
            setEndDate(tripData.end_date);
            setBudget(tripData.budget);
            setStyle(tripData.style);
            setInterests(tripData.interests.join(', '));
            setGeneratedItinerary(
                tripData.itinerary.map((day, index) => ({
                    day: day.day,
                    title: day.title,
                    morning: day.morning,
                    afternoon: day.afternoon,
                    evening: day.evening,
                    cost: day.cost ?? Math.max(Math.round(tripData.budget / tripData.itinerary.length), 1),
                })),
            );

            const [weatherResponse, faqResponse, placesResponse] = await Promise.all([
                fetch(`${apiBaseUrl}/weather?city=${encodeURIComponent(tripData.destination)}`),
                fetch(`${apiBaseUrl}/faq/search?q=${encodeURIComponent(tripData.destination)}`),
                fetch(`${apiBaseUrl}/places/search?q=${encodeURIComponent(tripData.destination)}`),
            ]);

            if (weatherResponse.ok) {
                setWeather((await weatherResponse.json()) as WeatherApiResponse);
            }

            if (faqResponse.ok) {
                const faqData = (await faqResponse.json()) as FaqApiResponse;
                setFaqResults(faqData.results);
            }

            if (placesResponse.ok) {
                const placesData = (await placesResponse.json()) as PlaceApiResponse;
                const placeList = (placesData.results ?? []).slice(0, 6).map((place) => ({
                    name: place.name,
                    category: place.category,
                }));
                setPoiResults(placeList);

                const center = placesData.results?.[0];
                if (center && typeof center.lat === 'number' && typeof center.lng === 'number') {
                    const nearbyResponse = await fetch(`${apiBaseUrl}/maps/nearby?lat=${center.lat}&lng=${center.lng}`);
                    if (nearbyResponse.ok) {
                        const nearbyData = (await nearbyResponse.json()) as MapApiResponse;
                        setMapPlaces((nearbyData.places ?? []).slice(0, 3).map((place) => ({
                            name: place.name,
                            category: place.category,
                            distance_km: place.distance_km,
                        })));
                        setMapStatus(nearbyData.status === 'no_results' ? 'No nearby mapped places found for this location.' : 'Map pins matched to the selected location.');
                    }
                    await refreshMapForDestination(tripData.destination);
                    await refreshRoute(tripData.destination);
                } else {
                    setMapPlaces([]);
                    setMapStatus('No mapped coordinates were returned for this search.');
                }
            }

            await refreshTravelRecommendations(tripData.destination, tripData.budget);
            await refreshResearch(tripData.destination, tripData.start_date, tripData.end_date);
            await refreshChecklist(tripData.trip_id);
            await refreshJournal(tripData.trip_id);

            await refreshSavedTrips(tripData.trip_id);
            await refreshRevisions(tripData.trip_id);

            setSubmitted(true);
        } catch (submitError) {
            setError(submitError instanceof Error ? submitError.message : 'Unable to generate trip plan');
            setSubmitted(true);
            setDisplayDestination(destination);
            setDisplayStyle(style);
            setDisplayBudget(budget);
            setGeneratedItinerary(fallbackItinerary);
            setTripSummary(`A ${style.toLowerCase()} trip to ${destination} is ready. The plan favors walkable routes, affordable meals, and grouped attractions so the budget stays under control.`);
            setBudgetBreakdown({
                lodging: roundBudgetPortion(budget, 0.4),
                food: roundBudgetPortion(budget, 0.25),
                activities: roundBudgetPortion(budget, 0.2),
                transport: roundBudgetPortion(budget, 0.15),
            });
            setSourceNotes(['Mock fallback data']);
            setWeather(null);
            setPoiResults([]);
            setMapPlaces([]);
            setFaqResults([]);
        } finally {
            setLoading(false);
        }
    }

    async function refreshMapForDestination(dest: string) {
        setMapSearch(dest);
        setMapPlaces([]);
        setMapStatus('Searching map data...');
        try {
            const response = await fetch(`${apiBaseUrl}/places/search?q=${encodeURIComponent(dest)}`);
            if (!response.ok) {
                setMapStatus('Map search failed. Try the destination name again.');
                return;
            }
            const data = (await response.json()) as PlaceApiResponse;
            const firstMatch = data.results?.[0];
            if (!firstMatch || typeof firstMatch.lat !== 'number' || typeof firstMatch.lng !== 'number') {
                setMapStatus('No mapped result with usable coordinates was found.');
                return;
            }
            const minLng = firstMatch.lng - 0.04;
            const maxLng = firstMatch.lng + 0.04;
            const minLat = firstMatch.lat - 0.03;
            const maxLat = firstMatch.lat + 0.03;
            setMapEmbedUrl(
                `https://www.openstreetmap.org/export/embed.html?bbox=${minLng}%2C${minLat}%2C${maxLng}%2C${maxLat}&layer=mapnik&marker=${firstMatch.lat}%2C${firstMatch.lng}`,
            );
            setMapStatus(data.status === 'estimated_without_coordinates' ? 'Showing estimated place names without map pins.' : 'Map centered on the selected result.');
        } catch {
            setMapPlaces([]);
            setMapStatus('Map services are unavailable right now.');
            setMapEmbedUrl(
                'https://www.openstreetmap.org/export/embed.html?bbox=-9.2209%2C38.6900%2C-9.0400%2C38.7700&layer=mapnik&marker=38.7223%2C-9.1393',
            );
        }
    }

    async function refreshRoute(dest: string) {
        const stops = `${dest},${dest} Fort,${dest} Museum,${dest} Lunch,${dest} Beach,${dest} Dinner`;
        const response = await fetch(`${apiBaseUrl}/maps/route?stops=${encodeURIComponent(stops)}`);
        if (response.ok) {
            const data = (await response.json()) as { stops: RouteStop[] };
            setRouteStops(data.stops);
        }
    }

    async function handleMapSearch() {
        const trimmed = mapSearch.trim();
        if (!trimmed) {
            setMapPlaces([]);
            setMapStatus('Enter a destination or place to search.');
            return;
        }
        await refreshMapForDestination(trimmed);
        setDestination(trimmed);
    }

    async function refreshSavedTrips(preferredTripId?: string) {
        if (!token) {
            setSavedTrips([]);
            return;
        }
        const response = await fetch(`${apiBaseUrl}/trips`, { headers: { ...authH } });
        if (!response.ok) {
            return;
        }
        const items = (await response.json()) as TripListItem[];
        setSavedTrips(items);
        if (preferredTripId) {
            setTripId(preferredTripId);
        }
    }

    async function deleteTrip(tripIdToDelete: string, e?: React.MouseEvent) {
        if (e) e.stopPropagation();
        if (!window.confirm('Are you sure you want to delete this trip?')) {
            return;
        }
        try {
            const response = await fetch(`${apiBaseUrl}/trips/${tripIdToDelete}`, {
                method: 'DELETE',
                headers: { ...authH },
            });
            if (response.ok) {
                if (tripId === tripIdToDelete) {
                    setTripId('');
                }
                await refreshSavedTrips();
            } else {
                setError('Unable to delete trip');
            }
        } catch {
            setError('Network error while deleting trip');
        }
    }

    async function refreshEcoRecommendations(dest: string) {
        try {
            const response = await fetch(`${apiBaseUrl}/travel/eco?destination=${encodeURIComponent(dest)}`);
            if (response.ok) {
                setEcoTips((await response.json()) as { destination: string; mode: string; priorities: string[]; hotel_preference: string });
            }
        } catch {
            // non-blocking
        }
    }

    async function refreshProfile() {
        if (!token) {
            return;
        }
        const response = await fetch(`${apiBaseUrl}/profile`, { headers: { ...authH } });
        if (!response.ok) {
            return;
        }
        const data = (await response.json()) as { profile: TravelProfile };
        setProfile(data.profile);
    }

    async function saveProfile() {
        setProfileStatus('Saving profile...');
        const response = await fetch(`${apiBaseUrl}/profile`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', ...authH },
            body: JSON.stringify({ profile }),
        });
        setProfileStatus(response.ok ? 'Profile saved' : 'Sign in to save your profile');
    }

    async function refreshTravelRecommendations(dest: string, budgetAmount: number) {
        const response = await fetch(`${apiBaseUrl}/travel/recommendations?destination=${encodeURIComponent(dest)}&budget=${budgetAmount}`);
        if (response.ok) {
            setTravelRecommendations((await response.json()) as TravelRecommendations);
        }
    }

    async function refreshChecklist(activeTripId: string) {
        if (!token) return;
        const response = await fetch(`${apiBaseUrl}/trips/${activeTripId}/checklist`, { headers: { ...authH } });
        if (response.ok) {
            setChecklist((await response.json()) as ChecklistItem[]);
        }
    }

    async function refreshJournal(activeTripId: string) {
        if (!token) return;
        const response = await fetch(`${apiBaseUrl}/trips/${activeTripId}/journal`, { headers: { ...authH } });
        if (response.ok) {
            const data = (await response.json()) as { entries: JournalEntry[]; diary: string };
            setJournalEntries(data.entries);
            setJournalDiary(data.diary);
        }
    }

    async function addJournalEntry() {
        if (!tripId || !journalNote.trim()) {
            return;
        }
        const entry: JournalEntry = {
            id: `journal_${Date.now()}`,
            kind: journalExpense ? 'expense' : 'note',
            text: journalNote.trim(),
            amount_inr: journalExpense ? Number(journalExpense) : null,
            place: journalPlace.trim() || null,
            file_path: null,
            created_at: new Date().toISOString(),
        };
        const response = await fetch(`${apiBaseUrl}/trips/${tripId}/journal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authH },
            body: JSON.stringify({ entry }),
        });
        if (response.ok) {
            setJournalNote('');
            setJournalPlace('');
            setJournalExpense('');
            await refreshJournal(tripId);
        }
    }

    async function toggleChecklistItem(itemId: string) {
        if (!tripId) {
            return;
        }
        const nextItems = checklist.map((item) => item.id === itemId ? { ...item, checked: !item.checked } : item);
        setChecklist(nextItems);
        const response = await fetch(`${apiBaseUrl}/trips/${tripId}/checklist`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', ...authH },
            body: JSON.stringify({ items: nextItems }),
        });
        if (!response.ok) {
            setChecklist(checklist);
        }
    }

    async function refreshResearch(dest: string, start: string, end: string) {
        const response = await fetch(`${apiBaseUrl}/research?destination=${encodeURIComponent(dest)}&start_date=${start}&end_date=${end}`);
        if (response.ok) {
            setResearchReport((await response.json()) as ResearchReport);
        }
    }

    async function refreshWeatherAndFaq(dest: string) {
        const [weatherResponse, faqResponse, placesResponse] = await Promise.all([
            fetch(`${apiBaseUrl}/weather?city=${encodeURIComponent(dest)}`),
            fetch(`${apiBaseUrl}/faq/search?q=${encodeURIComponent(dest)}`),
            fetch(`${apiBaseUrl}/places/search?q=${encodeURIComponent(dest)}`),
        ]);
        if (weatherResponse.ok) setWeather((await weatherResponse.json()) as WeatherApiResponse);
        if (faqResponse.ok) setFaqResults(((await faqResponse.json()) as FaqApiResponse).results);
        if (placesResponse.ok) setPoiResults((((await placesResponse.json()) as PlaceApiResponse).results ?? []).slice(0, 6).map((place) => ({ name: place.name, category: place.category })));
    }

    async function replanForWeather() {
        if (!tripId) {
            setChatError('Generate or load a trip before checking for weather conflicts.');
            return;
        }
        const response = await fetch(`${apiBaseUrl}/trips/${tripId}/weather-replan`, {
            method: 'POST',
            headers: { ...authH },
        });
        if (!response.ok) {
            setChatError('Unable to replan around the current forecast.');
            return;
        }
        const data = (await response.json()) as { trip: TripApiResponse; notification: string };
        const updatedTrip = data.trip;
        setTripSummary(updatedTrip.summary);
        setSourceNotes(updatedTrip.data_source_notes);
        setGeneratedItinerary(updatedTrip.itinerary.map((day) => ({
            day: day.day,
            title: day.title,
            morning: day.morning,
            afternoon: day.afternoon,
            evening: day.evening,
            cost: day.cost,
        })));
        setChatMessages((prev) => [...prev, { role: 'assistant', text: data.notification }]);
        await refreshRevisions(updatedTrip.trip_id);
    }

    async function discoverIndia() {
        setDiscovering(true);
        try {
            const response = await fetch(`${apiBaseUrl}/destinations/recommend`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    budget,
                    duration_days: Math.max(itinerary.length, 1),
                    interests: profile.interests,
                    month: Number(startDate.slice(5, 7)),
                }),
            });
            if (response.ok) {
                const data = (await response.json()) as { results: DestinationRecommendation[] };
                setDestinationRecommendations(data.results);
            }
        } finally {
            setDiscovering(false);
        }
    }

    async function compareDestinations() {
        setComparing(true);
        try {
            const response = await fetch(`${apiBaseUrl}/destinations/compare`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    first_destination: compareFirst,
                    second_destination: compareSecond,
                    budget: compareBudget,
                    duration_days: compareDays,
                }),
            });
            if (response.ok) {
                const data = (await response.json()) as { options: ComparisonOption[] };
                setComparison(data.options || []);
            } else {
                setError('Comparison failed. Check destinations and budget.');
            }
        } catch {
            setError('Network error while comparing destinations');
        } finally {
            setComparing(false);
        }
    }

    async function createGroupPlan() {
        setGrouping(true);
        try {
            const travelers = groupMembers.split('\n').map((line) => {
                const [name, preference] = line.split(':');
                return { name: name.trim(), preference: (preference || 'flexible').trim() };
            }).filter((traveler) => traveler.name);
            if (travelers.length === 0) {
                setError('Add at least one traveler with name and preference (e.g. Rahul: culture).');
                return;
            }
            const response = await fetch(`${apiBaseUrl}/destinations/group-plan`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ destination, budget, duration_days: itinerary.length, travelers }),
            });
            if (response.ok) {
                setGroupPlan((await response.json()) as GroupPlan);
            } else {
                setError('Unable to create group plan.');
            }
        } catch {
            setError('Network error while creating group plan');
        } finally {
            setGrouping(false);
        }
    }

    async function addCategorizedExpense() {
        if (!tripId || !journalNote.trim() || !journalExpense) {
            return;
        }
        const response = await fetch(`${apiBaseUrl}/trips/${tripId}/expenses`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authH },
            body: JSON.stringify({ message: `₹${journalExpense} ${journalNote}` }),
        });
        if (response.ok) {
            setJournalNote('');
            setJournalExpense('');
            await refreshJournal(tripId);
        }
    }

    async function refreshRevisions(activeTripId: string) {
        if (!token) return;
        const response = await fetch(`${apiBaseUrl}/trips/${activeTripId}/revisions`, { headers: { ...authH } });
        if (!response.ok) {
            setRevisionHistory([]);
            return;
        }
        setRevisionHistory((await response.json()) as RevisionApiResponse[]);
    }

    async function loadTrip(tripIdToLoad: string) {
        if (loading) return;
        setLoading(true);
        setError('');
        try {
            const response = await fetch(`${apiBaseUrl}/trips/${tripIdToLoad}`, { headers: { ...authH } });
            if (!response.ok) {
                throw new Error('Saved trip not found');
            }
            const tripData = (await response.json()) as TripApiResponse;
            setTripId(tripData.trip_id);
            setTripSummary(tripData.summary);
            setBudgetBreakdown(tripData.budget_breakdown);
            setSourceNotes(tripData.data_source_notes);
            setDisplayDestination(tripData.destination);
            setDisplayStyle(tripData.style);
            setDisplayBudget(tripData.budget);
            setDestination(tripData.destination);
            setStartDate(tripData.start_date);
            setEndDate(tripData.end_date);
            setBudget(tripData.budget);
            setStyle(tripData.style);
            setInterests(tripData.interests.join(', '));
            setGeneratedItinerary(
                tripData.itinerary.map((day) => ({
                    day: day.day,
                    title: day.title,
                    morning: day.morning,
                    afternoon: day.afternoon,
                    evening: day.evening,
                    cost: day.cost,
                })),
            );
            setChecklist([]);
            setJournalEntries([]);
            setJournalDiary('');
            setResearchReport(null);
            setWeather(null);
            setFaqResults([]);
            setTravelRecommendations(null);
            setPoiResults([]);
            setMapPlaces([]);
            setRouteStops([]);
            setMapStatus('Loading selected trip location...');
            await Promise.all([
                refreshChecklist(tripData.trip_id),
                refreshJournal(tripData.trip_id),
                refreshResearch(tripData.destination, tripData.start_date, tripData.end_date),
                refreshWeatherAndFaq(tripData.destination),
                refreshTravelRecommendations(tripData.destination, tripData.budget),
                refreshMapForDestination(tripData.destination),
                refreshRoute(tripData.destination),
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
            const response = await fetch(`${apiBaseUrl}/trips/${tripId}/replan`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', ...authH },
                body: JSON.stringify({
                    style,
                    budget,
                    interests: interests.split(',').map((item) => item.trim()).filter(Boolean),
                    food_preferences: [],
                    note: 'User requested a refreshed plan from current preferences',
                }),
            });

            if (!response.ok) {
                throw new Error('Unable to replan trip');
            }

            const tripData = (await response.json()) as TripApiResponse;
            setTripSummary(tripData.summary);
            setBudgetBreakdown(tripData.budget_breakdown);
            setSourceNotes(tripData.data_source_notes);
            setDisplayDestination(tripData.destination);
            setDisplayStyle(tripData.style);
            setDisplayBudget(tripData.budget);
            setDestination(tripData.destination);
            setStartDate(tripData.start_date);
            setEndDate(tripData.end_date);
            setBudget(tripData.budget);
            setStyle(tripData.style);
            setInterests(tripData.interests.join(', '));
            setGeneratedItinerary(
                tripData.itinerary.map((day) => ({
                    day: day.day,
                    title: day.title,
                    morning: day.morning,
                    afternoon: day.afternoon,
                    evening: day.evening,
                    cost: day.cost,
                })),
            );
            setSubmitted(true);
            await refreshSavedTrips(tripData.trip_id);
            await refreshRevisions(tripData.trip_id);
        } catch (replanError) {
            setError(replanError instanceof Error ? replanError.message : 'Unable to replan trip');
        } finally {
            setLoading(false);
        }
    }

    async function askAssistant(providedText?: string) {
        const text = (providedText ?? chatInput).trim();
        if (!text || chatStreaming) {
            return;
        }

        setChatError('');
        setChatStreaming(true);
        setChatMessages((prev) => [...prev, { role: 'user', text }]);
        if (!providedText) {
            setChatInput('');
        }

        try {
            const response = await fetch(`${apiBaseUrl}/assistant/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authH },
                body: JSON.stringify({ message: text, trip_id: tripId || null }),
            });

            if (!response.ok) {
                throw new Error('Assistant request failed');
            }

            const data = (await response.json()) as ChatApiResponse;
            const tokens = data.stream_tokens?.length ? data.stream_tokens : data.reply.split(' ');

            if (data.trip_update) {
                const updatedTrip = data.trip_update;
                setTripId(updatedTrip.trip_id);
                setTripSummary(updatedTrip.summary);
                setBudgetBreakdown(updatedTrip.budget_breakdown);
                setSourceNotes(updatedTrip.data_source_notes);
                setDisplayDestination(updatedTrip.destination);
                setDisplayStyle(updatedTrip.style);
                setDisplayBudget(updatedTrip.budget);
                setGeneratedItinerary(updatedTrip.itinerary.map((day) => ({
                    day: day.day,
                    title: day.title,
                    morning: day.morning,
                    afternoon: day.afternoon,
                    evening: day.evening,
                    cost: day.cost,
                })));
                setSubmitted(true);
                await refreshRevisions(updatedTrip.trip_id);
            }

            setChatMessages((prev) => [...prev, { role: 'assistant', text: '' }]);
            let partial = '';
            for (const token of tokens) {
                partial = partial ? `${partial} ${token}` : token;
                setChatMessages((prev) => {
                    const next = [...prev];
                    const idx = next.length - 1;
                    if (idx >= 0 && next[idx].role === 'assistant') {
                        next[idx] = { ...next[idx], text: partial };
                    }
                    return next;
                });
                await delay(22);
            }
        } catch (assistantError) {
            setChatError(assistantError instanceof Error ? assistantError.message : 'Assistant unavailable');
        } finally {
            setChatStreaming(false);
        }
    }

    async function uploadFile(event: React.ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }

        setUploading(true);
        setUploadError('');
        setUploadStatus('Uploading...');
        const formData = new FormData();
        formData.append('file', file);
        if (tripId) {
            formData.append('trip_id', tripId);
        }

        try {
            const response = await fetch(`${apiBaseUrl}/uploads`, {
                method: 'POST',
                headers: { ...authH },
                body: formData,
            });

            if (!response.ok) {
                throw new Error('Upload failed');
            }

            const uploaded = (await response.json()) as UploadMeta;
            setUploadFiles((prev) => [uploaded, ...prev]);
            setUploadStatus(`${uploaded.file_name} uploaded successfully.`);
            if (tripId) {
                await refreshJournal(tripId);
            }
        } catch (uploadError) {
            setUploadError(uploadError instanceof Error ? uploadError.message : 'Upload failed');
            setUploadStatus('');
        } finally {
            setUploading(false);
            event.target.value = '';
        }
    }

    async function analyzeVision() {
        if (visionFiles.length === 0) {
            return;
        }
        setVisionLoading(true);
        const formData = new FormData();
        visionFiles.forEach((file) => formData.append('files', file));
        formData.append('prompt', visionPrompt);
        try {
            const response = await fetch(`${apiBaseUrl}/assistant/vision`, { method: 'POST', body: formData });
            const data = (await response.json()) as { analysis?: string };
            setVisionResult(data.analysis ?? 'No visual analysis returned.');
        } finally {
            setVisionLoading(false);
        }
    }

    function toggleVoiceInput() {
        const recognitionCtor = (window as typeof window & {
            SpeechRecognition?: new () => {
                lang: string;
                continuous: boolean;
                interimResults: boolean;
                onstart: (() => void) | null;
                onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>> }) => void) | null;
                onend: (() => void) | null;
                onerror: ((event: { error: string }) => void) | null;
                start: () => void;
                stop: () => void;
            };
            webkitSpeechRecognition?: new () => {
                lang: string;
                continuous: boolean;
                interimResults: boolean;
                onstart: (() => void) | null;
                onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>> }) => void) | null;
                onend: (() => void) | null;
                onerror: ((event: { error: string }) => void) | null;
                start: () => void;
                stop: () => void;
            };
        }).SpeechRecognition || (window as typeof window & { webkitSpeechRecognition?: new () => { lang: string; continuous: boolean; interimResults: boolean; onstart: (() => void) | null; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>> }) => void) | null; onend: (() => void) | null; onerror: ((event: { error: string }) => void) | null; start: () => void; stop: () => void; } }).webkitSpeechRecognition;

        if (!recognitionCtor) {
            setChatError('Voice input is not supported in this browser. Try typing your prompt instead.');
            return;
        }

        if (voiceActive) {
            recognitionRef.current?.stop();
            return;
        }

        let latestTranscript = '';
        const recognition = new recognitionCtor();
        recognitionRef.current = recognition;
        recognition.lang = 'en-US';
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => setVoiceActive(true);
        recognition.onresult = (event) => {
            const transcript = Array.from(event.results)
                .map((result) => Array.from(result).map((entry) => entry.transcript).join(' '))
                .join(' ')
                .trim();

            if (!transcript) {
                return;
            }

            latestTranscript = transcript;
            setChatInput(transcript);
        };
        recognition.onend = () => {
            setVoiceActive(false);
            recognitionRef.current = null;
            const spokenText = latestTranscript.trim();
            if (spokenText) {
                setChatInput(spokenText);
                void askAssistant(spokenText);
            }
        };
        recognition.onerror = (event) => {
            setChatError(`Voice input failed: ${event.error}`);
            setVoiceActive(false);
            recognitionRef.current = null;
        };

        recognition.start();
        setChatMessages((prev) => [
            ...prev,
            {
                role: 'assistant',
                text: 'Voice mode is on. Speak naturally and I will turn your request into an assistant prompt.',
            },
        ]);
    }

    return (
        <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,113,133,0.18),_transparent_30%),radial-gradient(circle_at_top_right,_rgba(59,130,246,0.18),_transparent_28%),linear-gradient(180deg,#fffdf7_0%,#f8fafc_55%,#eef2ff_100%)] text-slate-900">
            <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
                <header className="site-header travel-hero cinematic-hero mb-6 flex flex-col gap-4 rounded-[32px] border border-white/70 bg-white/70 p-5 shadow-glow backdrop-blur md:flex-row md:items-center md:justify-between" style={{ backgroundImage: `linear-gradient(90deg, rgba(15,23,42,.8), rgba(15,23,42,.25)), url(${activeHeroImage})` }}>
                    <div className="max-w-2xl">
                        <p className="text-xs font-semibold uppercase tracking-[0.42em] text-coral">{displayKey} · {travelMood} mode</p>
                        <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-5xl hero-title md:text-6xl">Where do you want to escape to?</h1>
                        <p className="mt-3 max-w-xl text-sm text-slate-100/90 sm:text-base">A concierge-style travel agent that builds itineraries, tracks your budget, and keeps weather and route context in view.</p>
                        <div className="mt-5 flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                className="btn-cta rounded-full bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-lg shadow-slate-900/10 transition hover:-translate-y-0.5"
                                onClick={() => void generatePlan()}
                            >
                                ✨ Build My Trip
                            </button>
                            <Link to="/login" className="rounded-full border border-white/40 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15">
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
                        {/* Active Multi-Agent Mesh */}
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

                        {/* Live Destination Telemetry & Actions */}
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
                                <span>FX: 1 {countryMeta.currency.code} ≈ ₹{countryMeta.currency.rateToInr}</span>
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
                                            <span className={`text-[10px] uppercase tracking-wider font-semibold ${isActive ? 'text-slate-300' : 'text-slate-400'}`}>
                                                {tab.tag}
                                            </span>
                                        </div>
                                        {tab.id === 'planner' && itinerary.length > 0 && (
                                            <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                                                {itinerary.length}d
                                            </span>
                                        )}
                                        {tab.id === 'trips' && savedTrips.length > 0 && (
                                            <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${isActive ? 'bg-emerald-500 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                                                {savedTrips.length}
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="hidden lg:flex items-center gap-3 pl-3 border-l border-slate-200 pr-2 min-w-max">
                            <div className="text-right">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Target Region</p>
                                <p className="text-xs font-extrabold text-ink">{displayKey}</p>
                            </div>
                            <div className="h-6 w-px bg-slate-200" />
                            <div className="text-right">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Budget</p>
                                <p className="text-xs font-extrabold text-emerald-600">₹{displayBudget.toLocaleString('en-IN')}</p>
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
                            travelMoods={travelMoods}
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
                            ecoTips={ecoTips}
                            featuredDestinations={featuredDestinations}
                            displayBudget={displayBudget}
                            displayStyle={displayStyle}
                            displayDestination={displayDestination}
                            itinerary={itinerary}
                            submitted={submitted}
                            tripSummary={tripSummary}
                            error={error}
                            displayKey={displayKey}
                            forecast={forecast}
                            dailyCost={dailyCost}
                            placesToday={placesToday}
                            totalCost={totalCost}
                            playingDayAudio={playingDayAudio}
                            speakText={speakText}
                            swapDayActivity={swapDayActivity}
                            checklist={checklist}
                            newChecklistLabel={newChecklistLabel}
                            setNewChecklistLabel={setNewChecklistLabel}
                            newChecklistCategory={newChecklistCategory}
                            setNewChecklistCategory={setNewChecklistCategory}
                            addCustomChecklistItem={addCustomChecklistItem}
                            toggleChecklistItem={toggleChecklistItem}
                        />
                    )}

                    {activeTab === 'intel' && (
                        <CountryIntelTab
                            mapSearch={mapSearch}
                            setMapSearch={setMapSearch}
                            handleMapSearch={handleMapSearch}
                            mapEmbedUrl={mapEmbedUrl}
                            mapStatus={mapStatus}
                            mapPlaces={mapPlaces}
                            routeStops={routeStops}
                            tripId={tripId}
                            replanForWeather={replanForWeather}
                            forecast={forecast}
                            weather={weather}
                            poiResults={poiResults}
                            researchReport={researchReport}
                        />
                    )}

                    {activeTab === 'chat' && (
                        <ConciergeTab
                            chatMessages={chatMessages}
                            chatStreaming={chatStreaming}
                            QUICK_CHAT_PROMPTS={QUICK_CHAT_PROMPTS}
                            chatInput={chatInput}
                            setChatInput={setChatInput}
                            askAssistant={askAssistant}
                            voiceActive={voiceActive}
                            toggleVoiceInput={toggleVoiceInput}
                            chatError={chatError}
                            visionFiles={visionFiles}
                            setVisionFiles={setVisionFiles}
                            visionPrompt={visionPrompt}
                            setVisionPrompt={setVisionPrompt}
                            analyzeVision={analyzeVision}
                            visionLoading={visionLoading}
                            visionResult={visionResult}
                            uploadFile={uploadFile}
                            uploading={uploading}
                            uploadError={uploadError}
                            uploadStatus={uploadStatus}
                            uploadFiles={uploadFiles}
                        />
                    )}

                    {activeTab === 'discover' && (
                        <DiscoveryTab
                            discovering={discovering}
                            discoverIndia={discoverIndia}
                            destinationRecommendations={destinationRecommendations}
                            setDestination={setDestination}
                            setMapSearch={setMapSearch}
                            setBudget={setBudget}
                            groupMembers={groupMembers}
                            setGroupMembers={setGroupMembers}
                            createGroupPlan={createGroupPlan}
                            grouping={grouping}
                            groupPlan={groupPlan}
                            compareFirst={compareFirst}
                            setCompareFirst={setCompareFirst}
                            compareSecond={compareSecond}
                            setCompareSecond={setCompareSecond}
                            compareBudget={compareBudget}
                            setCompareBudget={setCompareBudget}
                            compareDays={compareDays}
                            setCompareDays={setCompareDays}
                            compareDestinations={compareDestinations}
                            comparing={comparing}
                            comparison={comparison}
                            displayKey={displayKey}
                            travelRecommendations={travelRecommendations}
                        />
                    )}

                    {activeTab === 'journal' && (
                        <JournalTab
                            journalDiary={journalDiary}
                            journalNote={journalNote}
                            setJournalNote={setJournalNote}
                            journalPlace={journalPlace}
                            setJournalPlace={setJournalPlace}
                            journalExpense={journalExpense}
                            setJournalExpense={setJournalExpense}
                            addJournalEntry={addJournalEntry}
                            addCategorizedExpense={addCategorizedExpense}
                            tripId={tripId}
                            journalEntries={journalEntries}
                            budgetBreakdown={budgetBreakdown}
                            displayBudget={displayBudget}
                            displayKey={displayKey}
                            faqResults={faqResults}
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
                            profile={profile}
                            setProfile={setProfile}
                            saveProfile={saveProfile}
                            profileStatus={profileStatus}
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
                                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">Portable Briefing</p>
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
                                <p className="text-xs text-slate-500 mb-2">Save this offline summary to your notes app or forward to travel companions:</p>
                                <textarea
                                    readOnly
                                    value={getShareableText()}
                                    className="h-64 w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-800 outline-none"
                                />
                            </div>
                            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
                                <div className="text-xs text-slate-500">
                                    {copiedShare ? <span className="font-bold text-emerald-600">✓ Copied to clipboard!</span> : 'Includes emergency contacts & full itinerary.'}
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
                                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">Forex Calculator</p>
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
                                            {countryMeta.currency && !['USD', 'EUR', 'GBP', 'AUD'].includes(countryMeta.currency.code) && (
                                                <option value={countryMeta.currency.code}>{countryMeta.currency.code} ({countryMeta.currency.symbol})</option>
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
                                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Estimated Indian Rupees</p>
                                    <p className="mt-1 text-3xl font-black text-emerald-950">₹{convertedInr.toLocaleString('en-IN')}</p>
                                    <p className="mt-1 text-[11px] text-emerald-700">Rate: 1 {fxCurrency} ≈ ₹{FX_RATES[fxCurrency]} INR</p>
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

function roundBudgetPortion(total: number, ratio: number) {
    return Math.round(total * ratio);
}

function delay(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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
                <Link to="/" className="text-sm font-medium text-slate-700">Dashboard</Link>
                <button className="rounded bg-slate-100 px-3 py-1 text-sm" onClick={() => logout()}>Sign out</button>
            </div>
        );
    }
    return (
        <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-medium text-slate-700">Sign in</Link>
            <Link to="/signup" className="rounded bg-ink px-3 py-1 text-sm text-white">Get started</Link>
        </div>
    );
}
