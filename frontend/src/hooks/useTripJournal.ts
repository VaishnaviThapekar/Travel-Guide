import { useState } from 'react';
import api, { ApiError } from '../services/api.ts';
import type { ChecklistItem, JournalEntry, TravelProfile } from '../types/travel.ts';

interface UseTripJournalParams {
    apiBaseUrl?: string;
    authH: Record<string, string>;
    token: string | null;
    tripId: string;
}

/**
 * Manages trip journal entries, categorized expenses, pre-trip checklist items, and user travel profile.
 */
export function useTripJournal({ authH, token, tripId }: UseTripJournalParams) {
    const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
    const [newChecklistLabel, setNewChecklistLabel] = useState('');
    const [newChecklistCategory, setNewChecklistCategory] = useState('Packing');
    const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
    const [journalDiary, setJournalDiary] = useState('');
    const [journalNote, setJournalNote] = useState('');
    const [journalPlace, setJournalPlace] = useState('');
    const [journalExpense, setJournalExpense] = useState('');
    const [profile, setProfile] = useState<TravelProfile>({
        budget_range: 'mid-range',
        interests: ['food', 'heritage'],
        food_preferences: ['vegetarian-friendly'],
        travel_style: 'balanced',
        preferred_transport: ['train', 'metro'],
    });
    const [profileStatus, setProfileStatus] = useState('');

    const requestOptions = authH.Authorization ? { headers: authH } : undefined;

    async function refreshProfile() {
        if (!token) {
            return;
        }
        try {
            const data = await api.get<{ profile: TravelProfile }>('/profile', requestOptions);
            setProfile(data.profile);
        } catch {
            // non-blocking
        }
    }

    async function saveProfile() {
        setProfileStatus('Saving profile...');
        try {
            await api.patch('/profile', { profile }, requestOptions);
            setProfileStatus('Profile saved');
        } catch (err) {
            if (err instanceof ApiError && err.status === 401) {
                setProfileStatus('Sign in to save your profile');
            } else {
                setProfileStatus(err instanceof Error ? err.message : 'Sign in to save your profile');
            }
        }
    }

    async function refreshChecklist(activeTripId: string) {
        if (!token) return;
        try {
            const items = await api.get<ChecklistItem[]>(`/trips/${activeTripId}/checklist`, requestOptions);
            setChecklist(items);
        } catch {
            // non-blocking
        }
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

    async function toggleChecklistItem(itemId: string) {
        if (!tripId) {
            return;
        }
        const previousChecklist = checklist;
        const nextItems = checklist.map((item) => (item.id === itemId ? { ...item, checked: !item.checked } : item));
        setChecklist(nextItems);
        try {
            await api.patch(`/trips/${tripId}/checklist`, { items: nextItems }, requestOptions);
        } catch {
            setChecklist(previousChecklist);
        }
    }

    async function refreshJournal(activeTripId: string) {
        if (!token) return;
        try {
            const data = await api.get<{ entries: JournalEntry[]; diary: string }>(
                `/trips/${activeTripId}/journal`,
                requestOptions,
            );
            setJournalEntries(data.entries);
            setJournalDiary(data.diary);
        } catch {
            // non-blocking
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
        try {
            await api.post(`/trips/${tripId}/journal`, { entry }, requestOptions);
            setJournalNote('');
            setJournalPlace('');
            setJournalExpense('');
            await refreshJournal(tripId);
        } catch {
            // non-blocking
        }
    }

    async function addCategorizedExpense() {
        if (!tripId || !journalNote.trim() || !journalExpense) {
            return;
        }
        try {
            await api.post(
                `/trips/${tripId}/expenses`,
                { message: `₹${journalExpense} ${journalNote}` },
                requestOptions,
            );
            setJournalNote('');
            setJournalExpense('');
            await refreshJournal(tripId);
        } catch {
            // non-blocking
        }
    }

    function resetJournalAndChecklist() {
        setChecklist([]);
        setJournalEntries([]);
        setJournalDiary('');
    }

    return {
        checklist,
        newChecklistLabel,
        setNewChecklistLabel,
        newChecklistCategory,
        setNewChecklistCategory,
        journalEntries,
        journalDiary,
        journalNote,
        setJournalNote,
        journalPlace,
        setJournalPlace,
        journalExpense,
        setJournalExpense,
        profile,
        setProfile,
        profileStatus,
        refreshProfile,
        saveProfile,
        refreshChecklist,
        addCustomChecklistItem,
        toggleChecklistItem,
        refreshJournal,
        addJournalEntry,
        addCategorizedExpense,
        resetJournalAndChecklist,
    };
}
