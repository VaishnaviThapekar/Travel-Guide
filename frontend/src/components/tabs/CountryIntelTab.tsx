import React from 'react';
import { Panel } from '../common/UIComponents.tsx';
import type { WeatherApiResponse, RouteStop, ResearchReport } from '../../types/travel.ts';

interface CountryIntelTabProps {
    mapSearch: string;
    setMapSearch: (val: string) => void;
    handleMapSearch: () => void | Promise<void>;
    mapEmbedUrl: string;
    mapStatus: string;
    mapPlaces: Array<{ name: string; category: string; distance_km: number }>;
    routeStops: RouteStop[];
    tripId: string;
    replanForWeather: () => void | Promise<void>;
    forecast: Array<{ day: string; condition: string; high_c: number; low_c: number }>;
    weather: WeatherApiResponse | null;
    poiResults: Array<{ name: string; category: string }>;
    researchReport: ResearchReport | null;
}

export default function CountryIntelTab({
    mapSearch,
    setMapSearch,
    handleMapSearch,
    mapEmbedUrl,
    mapStatus,
    mapPlaces,
    routeStops,
    tripId,
    replanForWeather,
    forecast,
    weather,
    poiResults,
    researchReport,
}: CountryIntelTabProps) {
    return (
        <div className="grid gap-6 lg:grid-cols-2 items-start" data-reveal>
            {/* Left Column: Map + Day 1 Route */}
            <div className="grid gap-6">
                <Panel title="Destination Radar Map" subtitle="Nearby clustering & spatial context" icon="🗺️">
                    <div className="overflow-hidden rounded-[26px] border border-slate-200 bg-slate-50 p-3">
                        <div className="mb-3 flex gap-2">
                            <input
                                aria-label="Search map area"
                                value={mapSearch}
                                onChange={(event) => setMapSearch(event.target.value)}
                                placeholder="Search map area, e.g. Jaipur, Goa, Zurich, Tokyo..."
                                className="flex-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-ink"
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        void handleMapSearch();
                                    }
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => void handleMapSearch()}
                                className="rounded-2xl bg-slate-900 px-4 py-2.5 text-xs font-bold uppercase tracking-[0.18em] text-white transition hover:bg-slate-800 cursor-pointer"
                            >
                                Search
                            </button>
                        </div>
                        <iframe
                            title="Destination map"
                            src={mapEmbedUrl}
                            className="h-64 w-full rounded-[20px] border border-slate-200 shadow-inner"
                            loading="lazy"
                            referrerPolicy="no-referrer-when-downgrade"
                        />
                        {mapStatus ? <p className="mt-2 text-xs text-slate-500 font-medium">{mapStatus}</p> : null}
                        <div className="mt-3 grid gap-2 text-xs text-slate-700 sm:grid-cols-3">
                            {mapPlaces.map((place) => (
                                <div key={place.name} className="rounded-2xl border border-slate-200/60 bg-white/90 p-2.5 shadow-sm">
                                    <p className="font-semibold text-slate-800 truncate">{place.name}</p>
                                    <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-slate-500">{place.category} • {place.distance_km} km</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </Panel>

                <Panel title="Day 1 Interactive Route" subtitle="Approximate local travel between stops" icon="📍">
                    {routeStops.length > 0 ? (
                        <div className="grid gap-2.5">
                            {routeStops.map((stop, index) => (
                                <div key={`${stop.name}-${index}`} className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-3 text-sm text-slate-700">
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-white shadow-sm">{index + 1}</div>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-bold text-ink">{stop.name}</p>
                                        <p className="mt-0.5 text-xs capitalize text-slate-500">{stop.category} · {stop.mode}</p>
                                    </div>
                                    {index > 0 ? (
                                        <span className="whitespace-nowrap rounded-full bg-white border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600">{stop.travel_time_min} min</span>
                                    ) : (
                                        <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-1 text-xs font-bold">Start point</span>
                                    )}
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-slate-600">Generate a plan to calculate approximate stop-to-stop transit times and local route legs.</p>
                    )}
                </Panel>
            </div>

            {/* Right Column: Weather Radar + POI + Realtime Research */}
            <div className="grid gap-6">
                <Panel
                    title="Weather Radar"
                    subtitle="Forecast-aware itinerary pacing"
                    icon="🌤️"
                    action={
                        <button
                            type="button"
                            onClick={() => void replanForWeather()}
                            disabled={!tripId}
                            className="rounded-xl bg-ink px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                        >
                            Replan for weather
                        </button>
                    }
                >
                    <div className="grid gap-3 text-sm text-slate-700">
                        <div className="grid gap-2 sm:grid-cols-2">
                            {forecast.map((day) => (
                                <div key={day.day} className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-slate-50/90 px-3.5 py-3">
                                    <div>
                                        <p className="font-bold text-ink">{day.day}</p>
                                        <p className="text-xs text-slate-500">{day.condition}</p>
                                    </div>
                                    <span className="text-base font-extrabold text-slate-800">{day.high_c}° <span className="text-xs font-normal text-slate-500">/ {day.low_c}°</span></span>
                                </div>
                            ))}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                            {weather?.status === 'live_forecast' ? 'Verified forecast' : 'Fallback estimate'} · Source: {weather?.source ?? 'Open-Meteo'}
                            {weather?.timezone ? ` · ${weather.timezone}` : ''}
                            {weather?.observed_at ? ` · updated ${new Date(weather.observed_at).toLocaleString()}` : ''}
                        </p>
                    </div>
                </Panel>

                <Panel title="POI Highlights" subtitle="Live curated destinations" icon="🏛️">
                    <div className="grid gap-2.5 text-sm text-slate-700 sm:grid-cols-2">
                        {(poiResults.length > 0 ? poiResults : [
                            { name: 'Historic Center & Heritage Walk', category: 'landmark' },
                            { name: 'Panoramic Viewpoint Cafe', category: 'viewpoint' },
                            { name: 'Local Artisan Bazaar', category: 'market' },
                            { name: 'Regional Cuisine Tasting', category: 'food' },
                        ]).map((place) => (
                            <div key={place.name} className="rounded-2xl border border-slate-200/80 bg-slate-50/90 p-3">
                                <p className="font-bold text-ink truncate">{place.name}</p>
                                <p className="mt-1 text-[10px] uppercase tracking-[0.18em] font-semibold text-slate-500">{place.category}</p>
                            </div>
                        ))}
                    </div>
                </Panel>

                <Panel
                    title="Real-Time Research Engine"
                    subtitle={researchReport ? `${researchReport.status === 'complete' ? 'Live connected' : 'Partial sync'} · Updated ${researchReport.updated_at}` : 'Checking live travel sources'}
                    icon="📡"
                >
                    {researchReport ? (
                        <div className="grid gap-4 text-sm text-slate-700">
                            <div className="grid gap-2 sm:grid-cols-2">
                                {Object.entries(researchReport.providers).map(([key, provider]) => (
                                    <div key={key} className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="font-bold text-ink capitalize text-sm">{key}</p>
                                            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] ${provider.available ? 'bg-emerald-100 text-emerald-700 border border-emerald-200' : 'bg-amber-100 text-amber-700 border border-amber-200'}`}>
                                                {provider.available ? '● Live' : '○ Needs key'}
                                            </span>
                                        </div>
                                        <p className="mt-1 text-xs text-slate-600 leading-5">{provider.message}</p>
                                    </div>
                                ))}
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Live places and hours</p>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                    {researchReport.attractions_and_restaurants.slice(0, 6).map((place) => (
                                        <div key={`${place.name}-${place.category}`} className="rounded-2xl bg-white p-3 ring-1 ring-slate-200/80 shadow-sm">
                                            <p className="font-bold text-ink">{place.name}</p>
                                            <p className="mt-1 text-xs capitalize text-slate-500">{place.category} · {place.opening_hours ?? 'Hours not mapped'}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <p className="text-xs text-slate-500">Sources: {researchReport.source_notes.join(', ')}{researchReport.generated_at ? ` · generated ${new Date(researchReport.generated_at).toLocaleString()}` : ''}</p>
                            {researchReport.limitations?.[0] && <p className="text-xs text-slate-500">{researchReport.limitations[0]}</p>}
                        </div>
                    ) : (
                        <p className="text-sm text-slate-600">Live weather, places, opening hours, and provider telemetry are syncing...</p>
                    )}
                </Panel>
            </div>
        </div>
    );
}
