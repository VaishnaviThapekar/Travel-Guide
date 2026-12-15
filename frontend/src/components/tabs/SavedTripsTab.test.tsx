import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SavedTripsTab from './SavedTripsTab.tsx';

afterEach(() => {
    cleanup();
});

describe('SavedTripsTab', () => {
    const sampleProfile = {
        budget_range: 'mid-range',
        interests: ['food', 'heritage'],
        food_preferences: ['vegetarian'],
        travel_style: 'balanced',
        preferred_transport: ['train'],
    };

    it('displays Current badge on the latest version and triggers restoreRevision on older versions', () => {
        const restoreRevision = vi.fn();
        const loadTrip = vi.fn();
        const deleteTrip = vi.fn();

        render(
            <SavedTripsTab
                savedTrips={[
                    {
                        trip_id: 'trip_1',
                        destination: 'Goa',
                        summary: 'Coastal trip',
                        budget: 6000,
                        style: 'budget',
                        version: 2,
                        updated_at: '2026-11-10T12:00:00Z',
                    },
                ]}
                refreshSavedTrips={vi.fn()}
                tripId="trip_1"
                loadTrip={loadTrip}
                deleteTrip={deleteTrip}
                revisionHistory={[
                    {
                        version: 2,
                        note: 'Reduced budget to 6000',
                        created_at: '2026-11-10T12:00:00Z',
                        payload: {},
                    },
                    {
                        version: 1,
                        note: 'Initial itinerary generated',
                        created_at: '2026-11-10T10:00:00Z',
                        payload: {},
                    },
                ]}
                restoreRevision={restoreRevision}
                profile={sampleProfile}
                setProfile={vi.fn()}
                saveProfile={vi.fn()}
                profileStatus=""
                sourceNotes={['Planner workflow']}
            />,
        );

        expect(screen.getByText('Current')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Restore v2/i })).toBeNull();

        const restoreBtn = screen.getByRole('button', { name: /Restore v1/i });
        fireEvent.click(restoreBtn);
        expect(restoreRevision).toHaveBeenCalledWith(1);

        fireEvent.click(screen.getByRole('button', { name: 'Delete trip Goa' }));
        expect(deleteTrip).toHaveBeenCalledTimes(1);
    });
});
