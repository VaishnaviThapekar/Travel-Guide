import { useState } from 'react';
import type { ChecklistItem, JournalEntry, TravelProfile } from '../types/travel.ts';

interface UseTripJournalParams {
    apiBaseUrl: string;
    authH: Record<string, string>;
    token: string | null;
    tripId: string;
}

/**
 * Manages trip journal entries, categorized expenses, pre-trip checklist items, and user travel profile.
 */
export function useTripJournal({ apiBaseUrl, authH, token, tripId }: UseTripJournalParams) {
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

    async function refreshChecklist(activeTripId: string) {
        if (!token) return;
        const response = await fetch(`${apiBaseUrl}/trips/${activeTripId}/checklist`, { headers: { ...authH } });
        if (response.ok) {
            setChecklist((await response.json()) as ChecklistItem[]);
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
        const nextItems = checklist.map((item) => (item.id === itemId ? { ...item, checked: !item.checked } : item));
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
