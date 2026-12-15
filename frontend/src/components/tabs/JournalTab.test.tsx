import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCountryMetadata } from '../../utils/globalTravelAtlas.ts';
import JournalTab from './JournalTab.tsx';

afterEach(() => {
    cleanup();
});

describe('JournalTab', () => {
    it('renders destination-specific emergency hotlines and etiquette for Japan', () => {
        const japanMeta = getCountryMetadata('Tokyo, Japan');
        render(
            <JournalTab
                journalDiary=""
                journalNote=""
                setJournalNote={vi.fn()}
                journalPlace=""
                setJournalPlace={vi.fn()}
                journalExpense=""
                setJournalExpense={vi.fn()}
                addJournalEntry={vi.fn()}
                addCategorizedExpense={vi.fn()}
                tripId="trip_jp"
                journalEntries={[]}
                budgetBreakdown={{ lodging: 40000, remaining: 10000 }}
                displayBudget={100000}
                displayKey="Tokyo"
                faqResults={[]}
                countryMeta={japanMeta}
            />,
        );

        expect(screen.getByText('Official hotlines for Japan')).toBeTruthy();
        expect(screen.getByText('East Asia')).toBeTruthy();
        expect(screen.getAllByText('110').length).toBeGreaterThanOrEqual(2);
        expect(screen.getAllByText('119').length).toBeGreaterThanOrEqual(2);
        expect(screen.getByText(/Type A and Type B/)).toBeTruthy();
    });

    it('invokes addJournalEntry when a note is entered for an active trip', () => {
        const addJournalEntry = vi.fn();
        render(
            <JournalTab
                journalDiary="Your travel diary is taking shape."
                journalNote="Visited Tsukiji market"
                setJournalNote={vi.fn()}
                journalPlace="Tsukiji"
                setJournalPlace={vi.fn()}
                journalExpense=""
                setJournalExpense={vi.fn()}
                addJournalEntry={addJournalEntry}
                addCategorizedExpense={vi.fn()}
                tripId="trip_jp"
                journalEntries={[]}
                budgetBreakdown={{}}
                displayBudget={50000}
                displayKey="Tokyo"
                faqResults={[]}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: /Add to journal/i }));
        expect(addJournalEntry).toHaveBeenCalledTimes(1);
    });
});
