import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../auth/AuthContext.tsx';
import api, { ApiError } from './api.ts';

describe('api client and AuthContext 401 sync', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('clears AuthContext token state when an API call returns 401', async () => {
        localStorage.setItem('auth_token', 'expired-jwt');
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(JSON.stringify({ detail: 'Token expired' }), {
                status: 401,
                headers: { 'Content-Type': 'application/json' },
            }),
        );

        const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;
        const { result } = renderHook(() => useAuth(), { wrapper });
        expect(result.current.token).toBe('expired-jwt');

        await act(async () => {
            await expect(api.get('/trips')).rejects.toBeInstanceOf(ApiError);
        });

        expect(localStorage.getItem('auth_token')).toBeNull();
        expect(result.current.token).toBeNull();
    });

    it('surfaces FastAPI validation detail messages on 4xx errors', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
            new Response(JSON.stringify({ detail: [{ msg: 'Field required' }] }), {
                status: 422,
                headers: { 'Content-Type': 'application/json' },
            }),
        );

        await expect(api.post('/trips', {})).rejects.toMatchObject({
            status: 422,
            message: 'Field required',
        });
    });
});
