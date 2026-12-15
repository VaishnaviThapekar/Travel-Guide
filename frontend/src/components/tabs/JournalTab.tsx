import React from 'react';
import { Panel, FormField } from '../common/UIComponents.tsx';
import { getCountryMetadata, type CountryMetadata } from '../../utils/globalTravelAtlas.ts';
import type { JournalEntry } from '../../types/travel.ts';

interface JournalTabProps {
    journalDiary: string;
    journalNote: string;
    setJournalNote: (val: string) => void;
    journalPlace: string;
    setJournalPlace: (val: string) => void;
    journalExpense: string;
    setJournalExpense: (val: string) => void;
    addJournalEntry: () => void | Promise<void>;
    addCategorizedExpense: () => void | Promise<void>;
    tripId: string;
    journalEntries: JournalEntry[];
    budgetBreakdown: Record<string, number>;
    displayBudget: number;
    displayKey: string;
    faqResults: Array<{ question: string; answer: string }>;
    countryMeta?: CountryMetadata;
}

export default function JournalTab({
    journalDiary,
    journalNote,
    setJournalNote,
    journalPlace,
    setJournalPlace,
    journalExpense,
    setJournalExpense,
    addJournalEntry,
    addCategorizedExpense,
    tripId,
    journalEntries,
    budgetBreakdown,
    displayBudget,
    displayKey,
    faqResults,
    countryMeta,
}: JournalTabProps) {
    const resolvedMeta = countryMeta ?? getCountryMetadata(displayKey);
    const { emergency, etiquette } = resolvedMeta;
    return (
        <div className="grid gap-6 lg:grid-cols-2 items-start" data-reveal>
            {/* Left Column: AI Travel Journal + Expense Logger */}
            <div className="grid gap-6">
                <Panel title="AI Travel Journal" subtitle="Notes, expenses, places, and memories" icon="📓">
                    <div className="grid gap-3">
                        {journalDiary ? (
                            <p className="rounded-2xl bg-amber-50/80 border border-amber-200/80 px-3.5 py-3 text-sm text-amber-950 font-medium">
                                {journalDiary}
                            </p>
                        ) : (
                            <p className="text-sm text-slate-600">Add your first memory and the diary will grow with your trip.</p>
                        )}
                        <textarea
                            value={journalNote}
                            onChange={(event) => setJournalNote(event.target.value)}
                            placeholder="Write a note about today, e.g. 'Dinner at local rooftop cafe'..."
                            className="min-h-20 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-slate-400"
                        />
                        <div className="grid gap-3 sm:grid-cols-2">
                            <FormField label="Place visited" value={journalPlace} onChange={setJournalPlace} placeholder="Historic Landmark" />
                            <FormField label="Expense (INR)" type="number" value={journalExpense} onChange={setJournalExpense} placeholder="450" />
                        </div>
                        <div className="flex flex-wrap gap-2.5 pt-1">
                            <button
                                type="button"
                                onClick={() => void addJournalEntry()}
                                disabled={!tripId || !journalNote.trim()}
                                className="rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                            >
                                📝 Add to journal
                            </button>
                            <button
                                type="button"
                                onClick={() => void addCategorizedExpense()}
                                disabled={!tripId || !journalNote.trim() || !journalExpense}
                                className="rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                            >
                                💳 Categorize expense
                            </button>
                        </div>
                        {journalEntries.length > 0 ? (
                            <div className="mt-2 grid gap-2 text-sm text-slate-700">
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Recent entries</p>
                                {journalEntries.slice(-6).reverse().map((entry) => (
                                    <div key={entry.id} className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-slate-50 px-3.5 py-2.5">
                                        <div>
                                            <span className="font-bold capitalize text-ink">{entry.kind}</span>: {entry.text}
                                            {entry.place ? <span className="text-xs text-slate-500"> · 📍 {entry.place}</span> : null}
                                        </div>
                                        {entry.amount_inr ? <span className="font-bold text-emerald-700 whitespace-nowrap">₹{entry.amount_inr.toLocaleString('en-IN')}</span> : null}
                                    </div>
                                ))}
                            </div>
                        ) : null}
                    </div>
                </Panel>
            </div>

            {/* Right Column: Budget Breakdown + Safety Hub + FAQ */}
            <div className="grid gap-6">
                <Panel title="Budget Agent" subtitle="Estimated categories" icon="💰">
                    <div className="grid gap-3 text-sm text-slate-700">
                        {Object.keys(budgetBreakdown).length > 0 ? (
                            <>
                                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                                    <span className="font-semibold text-ink">Trip budget</span>
                                    <span className="font-bold text-ink">₹{displayBudget.toLocaleString('en-IN')}</span>
                                </div>
                                <div className="grid gap-2">
                                    {Object.entries(budgetBreakdown).filter(([key]) => key !== 'remaining').map(([key, value]) => (
                                        <p key={key} className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2.5 capitalize border border-slate-200/60">
                                            <span>{key.replace('_', ' ')}</span>
                                            <span className="font-semibold">₹{value.toLocaleString('en-IN')}</span>
                                        </p>
                                    ))}
                                </div>
                                <div className="flex items-center justify-between border-t border-slate-200 pt-3 font-semibold text-emerald-700">
                                    <span>Remaining buffer</span>
                                    <span>₹{(budgetBreakdown.remaining ?? 0).toLocaleString('en-IN')}</span>
                                </div>
                            </>
                        ) : (
                            <p>Generate a plan to split your budget across transport, hotels, food, activities, local travel, emergency funds, and remaining cash.</p>
                        )}
                    </div>
                </Panel>

                <Panel title="Emergency & Safety Hub" subtitle={`Official hotlines for ${resolvedMeta.name}`} icon="🛡️">
                    <div className="grid gap-3 text-sm text-slate-700">
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                            <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-3 text-center">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">General Emergency</p>
                                <p className="mt-1 text-xl font-black text-rose-900">{emergency.general}</p>
                                <p className="text-[10px] text-rose-600">Police, Fire, Medical</p>
                            </div>
                            <div className="rounded-2xl border border-sky-200 bg-sky-50/80 p-3 text-center">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-sky-700">Tourist Assistance</p>
                                <p className="mt-1 text-xl font-black text-sky-900">{emergency.tourist || emergency.general}</p>
                                <p className="text-[10px] text-sky-600">24x7 Visitor Support</p>
                            </div>
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3 text-center">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Ambulance</p>
                                <p className="mt-1 text-xl font-black text-emerald-900">{emergency.ambulance}</p>
                                <p className="text-[10px] text-emerald-600">Medical Dispatch</p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                                <p className="text-[10px] font-bold text-slate-500">Police</p>
                                <p className="text-base font-bold text-slate-800">{emergency.police}</p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                                <p className="text-[10px] font-bold text-slate-500">Region</p>
                                <p className="text-sm font-bold text-slate-800">{resolvedMeta.region}</p>
                            </div>
                            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                                <p className="text-[10px] font-bold text-slate-500">Fire</p>
                                <p className="text-base font-bold text-slate-800">{emergency.fire || emergency.general}</p>
                            </div>
                        </div>
                        <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3 text-xs text-slate-700 grid gap-1.5">
                            <p className="font-bold text-ink">Local Etiquette & Practical Tips ({resolvedMeta.name})</p>
                            <p><span className="font-semibold text-slate-900">Transit:</span> {etiquette.commute}</p>
                            <p><span className="font-semibold text-slate-900">Water:</span> {etiquette.water}</p>
                            <p><span className="font-semibold text-slate-900">Plugs:</span> {etiquette.plugs}</p>
                            <p><span className="font-semibold text-slate-900">Tipping & Dress:</span> {etiquette.tipping} {etiquette.dress}</p>
                        </div>
                        <div className="mt-1 rounded-2xl bg-amber-50/90 border border-amber-200/80 p-3 text-xs text-amber-950">
                            <p className="font-bold flex items-center gap-1.5 text-amber-900">
                                <span>📍</span> Traveler Safety Reminder for {displayKey}
                            </p>
                            <p className="mt-1 leading-5 text-amber-900/90">
                                Keep digital copies of photo IDs and hotel vouchers stored in the AI Concierge file vault. Use official metered transit or verified rideshare apps.
                            </p>
                        </div>
                    </div>
                </Panel>

                <Panel title="Travel FAQ" subtitle="RAG-ready knowledge base" icon="💡">
                    <div className="grid gap-2.5 text-sm text-slate-700">
                        {faqResults.length > 0 ? (
                            faqResults.map((item) => (
                                <div key={item.question} className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3">
                                    <p className="font-bold text-ink">{item.question}</p>
                                    <p className="mt-1 text-slate-600 leading-relaxed text-xs">{item.answer}</p>
                                </div>
                            ))
                        ) : (
                            <p className="text-sm text-slate-600">FAQ intelligence will appear here after plan generation.</p>
                        )}
                    </div>
                </Panel>
            </div>
        </div>
    );
}
