import React from 'react';
import { FormField, InfoCard, PulseStat, TimelineItem, Panel } from '../common/UIComponents.tsx';
import { getScenicImageForDay } from '../../utils/globalTravelAtlas.ts';
import type { ItineraryDay, ChecklistItem } from '../../types/travel.ts';

interface PlannerTabProps {
    loading: boolean;
    generatePlan: () => void | Promise<void>;
    refreshSavedTrips: (tripId?: string) => void | Promise<void>;
    replanTrip: () => void | Promise<void>;
    tripId: string;
    tripPrompt: string;
    setTripPrompt: (val: string) => void;
    buildTripFromPrompt: () => void;
    travelMood: string;
    setTravelMood: (val: string) => void;
    travelMoods: Array<{ label: string; icon: string; color: string }>;
    destination: string;
    setDestination: (val: string) => void;
    style: string;
    setStyle: (val: string) => void;
    startDate: string;
    setStartDate: (val: string) => void;
    endDate: string;
    setEndDate: (val: string) => void;
    budget: number;
    setBudget: (val: number) => void;
    interests: string;
    setInterests: (val: string) => void;
    ecoMode: boolean;
    setEcoMode: (val: boolean) => void;
    ecoTips: { destination: string; priorities: string[]; hotel_preference: string } | null;
    featuredDestinations: string[];
    displayBudget: number;
    displayStyle: string;
    displayDestination: string;
    itinerary: ItineraryDay[];
    submitted: boolean;
    tripSummary: string;
    error: string;
    displayKey: string;
    forecast: Array<{ high_c: number }>;
    dailyCost: number;
    placesToday: number;
    totalCost: number;
    playingDayAudio: number | null;
    speakText: (text: string, dayNum?: number) => void;
    swapDayActivity: (dayNum: number, mode: 'chill' | 'rainy') => void;
    checklist: ChecklistItem[];
    newChecklistLabel: string;
    setNewChecklistLabel: (val: string) => void;
    newChecklistCategory: string;
    setNewChecklistCategory: (val: string) => void;
    addCustomChecklistItem: () => void;
    toggleChecklistItem: (id: string) => void | Promise<void>;
}

