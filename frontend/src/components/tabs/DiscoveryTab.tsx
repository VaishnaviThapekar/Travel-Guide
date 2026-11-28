import React from 'react';
import { Panel, FormField } from '../common/UIComponents.tsx';
import type { DestinationRecommendation, GroupPlan, ComparisonOption, TravelRecommendations } from '../../types/travel.ts';

interface DiscoveryTabProps {
    discovering: boolean;
    discoverIndia: () => void | Promise<void>;
    destinationRecommendations: DestinationRecommendation[];
    setDestination: (dest: string) => void;
    setMapSearch: (dest: string) => void;
    setBudget: (budget: number) => void;
    groupMembers: string;
    setGroupMembers: (val: string) => void;
    createGroupPlan: () => void | Promise<void>;
    grouping: boolean;
    groupPlan: GroupPlan | null;
    compareFirst: string;
    setCompareFirst: (val: string) => void;
    compareSecond: string;
    setCompareSecond: (val: string) => void;
    compareBudget: number;
    setCompareBudget: (val: number) => void;
    compareDays: number;
    setCompareDays: (val: number) => void;
    compareDestinations: () => void | Promise<void>;
    comparing: boolean;
    comparison: ComparisonOption[];
    displayKey: string;
    travelRecommendations: TravelRecommendations | null;
}

