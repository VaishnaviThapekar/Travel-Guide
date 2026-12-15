import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './AuthContext.tsx';
import Login from './Login.tsx';

afterEach(() => {
    cleanup();
});

describe('Login', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('submits credentials, stores token, and navigates to /planner', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(JSON.stringify({ access_token: 'jwt-valid-123' }), {
                status: 200,
                headers: { 'Content-Type': 'application/json' },
            }),
        );

        render(
            <AuthProvider>
                <MemoryRouter initialEntries={['/login']}>
                    <Routes>
                        <Route path="/login" element={<Login />} />
                        <Route path="/planner" element={<div>Planner Destination</div>} />
                    </Routes>
                </MemoryRouter>
            </AuthProvider>,
        );

        fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
            target: { value: 'traveler@example.com' },
        });
        fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
            target: { value: 'super-secret-pass' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

        await waitFor(() => {
            expect(screen.getByText('Planner Destination')).toBeTruthy();
        });
        expect(localStorage.getItem('auth_token')).toBe('jwt-valid-123');
    });

    it('displays API error message when credentials are rejected', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(JSON.stringify({ detail: 'Invalid credentials' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
            }),
        );

        render(
            <AuthProvider>
                <MemoryRouter initialEntries={['/login']}>
                    <Login />
                </MemoryRouter>
            </AuthProvider>,
        );

        fireEvent.change(screen.getByPlaceholderText('you@example.com'), {
            target: { value: 'wrong@example.com' },
        });
        fireEvent.change(screen.getByPlaceholderText('Enter your password'), {
            target: { value: 'bad-password' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

        await waitFor(() => {
            expect(screen.getByText('Invalid credentials')).toBeTruthy();
        });
    });
});
