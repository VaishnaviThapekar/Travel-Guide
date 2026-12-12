import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAssistantConcierge } from './useAssistantConcierge.ts';

describe('useAssistantConcierge', () => {
    const onTripUpdate = vi.fn();
    const onRefreshJournal = vi.fn();

    beforeEach(() => {
        vi.restoreAllMocks();
        onTripUpdate.mockReset();
        onRefreshJournal.mockReset();
    });

    it('streams assistant tokens and triggers onTripUpdate when trip_update is returned', async () => {
        const tripUpdatePayload = {
            trip_id: 'trip_1',
            destination: 'Jaipur',
            summary: 'Updated indoor summary',
            budget: 9000,
            style: 'Balanced',
            start_date: '2026-10-10',
            end_date: '2026-10-12',
            interests: ['culture'],
            food_preferences: [],
            budget_breakdown: { lodging: 3600 },
            itinerary: [],
            data_source_notes: ['Assistant update'],
            version: 2,
            updated_at: '2026-10-10T10:00:00Z',
        };

        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    reply: 'Moved outdoor stops indoors.',
                    sources: ['Planner'],
                    stream_tokens: ['Moved', 'indoors.'],
                    trip_update: tripUpdatePayload,
                }),
                { status: 200 },
            ),
        );

        const { result } = renderHook(() =>
            useAssistantConcierge({
                apiBaseUrl: '/api',
                authH: { Authorization: 'Bearer tok' },
                tripId: 'trip_1',
                onTripUpdate,
                onRefreshJournal,
            }),
        );

        await act(async () => {
            await result.current.askAssistant('Switch day 2 for rain');
        });

        expect(onTripUpdate).toHaveBeenCalledWith(tripUpdatePayload);
        const lastMessage = result.current.chatMessages[result.current.chatMessages.length - 1];
        expect(lastMessage).toEqual({ role: 'assistant', text: 'Moved indoors.' });
        expect(result.current.chatStreaming).toBe(false);
    });

    it('records upload metadata and refreshes the trip journal', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    file_name: 'ticket.pdf',
                    file_path: '/uploads/abc123.upload',
                    content_type: 'application/pdf',
                    size: 1024,
                }),
                { status: 200 },
            ),
        );

        const { result } = renderHook(() =>
            useAssistantConcierge({
                apiBaseUrl: '/api',
                authH: { Authorization: 'Bearer tok' },
                tripId: 'trip_1',
                onTripUpdate,
                onRefreshJournal,
            }),
        );

        const mockFile = new File(['%PDF-1.4'], 'ticket.pdf', { type: 'application/pdf' });
        const fakeEvent = {
            target: {
                files: [mockFile],
                value: 'ticket.pdf',
            },
        } as unknown as React.ChangeEvent<HTMLInputElement>;

        await act(async () => {
            await result.current.uploadFile(fakeEvent);
        });

        expect(result.current.uploadFiles).toHaveLength(1);
        expect(result.current.uploadFiles[0].file_path).toBe('/uploads/abc123.upload');
        expect(result.current.uploadStatus).toBe('ticket.pdf uploaded successfully.');
        expect(onRefreshJournal).toHaveBeenCalledWith('trip_1');
    });
});
