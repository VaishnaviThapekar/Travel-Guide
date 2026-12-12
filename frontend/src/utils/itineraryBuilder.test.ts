import { describe, expect, it } from 'vitest';
import { buildItinerary, roundBudgetPortion } from './itineraryBuilder.ts';

describe('itineraryBuilder', () => {
    it('builds a day-by-day itinerary matching the inclusive date range', () => {
        const days = buildItinerary('Jaipur', 9000, '2026-10-10', '2026-10-12');
        expect(days).toHaveLength(3);
        expect(days[0].day).toBe(1);
        expect(days[0].cost).toBe(3000);
        expect(days[2].day).toBe(3);
        expect(days[0].morning).toContain('Morning:');
        expect(days[0].afternoon).toContain('Afternoon:');
        expect(days[0].evening).toContain('Evening:');
    });

    it('clamps invalid or same-day ranges to at least 1 day with generic fallback spots', () => {
        const days = buildItinerary('Atlantis', 5000, '2026-11-15', '2026-11-12');
        expect(days).toHaveLength(1);
        expect(days[0].cost).toBe(5000);
        expect(days[0].title).toContain('Atlantis - Day 1');
        expect(days[0].morning).toContain('Atlantis');
    });

    it('rounds budget portions cleanly', () => {
        expect(roundBudgetPortion(10000, 0.4)).toBe(4000);
        expect(roundBudgetPortion(10001, 0.15)).toBe(1500);
    });
});
