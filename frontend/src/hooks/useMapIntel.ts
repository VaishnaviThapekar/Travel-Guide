import { useState } from 'react';
import api from '../services/api.ts';
import type {
    ComparisonOption,
    DestinationRecommendation,
    FaqApiResponse,
    GroupPlan,
    PlaceApiResponse,
    ResearchReport,
    RouteStop,
    TravelRecommendations,
    WeatherApiResponse,
} from '../types/travel.ts';

interface UseMapIntelParams {
    apiBaseUrl?: string;
    initialDestination: string;
    onDestinationSelect: (dest: string) => void;
    onError: (message: string) => void;
}

/**
 * Manages live maps, routes, weather forecasts, POIs, research reports, destination discovery, and comparisons.
 */
export function useMapIntel({
    initialDestination,
    onDestinationSelect,
    onError,
}: UseMapIntelParams) {
    const [weather, setWeather] = useState<WeatherApiResponse | null>(null);
    const [poiResults, setPoiResults] = useState<Array<{ name: string; category: string }>>([]);
    const [mapPlaces, setMapPlaces] = useState<Array<{ name: string; category: string; distance_km: number }>>([]);
    const [mapStatus, setMapStatus] = useState('');
    const [routeStops, setRouteStops] = useState<RouteStop[]>([]);
    const [travelRecommendations, setTravelRecommendations] = useState<TravelRecommendations | null>(null);
    const [destinationRecommendations, setDestinationRecommendations] = useState<DestinationRecommendation[]>([]);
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
    const [ecoTips, setEcoTips] = useState<{ destination: string; mode: string; priorities: string[]; hotel_preference: string } | null>(null);

    const forecast = weather?.forecast ?? [
        { day: 'Today', condition: 'Partly cloudy', high_c: 24, low_c: 17 },
        { day: 'Tomorrow', condition: 'Light rain', high_c: 22, low_c: 16 },
    ];

    async function refreshMapForDestination(dest: string) {
        setMapSearch(dest);
        setMapPlaces([]);
        setMapStatus('Searching map data...');
        try {
            const data = await api.get<PlaceApiResponse>(`/places/search?q=${encodeURIComponent(dest)}`);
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
            setMapStatus(
                data.status === 'estimated_without_coordinates'
                    ? 'Showing estimated place names without map pins.'
                    : 'Map centered on the selected result.',
            );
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
        try {
            const data = await api.get<{ stops: RouteStop[] }>(`/maps/route?stops=${encodeURIComponent(stops)}`);
            setRouteStops(data.stops);
        } catch {
            // non-blocking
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
        onDestinationSelect(trimmed);
    }

    async function refreshEcoRecommendations(dest: string) {
        try {
            const data = await api.get<{
                destination: string;
                mode: string;
                priorities: string[];
                hotel_preference: string;
            }>(`/travel/eco?destination=${encodeURIComponent(dest)}`);
            setEcoTips(data);
        } catch {
            // non-blocking
        }
    }

    async function refreshTravelRecommendations(dest: string, budgetAmount: number) {
        try {
            const data = await api.get<TravelRecommendations>(
                `/travel/recommendations?destination=${encodeURIComponent(dest)}&budget=${budgetAmount}`,
            );
            setTravelRecommendations(data);
        } catch {
            // non-blocking
        }
    }

    async function refreshResearch(dest: string, start: string, end: string) {
        try {
            const data = await api.get<ResearchReport>(
                `/research?destination=${encodeURIComponent(dest)}&start_date=${start}&end_date=${end}`,
            );
            setResearchReport(data);
        } catch {
            // non-blocking
        }
    }

    async function refreshWeatherAndFaq(dest: string) {
        const [weatherRes, faqRes, placesRes] = await Promise.allSettled([
            api.get<WeatherApiResponse>(`/weather?city=${encodeURIComponent(dest)}`),
            api.get<FaqApiResponse>(`/faq/search?q=${encodeURIComponent(dest)}`),
            api.get<PlaceApiResponse>(`/places/search?q=${encodeURIComponent(dest)}`),
        ]);
        if (weatherRes.status === 'fulfilled') setWeather(weatherRes.value);
        if (faqRes.status === 'fulfilled') setFaqResults(faqRes.value.results);
        if (placesRes.status === 'fulfilled') {
            setPoiResults(
                (placesRes.value.results ?? [])
                    .slice(0, 6)
                    .map((place) => ({ name: place.name, category: place.category })),
            );
        }
    }

    async function discoverIndia(budget: number, durationDays: number, interests: string[], startDate: string) {
        setDiscovering(true);
        try {
            const data = await api.post<{ results: DestinationRecommendation[] }>('/destinations/recommend', {
                budget,
                duration_days: Math.max(durationDays, 1),
                interests,
                month: Number(startDate.slice(5, 7)),
            });
            setDestinationRecommendations(data.results);
        } catch {
            // non-blocking
        } finally {
            setDiscovering(false);
        }
    }

    async function compareDestinations() {
        setComparing(true);
        try {
            const data = await api.post<{ options: ComparisonOption[] }>('/destinations/compare', {
                first_destination: compareFirst,
                second_destination: compareSecond,
                budget: compareBudget,
                duration_days: compareDays,
            });
            setComparison(data.options || []);
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Comparison failed. Check destinations and budget.');
        } finally {
            setComparing(false);
        }
    }

    async function createGroupPlan(destination: string, budget: number, durationDays: number) {
        setGrouping(true);
        try {
            const travelers = groupMembers
                .split('\n')
                .map((line) => {
                    const [name, preference] = line.split(':');
                    return { name: name.trim(), preference: (preference || 'flexible').trim() };
                })
                .filter((traveler) => traveler.name);
            if (travelers.length === 0) {
                onError('Add at least one traveler with name and preference (e.g. Rahul: culture).');
                return;
            }
            const data = await api.post<GroupPlan>('/destinations/group-plan', {
                destination,
                budget,
                duration_days: durationDays,
                travelers,
            });
            setGroupPlan(data);
        } catch (err) {
            onError(err instanceof Error ? err.message : 'Unable to create group plan.');
        } finally {
            setGrouping(false);
        }
    }

    function resetIntelState() {
        setResearchReport(null);
        setWeather(null);
        setFaqResults([]);
        setTravelRecommendations(null);
        setPoiResults([]);
        setMapPlaces([]);
        setRouteStops([]);
        setMapStatus('Loading selected trip location...');
    }

    return {
        weather,
        setWeather,
        forecast,
        poiResults,
        setPoiResults,
        mapPlaces,
        setMapPlaces,
        mapStatus,
        setMapStatus,
        routeStops,
        travelRecommendations,
        destinationRecommendations,
        discovering,
        compareFirst,
        setCompareFirst,
        compareSecond,
        setCompareSecond,
        compareBudget,
        setCompareBudget,
        compareDays,
        setCompareDays,
        comparison,
        comparing,
        groupMembers,
        setGroupMembers,
        groupPlan,
        grouping,
        researchReport,
        mapSearch,
        setMapSearch,
        mapEmbedUrl,
        faqResults,
        setFaqResults,
        ecoTips,
        refreshMapForDestination,
        refreshRoute,
        handleMapSearch,
        refreshEcoRecommendations,
        refreshTravelRecommendations,
        refreshResearch,
        refreshWeatherAndFaq,
        discoverIndia,
        compareDestinations,
        createGroupPlan,
        resetIntelState,
    };
}
