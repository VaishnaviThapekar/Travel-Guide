import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMapIntel } from './useMapIntel.ts';

describe('useMapIntel', () => {
    const onDestinationSelect = vi.fn();
    const onError = vi.fn();

    beforeEach(() => {
        vi.restoreAllMocks();
        onDestinationSelect.mockReset();
        onError.mockReset();
    });

    it('centers the map embed URL when places search returns coordinates', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    query: 'Lisbon',
                    results: [{ name: 'Lisbon', category: 'city', lat: 38.72, lng: -9.14 }],
                    source: 'nominatim',
                    status: 'live',
                }),
                { status: 200 },
            ),
        );

        const { result } = renderHook(() =>
            useMapIntel({
                apiBaseUrl: '/api',
                initialDestination: 'Jaipur',
                onDestinationSelect,
                onError,
            }),
        );

        await act(async () => {
            result.current.setMapSearch('Lisbon');
        });

        await act(async () => {
            await result.current.handleMapSearch();
        });

        expect(result.current.mapEmbedUrl).toContain('marker=38.72%2C-9.14');
        expect(result.current.mapStatus).toBe('Map centered on the selected result.');
        expect(onDestinationSelect).toHaveBeenCalledWith('Lisbon');
    });

    it('validates empty map searches without calling fetch', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');

        const { result } = renderHook(() =>
            useMapIntel({
                apiBaseUrl: '/api',
                initialDestination: '',
                onDestinationSelect,
                onError,
            }),
        );

        await act(async () => {
            await result.current.handleMapSearch();
        });

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(result.current.mapStatus).toBe('Enter a destination or place to search.');
    });

    it('compares two destinations and stores options', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(
                JSON.stringify({
                    options: [
                        {
                            destination: 'Goa',
                            estimated_cost: 25500,
                            budget_fit: true,
                            travel_time: 'Express rail',
                            activities: 'Beaches',
                            weather: 'Sunny',
                            food: 'Seafood',
                            relaxation: 'High',
                        },
                        {
                            destination: 'Kerala',
                            estimated_cost: 25500,
                            budget_fit: true,
                            travel_time: 'Rail',
                            activities: 'Backwaters',
                            weather: 'Mild',
                            food: 'Sadya',
                            relaxation: 'High',
                        },
                    ],
                }),
                { status: 200 },
            ),
        );

        const { result } = renderHook(() =>
            useMapIntel({
                apiBaseUrl: '/api',
                initialDestination: 'Jaipur',
                onDestinationSelect,
                onError,
            }),
        );

        await act(async () => {
            await result.current.compareDestinations();
        });

        expect(result.current.comparison).toHaveLength(2);
        expect(result.current.comparison[0].destination).toBe('Goa');
        expect(result.current.comparing).toBe(false);
    });

    it('requires at least one traveler when creating a group plan', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        const { result } = renderHook(() =>
            useMapIntel({
                apiBaseUrl: '/api',
                initialDestination: 'Jaipur',
                onDestinationSelect,
                onError,
            }),
        );

        await act(async () => {
            result.current.setGroupMembers('   ');
        });

        await act(async () => {
            await result.current.createGroupPlan('Jaipur', 40000, 3);
        });

        expect(fetchSpy).not.toHaveBeenCalled();
        expect(onError).toHaveBeenCalledWith(
            'Add at least one traveler with name and preference (e.g. Rahul: culture).',
        );
    });
});
