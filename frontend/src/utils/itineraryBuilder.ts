import { getCountryMetadata } from './globalTravelAtlas.ts';
import type { ItineraryDay } from '../types/travel.ts';

export const TRAVEL_MOODS = [
    { label: 'Relaxed', icon: '🌊', color: 'sea' },
    { label: 'Adventurous', icon: '🏔️', color: 'mint' },
    { label: 'Romantic', icon: '❤️', color: 'rose' },
    { label: 'Backpacker', icon: '🎒', color: 'gold' },
    { label: 'Foodie', icon: '🍜', color: 'peach' },
    { label: 'Culture', icon: '🏛️', color: 'lavender' },
    { label: 'Luxury', icon: '✨', color: 'sand' },
    { label: 'Nature', icon: '🌿', color: 'mint' },
    { label: 'Party', icon: '🎉', color: 'rose' },
];

export const BASE_FX_RATES: Record<string, number> = {
    USD: 86.8,
    EUR: 92.5,
    GBP: 110.2,
    AUD: 56.2,
    CHF: 97.5,
    JPY: 0.58,
    AED: 23.6,
    THB: 2.55,
    SGD: 64.5,
    CAD: 61.2,
    TRY: 2.5,
    NZD: 51.5,
    IDR: 0.0055,
    KRW: 0.062,
    MVR: 5.6,
    NOK: 8.1,
    ISK: 0.62,
    MAD: 8.7,
    BRL: 15.2,
    MXN: 4.3,
    ZAR: 4.8,
    INR: 1.0,
};

export const QUICK_CHAT_PROMPTS = [
    'Find 3 top dinner spots for Day 1',
    'What should I pack for this weather?',
    'Any eco-friendly transit tips?',
    'Recommend a quiet sunset viewpoint',
];

export function buildItinerary(
    destination: string,
    budget: number,
    startDate: string,
    endDate: string,
): ItineraryDay[] {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const totalDays = Math.max(Math.ceil((end.getTime() - start.getTime()) / 86_400_000) + 1, 1);
    const dailyBudget = Math.max(Math.round(budget / totalDays), 1);
    const meta = getCountryMetadata(destination);
    const suggestions =
        meta.suggestions && meta.suggestions.length > 0
            ? meta.suggestions
            : [
                  `${destination} historic center and architecture walk`,
                  `${destination} central cultural quarter and local food crawl`,
                  `${destination} panoramic viewpoint and sunset dining`,
                  `${destination} artisan craft bazaar and landmark museum`,
              ];

    return Array.from({ length: totalDays }, (_, index) => {
        const spot1 = suggestions[(index * 2) % suggestions.length];
        const spot2 = suggestions[(index * 2 + 1) % suggestions.length];
        return {
            day: index + 1,
            title: `${meta.name || destination} - Day ${index + 1}`,
            morning: `Morning: ${spot1}`,
            afternoon: `Afternoon: ${spot2} with transit-aware routing`,
            evening: `Evening: Authentic regional culinary dinner near accommodation with budget balance`,
            cost: dailyBudget,
        };
    });
}

export function roundBudgetPortion(total: number, ratio: number): number {
    return Math.round(total * ratio);
}

export function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