export default function PlannerTab({
    loading,
    generatePlan,
    refreshSavedTrips,
    replanTrip,
    tripId,
    tripPrompt,
    setTripPrompt,
    buildTripFromPrompt,
    travelMood,
    setTravelMood,
    travelMoods,
    destination,
    setDestination,
    style,
    setStyle,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    budget,
    setBudget,
    interests,
    setInterests,
    ecoMode,
    setEcoMode,
    ecoTips,
    featuredDestinations,
    displayBudget,
    displayStyle,
    displayDestination,
    itinerary,
    submitted,
    tripSummary,
    error,
    displayKey,
    forecast,
    dailyCost,
    placesToday,
    totalCost,
    playingDayAudio,
    speakText,
    swapDayActivity,
    checklist,
    newChecklistLabel,
    setNewChecklistLabel,
    newChecklistCategory,
    setNewChecklistCategory,
    addCustomChecklistItem,
    toggleChecklistItem,
}: PlannerTabProps) {
    return (
        <div className="grid gap-6 lg:grid-cols-2 items-start" data-reveal>
            {/* Left Column: Planner Form + Agent Intelligence */}
            <div className="grid gap-6">
                <section className="rounded-[32px] border border-slate-200/70 bg-white/85 p-6 shadow-glow backdrop-blur">
                    <div className="flex items-center justify-between gap-4">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">Agent Itinerary Engine</p>
                            <h2 className="mt-1 text-2xl font-bold text-ink">Trip Planner Studio</h2>
                            <p className="mt-1 text-sm text-slate-600">Collect the essentials and let the agent assemble the first draft.</p>
                        </div>
                        <button
                            className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-slate-800 shadow-sm cursor-pointer"
                            onClick={() => void generatePlan()}
                            type="button"
                            aria-label="Generate trip plan"
                            disabled={loading}
                        >
                            {loading ? 'Generating...' : '✨ Generate plan'}
                        </button>
                    </div>

                    <div className="action-row mt-4 flex flex-wrap gap-2.5">
                        <button
                            className="rounded-full border border-slate-300 bg-white/80 px-4 py-2 text-xs font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-slate-400 hover:bg-slate-50 cursor-pointer"
                            onClick={() => void refreshSavedTrips(tripId || undefined)}
                            type="button"
                            aria-label="Refresh saved trips"
                        >
                            🔄 Refresh saved trips
                        </button>
                        <button
                            className="rounded-full border border-slate-300 bg-white/80 px-4 py-2 text-xs font-semibold text-slate-800 transition hover:-translate-y-0.5 hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                            onClick={() => void replanTrip()}
                            type="button"
                            aria-label="Replan current trip"
                            disabled={!tripId || loading}
                        >
                            ⚡ Replan current trip
                        </button>
                    </div>

                    <div className="mt-5 rounded-[24px] bg-[#fff4e9] border border-[#f3d4c3]/70 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="text-xs font-black uppercase tracking-[0.2em] text-[#ef775b]">AI Prompt Builder</p>
                                <p className="mt-1 text-sm font-semibold text-ink">Describe the trip in your own words.</p>
                            </div>
                            <button
                                type="button"
                                onClick={buildTripFromPrompt}
                                className="rounded-full bg-[#ef775b] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-95 cursor-pointer"
                            >
                                ✨ Build My Trip
                            </button>
                        </div>
                        <textarea
                            value={tripPrompt}
                            onChange={(event) => setTripPrompt(event.target.value)}
                            className="mt-3 min-h-20 w-full rounded-2xl border border-[#f3d4c3] bg-white px-3.5 py-3 text-sm text-slate-800 outline-none focus:ring-2 focus:ring-[#ef775b]/30"
                            placeholder="I have ₹50,000, 5 days, traveling with family to Switzerland or Japan..."
                        />
                    </div>

                    <div className="mt-5">
                        <div className="mb-3 flex items-center justify-between">
                            <div>
                                <p className="text-xs font-black uppercase tracking-[0.2em] text-[#ef775b]">Travel vibe</p>
                                <p className="mt-1 text-sm text-slate-600">Choose a feeling and let the itinerary follow it.</p>
                            </div>
                            <span className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600">{travelMood}</span>
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
                            {travelMoods.map((mood) => (
                                <button
                                    type="button"
                                    key={mood.label}
                                    onClick={() => { setTravelMood(mood.label); setStyle(mood.label); }}
                                    className={`mood-chip ${mood.label === travelMood ? 'mood-chip-active' : ''}`}
                                >
                                    <span>{mood.icon}</span>{mood.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="mt-6 grid gap-4 sm:grid-cols-2">
                        <FormField label="Destination / Country" value={destination} onChange={setDestination} placeholder="e.g. Switzerland, Japan, Paris, Goa" list="destinations" />
                        <FormField label="Travel style" value={style} onChange={setStyle} placeholder="Balanced" />
                        <FormField label="Start date" type="date" value={startDate} onChange={setStartDate} />
                        <FormField label="End date" type="date" value={endDate} onChange={setEndDate} />
                        <FormField label="Budget (INR)" type="number" value={String(budget)} onChange={(value) => setBudget(Number(value || 0))} />
                        <FormField label="Interests" value={interests} onChange={setInterests} placeholder="Food, museums, beaches" />
                    </div>

                    <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900 transition hover:bg-emerald-50">
                        <input type="checkbox" checked={ecoMode} onChange={(event) => setEcoMode(event.target.checked)} className="h-4 w-4 accent-emerald-600 rounded" />
                        <span><strong>Eco-friendly trip</strong><br /><span className="text-xs">Prioritize electric trains, public transit, walking, and lower-carbon stays.</span></span>
                    </label>
                    {ecoMode && ecoTips && (
                        <div className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950">
                            <p className="font-bold uppercase tracking-wider text-emerald-800">Eco Priorities for {ecoTips.destination}</p>
                            <ul className="mt-2 list-disc pl-4 space-y-1">
                                {ecoTips.priorities.map((item, idx) => (
                                    <li key={idx}>{item}</li>
                                ))}
                            </ul>
                            <p className="mt-2 font-medium text-emerald-800">🌿 Stays: {ecoTips.hotel_preference}</p>
                        </div>
                    )}

                    <datalist id="destinations">
                        {featuredDestinations.map((item) => (
                            <option key={item} value={item} />
                        ))}
                    </datalist>

                    <div className="mt-6 grid gap-4 sm:grid-cols-3">
                        <InfoCard title="Budget snapshot" value={`₹${displayBudget.toLocaleString('en-IN')}`} description="Suggested total budget" accent="bg-sand" />
                        <InfoCard title="Trip length" value={`${itinerary.length} days`} description="AI adjusts plan around dates" accent="bg-skywash" />
                        <InfoCard title="Style" value={displayStyle} description="Balances pace & activities" accent="bg-rose-100" />
                    </div>

                    <div className="mt-6 rounded-[28px] bg-slate-950 p-5 text-white shadow-xl">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <p className="text-xs uppercase tracking-[0.3em] text-slate-400 font-semibold">Agent response</p>
                                <h3 className="mt-1 text-lg font-bold">Your assistant suggests a smart, paced itinerary</h3>
                            </div>
                            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-200 w-fit">
                                {tripId ? '● API-backed draft' : '○ Mock AI draft'}
                            </span>
                        </div>
                        <p className="mt-4 max-w-3xl text-sm leading-6 text-slate-300">
                            {submitted ? tripSummary : 'Press Generate plan to create the first itinerary draft. The assistant will explain why each stop was selected and how the budget is distributed.'}
                        </p>
                        {error ? <p className="mt-3 rounded-2xl bg-rose-500/20 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">{error}</p> : null}
                    </div>
                </section>
            </div>

            {/* Right Column: AI Trip Pulse + Day-by-Day Itinerary + Checklist */}
            <div className="grid gap-6">
                <div className="trip-pulse rounded-[28px] p-5 text-white">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-xs font-black uppercase tracking-[0.25em] text-white/65">AI Trip Pulse</p>
                            <h2 className="mt-1 text-xl font-black">{displayKey} today</h2>
                        </div>
                        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">{travelMood}</span>
                    </div>
                    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <PulseStat icon="☀️" value={`${forecast[0]?.high_c ?? 24}°C`} label="Weather" />
                        <PulseStat icon="🚶" value="Moderate" label="Walking" />
                        <PulseStat icon="💰" value={`₹${dailyCost.toLocaleString('en-IN')}`} label="Per day" />
                        <PulseStat icon="📍" value={`${placesToday} places`} label="Today" />
                    </div>
                    <p className="mt-4 rounded-2xl bg-white/10 px-3.5 py-2.5 text-xs text-white/85">
                        ⏱️ 2.5 hrs free · Keep one flexible window for a cafe, shopping, or a spontaneous local stop.
                    </p>
                </div>

                <div className="rounded-[32px] border border-slate-200/70 bg-white/85 p-6 shadow-glow backdrop-blur">
                    <div className="flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">Curated Flow</p>
                            <h2 className="mt-1 text-2xl font-bold text-ink">Day-by-day itinerary</h2>
                            <p className="mt-1 text-xs text-slate-600">Each day stays within the budget envelope and keeps activities nearby.</p>
                        </div>
                        <span className="rounded-full bg-emerald-100 border border-emerald-200 px-3.5 py-1.5 text-xs font-bold text-emerald-800 whitespace-nowrap">
                            ₹{totalCost.toLocaleString('en-IN')} total
                        </span>
                    </div>
                    <div className="mt-5 grid gap-4" role="list" aria-label="Day-by-day itinerary">
                        {itinerary.map((day, idx) => (
                            <article
                                key={day.day}
                                role="listitem"
                                className="itinerary-card rounded-[24px] border border-slate-200/80 bg-white/95 p-5 shadow-sm transition hover:shadow-md"
                                style={{ ['--i' as any]: idx }}
                            >
                                <div className="flex items-start gap-3.5">
                                    <img
                                        src={getScenicImageForDay(destination || displayDestination, idx)}
                                        alt={`${displayKey} scenic view for day ${day.day}`}
                                        className="h-20 w-24 rounded-2xl object-cover flex-shrink-0 shadow-sm"
                                        onError={(event) => {
                                            event.currentTarget.onerror = null;
                                            event.currentTarget.src = getScenicImageForDay(destination || displayDestination, idx + 1);
                                        }}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">Day {day.day}</p>
                                            <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-bold text-slate-700">₹{day.cost.toLocaleString('en-IN')}</span>
                                        </div>
                                        <h3 className="mt-1 text-base font-bold text-ink truncate">{day.title}</h3>
                                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                            <button
                                                type="button"
                                                onClick={() => speakText(`Day ${day.day}. Morning: ${day.morning}. Afternoon: ${day.afternoon}. Evening: ${day.evening}.`, day.day)}
                                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-bold transition cursor-pointer ${
                                                    playingDayAudio === day.day
                                                        ? 'bg-rose-100 text-rose-700 animate-pulse'
                                                        : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                                }`}
                                            >
                                                <span>{playingDayAudio === day.day ? '⏹️ Stop Audio' : '🎧 Audio Guide'}</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => swapDayActivity(day.day, 'chill')}
                                                className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600 transition hover:bg-slate-200 cursor-pointer"
                                                title="Switch to a relaxed garden/cafe pace"
                                            >
                                                🌿 Relaxed Pace
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => swapDayActivity(day.day, 'rainy')}
                                                className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-600 transition hover:bg-slate-200 cursor-pointer"
                                                title="Switch to indoor museums and covered bazaars"
                                            >
                                                🌧️ Rainy Backup
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div className="mt-3 rounded-xl bg-slate-50/80 border border-slate-200/60 px-3 py-1.5 text-[11px] text-slate-600 flex items-center gap-1.5">
                                    <span className="text-amber-500 font-bold">💡 Agent Tip:</span>
                                    <span>Optimal start time 09:00 AM avoids midday transit peaks · Budget allocation: ₹{day.cost.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="mt-3 pt-3 border-t border-slate-100 timeline-list text-sm text-slate-700">
                                    <TimelineItem time="09:00" icon="✈️" label="Morning Discovery" text={day.morning} />
                                    <TimelineItem time="13:00" icon="🍜" label="Afternoon Exploration" text={day.afternoon} />
                                    <TimelineItem time="18:30" icon="🌅" label="Evening & Dinner" text={day.evening} last />
                                </div>
                            </article>
                        ))}
                    </div>
                </div>

                <Panel title="Pre-trip checklist" subtitle={`${checklist.filter((item) => item.checked).length} of ${checklist.length} ready`} icon="📋">
                    {/* Add custom checklist item */}
                    <div className="mb-3 flex flex-wrap gap-2">
                        <input
                            value={newChecklistLabel}
                            onChange={(e) => setNewChecklistLabel(e.target.value)}
                            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomChecklistItem(); } }}
                            placeholder="Add custom item, e.g. Camera battery, Sunscreen..."
                            className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-slate-400"
                        />
                        <select
                            value={newChecklistCategory}
                            onChange={(e) => setNewChecklistCategory(e.target.value)}
                            className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 outline-none"
                        >
                            <option value="Packing">Packing</option>
                            <option value="Documents">Documents</option>
                            <option value="Safety">Safety</option>
                            <option value="Electronics">Electronics</option>
                        </select>
                        <button
                            type="button"
                            onClick={addCustomChecklistItem}
                            disabled={!newChecklistLabel.trim()}
                            className="rounded-xl bg-ink px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                            + Add
                        </button>
                    </div>
                    {checklist.length > 0 ? (
                        <div className="grid gap-2">
                            {checklist.map((item) => (
                                <label key={item.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-3 text-sm transition ${item.checked ? 'border-emerald-200 bg-emerald-50/80 text-emerald-800' : 'border-slate-200/80 bg-slate-50/80 text-slate-700 hover:bg-slate-100'}`}>
                                    <input type="checkbox" checked={item.checked} onChange={() => void toggleChecklistItem(item.id)} className="h-4 w-4 accent-emerald-600 rounded" />
                                    <span className={item.checked ? 'line-through opacity-70 flex-1' : 'flex-1'}>{item.label}</span>
                                    <span className="text-[10px] uppercase tracking-[0.15em] font-semibold text-slate-400 bg-white border border-slate-200 px-2 py-0.5 rounded-full">{item.category}</span>
                                </label>
                            ))}
                        </div>
                    ) : (
                        <p className="text-sm text-slate-600">Generate or load a trip to prepare your personalized packing & travel checklist.</p>
                    )}
                </Panel>
            </div>
        </div>
    );
}
