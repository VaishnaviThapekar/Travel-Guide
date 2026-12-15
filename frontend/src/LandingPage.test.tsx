import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import LandingPage from './LandingPage.tsx';

afterEach(() => {
    cleanup();
});

function PlannerLocationProbe() {
    const location = useLocation();
    return <div>Planner Route: {location.pathname}{location.search}</div>;
}

describe('LandingPage', () => {
    it('filters destinations and routes to /planner with the searched destination query', () => {
        render(
            <MemoryRouter initialEntries={['/']}>
                <Routes>
                    <Route path="/" element={<LandingPage />} />
                    <Route path="/planner" element={<PlannerLocationProbe />} />
                </Routes>
            </MemoryRouter>,
        );

        const input = screen.getByLabelText('Search destination');
        fireEvent.change(input, { target: { value: 'Tokyo' } });

        expect(screen.getByText('Tokyo, Japan')).toBeTruthy();
        expect(screen.queryByText('Paris, France')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Plan Trip' }));
        expect(screen.getByText('Planner Route: /planner?destination=Tokyo')).toBeTruthy();
    });
});
