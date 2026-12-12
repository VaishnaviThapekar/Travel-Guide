import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTripJournal } from './useTripJournal.ts';

describe('useTripJournal', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('adds custom checklist items and reverts toggle if PATCH fails', async () => {
        const fetchMock = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce(
                new Response(
                    JSON.stringify([{ id: 'passport', label: 'Passport', category: 'Documents', checked: false }]),
                    { status: 200 },
                ),
            )
            .mockResolvedValueOnce(new Response('Server error', { status: 500 }));

        const { result } = renderHook(() =>
            useTripJournal({
                apiBaseUrl: '/api',
                authH: { Authorization: 'Bearer test-token' },
                token: 'test-token',
                tripId: 'trip_123',
            }),
        );

        await act(async () => {
            await result.current.refreshChecklist('trip_123');
        });
        expect(result.current.checklist).toHaveLength(1);

        await act(async () => {
            result.current.setNewChecklistLabel('Power adapter');
        });
        await act(async () => {
            result.current.addCustomChecklistItem();
        });
        expect(result.current.checklist).toHaveLength(2);

        await act(async () => {
            await result.current.toggleChecklistItem('passport');
        });

        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(result.current.checklist[0].checked).toBe(false);
    });

    it('logs categorized expenses and refreshes the journal', async () => {
        vi.spyOn(globalThis, 'fetch')
            .mockResolvedValueOnce(new Response(JSON.stringify({ category: 'Food' }), { status: 200 }))
            .mockResolvedValueOnce(
                new Response(
                    JSON.stringify({
                        entries: [
                            {
                                id: 'journal_1',
                                kind: 'expense',
                                text: '₹850 dinner',
                                category: 'Food',
                                amount_inr: 850,
                                place: null,
                                file_path: null,
                                created_at: '2026-10-10T18:00:00Z',
                            },
                        ],
                        diary: 'Logged expenses total ₹850.',
                    }),
                    { status: 200 },
                ),
            );

        const { result } = renderHook(() =>
            useTripJournal({
                apiBaseUrl: '/api',
                authH: { Authorization: 'Bearer test-token' },
                token: 'test-token',
                tripId: 'trip_123',
            }),
        );

        await act(async () => {
            result.current.setJournalNote('dinner');
            result.current.setJournalExpense('850');
        });

        await act(async () => {
            await result.current.addCategorizedExpense();
        });

        expect(result.current.journalNote).toBe('');
        expect(result.current.journalExpense).toBe('');
        expect(result.current.journalEntries).toHaveLength(1);
        expect(result.current.journalDiary).toContain('₹850');
    });
});
