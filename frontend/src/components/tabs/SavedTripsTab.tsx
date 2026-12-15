import React from 'react';
import { Panel, FormField } from '../common/UIComponents.tsx';
import type { TripListItem, RevisionApiResponse, TravelProfile } from '../../types/travel.ts';

interface SavedTripsTabProps {
    savedTrips: TripListItem[];
    refreshSavedTrips: () => void | Promise<void>;
    tripId: string;
    loadTrip: (tripId: string) => void | Promise<void>;
    deleteTrip: (tripId: string, event: React.MouseEvent) => void | Promise<void>;
    revisionHistory: RevisionApiResponse[];
    restoreRevision?: (version: number) => void | Promise<void>;
    loading?: boolean;
    profile: TravelProfile;
    setProfile: React.Dispatch<React.SetStateAction<TravelProfile>>;
    saveProfile: () => void | Promise<void>;
    profileStatus: string;
    sourceNotes: string[];
}

export default function SavedTripsTab({
    savedTrips,
    refreshSavedTrips,
    tripId,
    loadTrip,
    deleteTrip,
    revisionHistory,
    restoreRevision,
    loading = false,
    profile,
    setProfile,
    saveProfile,
    profileStatus,
    sourceNotes,
}: SavedTripsTabProps) {
    return (
        <div className="grid gap-6 lg:grid-cols-2 items-start" data-reveal>
            {/* Left Column: Saved Trips + Revision History */}
            <div className="grid gap-6">
                <Panel
                    title="Saved Trips Vault"
                    subtitle="Persistent trip history"
                    icon="🗂️"
                    action={
                        <button
                            type="button"
                            onClick={() => void refreshSavedTrips()}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
                        >
                            Refresh trips
                        </button>
                    }
                >
                    <div className="grid gap-3 text-sm text-slate-700">
                        {savedTrips.length > 0 ? (
                            savedTrips.map((trip) => (
                                <div
                                    key={trip.trip_id}
                                    className={`group rounded-2xl border p-3.5 text-left transition ${trip.trip_id === tripId ? 'border-ink bg-ink/5 shadow-sm' : 'border-slate-200 bg-slate-50/80 hover:bg-slate-100'}`}
                                >
                                    <div className="flex items-center justify-between gap-3">
                                        <button
                                            type="button"
                                            aria-label={`Load trip ${trip.destination}`}
                                            onClick={() => void loadTrip(trip.trip_id)}
                                            className="flex-1 text-left font-bold text-ink hover:underline text-base cursor-pointer"
                                        >
                                            {trip.destination}
                                        </button>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs uppercase tracking-[0.2em] font-semibold text-slate-400">v{trip.version}</span>
                                            <button
                                                type="button"
                                                aria-label={`Delete trip ${trip.destination}`}
                                                onClick={(e) => void deleteTrip(trip.trip_id, e)}
                                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-100 hover:text-rose-600 cursor-pointer"
                                                title="Delete saved trip"
                                            >
                                                ✕
                                            </button>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        aria-label={`Load trip ${trip.destination}`}
                                        onClick={() => void loadTrip(trip.trip_id)}
                                        className="mt-1 w-full text-left cursor-pointer"
                                    >
                                        <p className="text-sm text-slate-700">{trip.summary}</p>
                                        <p className="mt-2 text-xs text-slate-500 font-medium">₹{trip.budget.toLocaleString('en-IN')} • {trip.style} • updated {new Date(trip.updated_at).toLocaleString()}</p>
                                    </button>
                                </div>
                            ))
                        ) : (
                            <p className="text-sm text-slate-600">No saved trips yet. Generate a trip and it will be stored in your cloud vault.</p>
                        )}
                    </div>
                </Panel>

                <Panel title="Revision History" subtitle="Versioned changes & rollbacks" icon="📜">
                    <div className="grid gap-2.5 text-sm text-slate-700">
                        {revisionHistory.length > 0 ? (
                            (() => {
                                const latestVersion = Math.max(...revisionHistory.map((item) => item.version));
                                return revisionHistory.map((revision) => {
                                    const isLatest = revision.version === latestVersion;
                                    return (
                                        <div key={`${revision.version}-${revision.created_at}`} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3">
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-2">
                                                    <p className="font-bold text-ink">Version {revision.version}</p>
                                                    {isLatest && (
                                                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                                                            Current
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs uppercase tracking-[0.2em] font-semibold text-slate-400">{new Date(revision.created_at).toLocaleString()}</p>
                                            </div>
                                            <div className="mt-1.5 flex items-center justify-between gap-3">
                                                <p className="text-xs text-slate-600">{revision.note}</p>
                                                {!isLatest && restoreRevision && (
                                                    <button
                                                        type="button"
                                                        disabled={loading}
                                                        onClick={() => void restoreRevision(revision.version)}
                                                        className="shrink-0 rounded-xl border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                                                    >
                                                        ↩ Restore v{revision.version}
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                });
                            })()
                        ) : (
                            <p className="text-sm text-slate-600">No revisions loaded yet for the active trip.</p>
                        )}
                    </div>
                </Panel>
            </div>

            {/* Right Column: Personal Travel Profile + Data Sources */}
            <div className="grid gap-6">
                <Panel title="Personal Travel Profile" subtitle="Preferences the assistant remembers" icon="👤">
                    <div className="grid gap-3 text-sm text-slate-700">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <FormField label="Budget range" value={profile.budget_range} onChange={(value) => setProfile((current) => ({ ...current, budget_range: value }))} placeholder="mid-range" />
                            <FormField label="Travel style" value={profile.travel_style} onChange={(value) => setProfile((current) => ({ ...current, travel_style: value }))} placeholder="balanced" />
                        </div>
                        <FormField label="Interests" value={profile.interests.join(', ')} onChange={(value) => setProfile((current) => ({ ...current, interests: value.split(',').map((item) => item.trim()).filter(Boolean) }))} placeholder="food, heritage, nature" />
                        <FormField label="Food preferences" value={profile.food_preferences.join(', ')} onChange={(value) => setProfile((current) => ({ ...current, food_preferences: value.split(',').map((item) => item.trim()).filter(Boolean) }))} placeholder="vegetarian-friendly, spicy" />
                        <FormField label="Preferred transport" value={profile.preferred_transport.join(', ')} onChange={(value) => setProfile((current) => ({ ...current, preferred_transport: value.split(',').map((item) => item.trim()).filter(Boolean) }))} placeholder="train, metro, walking" />
                        <div className="flex items-center justify-between gap-3 pt-2">
                            <p className="text-xs text-slate-500">Sign in to sync this profile across sessions.</p>
                            <button type="button" onClick={() => void saveProfile()} className="rounded-2xl bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 cursor-pointer">
                                Save profile
                            </button>
                        </div>
                        {profileStatus ? <p className="text-xs text-emerald-700 font-semibold">{profileStatus}</p> : null}
                    </div>
                </Panel>

                <Panel title="Data Source Notes & Provenance" subtitle="Engine telemetry & connected feeds" icon="⚙️">
                    <ul className="grid gap-2 text-sm text-slate-700">
                        {sourceNotes.map((note) => (
                            <li key={note} className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs">{note}</li>
                        ))}
                    </ul>
                </Panel>
            </div>
        </div>
    );
}
