/**
 * Core domain types for Journey AI
 */

export type ItineraryDay = {
    day: number;
    title: string;
    morning: string;
    afternoon: string;
    evening: string;
    cost: number;
    notes?: string;
    morning_spot?: string;
    afternoon_spot?: string;
    rest_day?: boolean;
};

export type TripApiResponse = {
    trip_id: string;
    destination: string;
    summary: string;
    budget: number;
    style: string;
    start_date: string;
    end_date: string;
    interests: string[];
    food_preferences: string[];
    budget_breakdown: Record<string, number>;
    itinerary: Array<{
        day: number;
        date: string;
        title: string;
        morning: string;
        afternoon: string;
        evening: string;
        cost: number;
    }>;
    data_source_notes: string[];
    version: number;
    updated_at: string;
};

export type TripListItem = {
    trip_id: string;
    destination: string;
    summary: string;
    budget: number;
    style: string;
    version: number;
    updated_at: string;
};

export type WeatherApiResponse = {
    city: string;
    resolved_location?: { name: string; country?: string; latitude: number; longitude: number } | null;
    timezone?: string | null;
    observed_at?: string;
    status?: string;
    forecast: Array<{
        date?: string | null;
        day: string;
        condition: string;
        high_c: number;
        low_c: number;
    }>;
    source: string;
};

export type FaqApiResponse = {
    results: Array<{
        question: string;
        answer: string;
    }>;
};

export type PlaceApiResponse = {
    query: string;
    results: Array<{
        name: string;
        category: string;
        lat?: number;
        lng?: number;
    }>;
    source: string;
    status?: string;
};

export type MapApiResponse = {
    center: { lat: number; lng: number };
    places: Array<{
        name: string;
        category: string;
        distance_km: number;
        lat?: number;
        lng?: number;
    }>;
    source: string;
    status?: string;
};

export type TravelProfile = {
    budget_range: string;
    interests: string[];
    food_preferences: string[];
    travel_style: string;
    preferred_transport: string[];
};

export type TravelRecommendations = {
    destination: string;
    currency: string;
    hotels: Array<{ name: string; area: string; nightly_inr: number; rating: number }>;
    transport: Array<{ mode: string; note: string; estimated_inr: number }>;
    restaurants: Array<{ name: string; cuisine: string; price_band: string; area: string }>;
    route_tip: string;
    notifications: Array<{ type: string; message: string }>;
};

export type DestinationRecommendation = {
    name: string;
    region: string;
    best_for: string[];
    season: string;
};

export type ChecklistItem = {
    id: string;
    label: string;
    category: string;
    checked: boolean;
};

export type ComparisonOption = {
    destination: string;
    estimated_cost: number;
    budget_fit: boolean;
    travel_time: string;
    activities: string;
    weather: string;
    food: string;
    relaxation: string;
};

export type GroupPlan = {
    consensus: string;
    plan: string[];
    constraints_applied: string;
    budget_strategy: string;
};

export type RouteStop = {
    name: string;
    category: string;
    distance_km: number;
    travel_time_min: number;
    mode: string;
};

export type JournalEntry = {
    id: string;
    kind: string;
    text: string;
    amount_inr: number | null;
    place: string | null;
    file_path: string | null;
    created_at: string;
};

export type ResearchReport = {
    updated_at: string;
    generated_at?: string;
    status?: string;
    weather: WeatherApiResponse;
    attractions_and_restaurants: Array<{ name: string; category: string; opening_hours?: string; website?: string; source: string }>;
    providers: Record<string, { available: boolean; provider: string | null; message: string }>;
    source_notes: string[];
    limitations: string[];
};

export type RevisionApiResponse = {
    version: number;
    note: string;
    created_at: string;
    payload: Record<string, unknown>;
};

export type ChatApiResponse = {
    reply: string;
    sources: string[];
    stream_tokens: string[];
    trip_update?: TripApiResponse;
};

export type UploadMeta = {
    file_name: string;
    file_path: string;
    content_type: string;
    size: number;
};

export type ChatMessage = {
    role: 'user' | 'assistant';
    text: string;
};