export default function DiscoveryTab({
    discovering,
    discoverIndia,
    destinationRecommendations,
    setDestination,
    setMapSearch,
    setBudget,
    groupMembers,
    setGroupMembers,
    createGroupPlan,
    grouping,
    groupPlan,
    compareFirst,
    setCompareFirst,
    compareSecond,
    setCompareSecond,
    compareBudget,
    setCompareBudget,
    compareDays,
    setCompareDays,
    compareDestinations,
    comparing,
    comparison,
    displayKey,
    travelRecommendations,
}: DiscoveryTabProps) {
    return (
        <div className="grid gap-6 lg:grid-cols-2 items-start" data-reveal>
            {/* Left Column: Discover India + Group Planner */}
            <div className="grid gap-6">
                <Panel title="Discover Worldwide" subtitle="Match a destination to your trip profile" icon="🧭">
                    <div className="space-y-3">
                        <button
                            type="button"
                            onClick={() => void discoverIndia()}
                            disabled={discovering}
                            className="rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                        >
                            {discovering ? 'Finding matches...' : '🔍 Find my next trip'}
                        </button>
                        {destinationRecommendations.length > 0 ? (
                            <div className="grid gap-2.5 sm:grid-cols-2">
                                {destinationRecommendations.map((item) => (
                                    <button
                                        key={item.name}
                                        type="button"
                                        onClick={() => { setDestination(item.name); setMapSearch(item.name); }}
                                        className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5 text-left transition hover:border-slate-300 hover:bg-white cursor-pointer"
                                    >
                                        <p className="font-bold text-ink">{item.name}</p>
                                        <p className="mt-1 text-xs text-slate-500">{item.region} · {item.best_for.join(' · ')}</p>
                                        <p className="mt-1 text-xs font-medium text-coral">Best season: {item.season}</p>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-slate-600">Click to discover curated destinations matching your profile interests and season.</p>
                        )}
                    </div>
                </Panel>

                <Panel title="Group Travel Planner" subtitle="Balance everyone's budget and preferences" icon="👥">
                    <div className="grid gap-3">
                        <textarea
                            value={groupMembers}
                            onChange={(event) => setGroupMembers(event.target.value)}
                            className="min-h-24 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-ink"
                            placeholder="Traveler 1: vegetarian&#10;Traveler 2: adventure&#10;Traveler 3: museums"
                        />
                        <button
                            type="button"
                            onClick={() => void createGroupPlan()}
                            disabled={grouping}
                            className="w-fit rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                        >
                            {grouping ? 'Balancing preferences...' : 'Build group plan'}
                        </button>
                        {groupPlan ? (
                            <div className="grid gap-2.5 text-sm text-slate-700">
                                <p className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 font-bold text-ink">{groupPlan.consensus}</p>
                                <ul className="grid gap-2">
                                    {groupPlan.plan.map((step) => (
                                        <li key={step} className="rounded-2xl bg-slate-50 px-3 py-2 text-xs">{step}</li>
                                    ))}
                                </ul>
                                <p className="text-xs text-slate-500 font-medium">Strategy: {groupPlan.budget_strategy}</p>
                            </div>
                        ) : (
                            <p className="text-sm text-slate-600">Format: One traveler per line: "Name: preference".</p>
                        )}
                    </div>
                </Panel>
            </div>

            {/* Right Column: Compare Trips + Toolkit */}
            <div className="grid gap-6">
                <Panel title="Compare Trips" subtitle="Side-by-side evaluation for same budget and days" icon="⚖️">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <FormField label="First destination" value={compareFirst} onChange={setCompareFirst} placeholder="Goa or Switzerland" />
                        <FormField label="Second destination" value={compareSecond} onChange={setCompareSecond} placeholder="Kerala or Tokyo" />
                        <FormField label="Budget (INR)" type="number" value={String(compareBudget)} onChange={(value) => setCompareBudget(Number(value || 0))} />
                        <FormField label="Days" type="number" value={String(compareDays)} onChange={(value) => setCompareDays(Number(value || 1))} />
                    </div>
                    <button
                        type="button"
                        onClick={() => void compareDestinations()}
                        disabled={comparing}
                        className="mt-3 rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                    >
                        {comparing ? 'Comparing...' : 'Compare plans'}
                    </button>
                    {comparison.length > 0 ? (
                        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
                            <table className="w-full text-left text-sm text-slate-700">
                                <thead className="bg-slate-950 text-white">
                                    <tr>
                                        <th className="px-3 py-3 font-semibold text-xs">Metric</th>
                                        {comparison.map((option) => <th key={option.destination} className="px-3 py-3 font-semibold text-xs">{option.destination}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {[
                                        ['Cost', (option: ComparisonOption) => `₹${option.estimated_cost.toLocaleString('en-IN')}`],
                                        ['Travel time', (option: ComparisonOption) => option.travel_time],
                                        ['Activities', (option: ComparisonOption) => option.activities],
                                        ['Weather', (option: ComparisonOption) => option.weather],
                                        ['Food', (option: ComparisonOption) => option.food],
                                        ['Relaxation', (option: ComparisonOption) => option.relaxation],
                                    ].map(([label, getValue]) => (
                                        <tr key={String(label)} className="border-t border-slate-200">
                                            <th className="bg-slate-50 px-3 py-2.5 text-xs font-bold text-ink">{String(label)}</th>
                                            {comparison.map((option) => (
                                                <td key={option.destination} className="px-3 py-2.5 text-xs align-top">
                                                    {(getValue as (item: ComparisonOption) => string)(option)}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                    <tr className="border-t border-slate-200">
                                        <th className="bg-slate-50 px-3 py-2.5 text-xs font-bold text-ink">Choose</th>
                                        {comparison.map((option) => (
                                            <td key={option.destination} className="px-3 py-2.5 align-top">
                                                <button
                                                    type="button"
                                                    onClick={() => { setDestination(option.destination); setBudget(compareBudget); setMapSearch(option.destination); }}
                                                    className="rounded-xl bg-ink px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 cursor-pointer"
                                                >
                                                    Select {option.destination}
                                                </button>
                                            </td>
                                        ))}
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="mt-3 text-sm text-slate-600">Compare any two worldwide destinations side by side.</p>
                    )}
                </Panel>

                <Panel title="Travel Toolkit & Etiquette" subtitle="Curated hotels, transport, restaurants & route advice" icon="🧰">
                    {/* Practical Travel Protocol & Etiquette */}
                    <div className="mb-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs text-slate-700">
                        <p className="font-bold text-ink uppercase tracking-wider text-[11px] mb-2">✦ Travel Essentials for {displayKey}</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                            <div className="rounded-xl bg-white p-2.5 border border-slate-200/60">
                                <p className="font-bold text-slate-800">👗 Heritage & Dress</p>
                                <p className="mt-0.5 text-slate-600">Dress respectfully for sacred and heritage places. Modest attire is appreciated.</p>
                            </div>
                            <div className="rounded-xl bg-white p-2.5 border border-slate-200/60">
                                <p className="font-bold text-slate-800">🚕 Local Commute Tip</p>
                                <p className="mt-0.5 text-slate-600">Use official public transit passes, high-speed rail, or metered ride apps for transparent fares.</p>
                            </div>
                            <div className="rounded-xl bg-white p-2.5 border border-slate-200/60">
                                <p className="font-bold text-slate-800">💧 Water & Dining</p>
                                <p className="mt-0.5 text-slate-600">Verify local tap water safety. Savor authentic culinary specialties at well-reviewed local spots.</p>
                            </div>
                            <div className="rounded-xl bg-white p-2.5 border border-slate-200/60">
                                <p className="font-bold text-slate-800">🔌 Connectivity & Power</p>
                                <p className="mt-0.5 text-slate-600">Keep a universal plug adapter handy and activate an international eSIM prior to landing.</p>
                            </div>
                        </div>
                    </div>
                    {travelRecommendations ? (
                        <div className="grid gap-4 text-sm text-slate-700">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Hotels</p>
                                    <div className="mt-2 grid gap-2">
                                        {travelRecommendations.hotels.map((hotel) => (
                                            <div key={hotel.name} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-2.5">
                                                <p className="font-bold text-ink">{hotel.name}</p>
                                                <p className="mt-0.5 text-xs text-slate-500">{hotel.area} · {hotel.rating}★ · ₹{hotel.nightly_inr.toLocaleString('en-IN')}/night</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Transport</p>
                                    <div className="mt-2 grid gap-2">
                                        {travelRecommendations.transport.map((option) => (
                                            <div key={option.mode} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-2.5">
                                                <p className="font-bold text-ink">{option.mode}</p>
                                                <p className="mt-0.5 text-xs text-slate-500">{option.note} · ₹{option.estimated_inr.toLocaleString('en-IN')} est.</p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Restaurants</p>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                                    {travelRecommendations.restaurants.map((restaurant) => (
                                        <div key={restaurant.name} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-2.5">
                                            <p className="font-bold text-ink">{restaurant.name}</p>
                                            <p className="mt-0.5 text-xs text-slate-500">{restaurant.cuisine} · {restaurant.price_band} · {restaurant.area}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <p className="rounded-2xl bg-amber-50 border border-amber-200/70 p-3 text-xs text-amber-900 font-medium">Route tip: {travelRecommendations.route_tip}</p>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Smart notifications</p>
                                <div className="mt-2 grid gap-2">
                                    {travelRecommendations.notifications.map((notification) => (
                                        <p key={notification.type} className="rounded-2xl bg-slate-50 border border-slate-200/60 p-2.5 text-xs">{notification.message}</p>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <p className="text-sm text-slate-600">Travel toolkit data will appear once recommendations are loaded.</p>
                    )}
                </Panel>
            </div>
        </div>
    );
}
