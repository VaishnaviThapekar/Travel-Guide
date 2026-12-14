/**
 * Journey AI Centralized API Service Client
 * Handles base URLs, token injection, error parsing, and session expiration.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL
    ? import.meta.env.VITE_API_BASE_URL.replace(/\/$/, '')
    : (import.meta.env.DEV ? 'http://localhost:8000/api' : '/api');

export class ApiError extends Error {
    constructor(public status: number, message: string, public data?: unknown) {
        super(message);
        this.name = 'ApiError';
    }
}

export const AUTH_TOKEN_EVENT = 'auth-token-changed';

export function getApiBaseUrl(): string {
    return BASE_URL;
}

export function getAuthToken(): string | null {
    return localStorage.getItem('auth_token');
}

export function setAuthToken(token: string | null): void {
    if (token) {
        localStorage.setItem('auth_token', token);
    } else {
        localStorage.removeItem('auth_token');
    }
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent<string | null>(AUTH_TOKEN_EVENT, { detail: token }));
    }
}

export async function request<T = unknown>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = getAuthToken();
    const headers = new Headers(options.headers || {});

    if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
    // Support both absolute http(s) URLs and relative endpoints
    const fullUrl = endpoint.startsWith('http://') || endpoint.startsWith('https://')
        ? endpoint
        : `${BASE_URL}${cleanEndpoint}`;

    let response: Response;
    try {
        response = await fetch(fullUrl, {
            ...options,
            headers,
        });
    } catch (networkError) {
        throw new ApiError(0, 'Unable to connect to the server. Please check your connection.', networkError);
    }

    if (response.status === 401) {
        // Clear expired or invalidated token
        setAuthToken(null);
    }

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        let message = `Request failed (${response.status})`;
        if (typeof errorData.detail === 'string') {
            message = errorData.detail;
        } else if (Array.isArray(errorData.detail) && errorData.detail.length > 0) {
            message = errorData.detail.map((d: { msg?: string }) => d.msg || '').filter(Boolean).join('; ') || message;
        } else if (typeof errorData.message === 'string') {
            message = errorData.message;
        }
        throw new ApiError(response.status, message, errorData);
    }

    if (response.status === 204) {
        return {} as T;
    }

    return response.json() as Promise<T>;
}

export const api = {
    get: <T = unknown>(endpoint: string, options?: RequestInit) =>
        request<T>(endpoint, { method: 'GET', ...options }),

    post: <T = unknown>(endpoint: string, data?: unknown, options?: RequestInit) =>
        request<T>(endpoint, {
            method: 'POST',
            body: data instanceof FormData ? data : (data !== undefined ? JSON.stringify(data) : undefined),
            ...options,
        }),

    patch: <T = unknown>(endpoint: string, data?: unknown, options?: RequestInit) =>
        request<T>(endpoint, {
            method: 'PATCH',
            body: data instanceof FormData ? data : (data !== undefined ? JSON.stringify(data) : undefined),
            ...options,
        }),

    delete: <T = unknown>(endpoint: string, options?: RequestInit) =>
        request<T>(endpoint, { method: 'DELETE', ...options }),

    upload: <T = unknown>(endpoint: string, formData: FormData, options?: RequestInit) =>
        request<T>(endpoint, {
            method: 'POST',
            body: formData,
            ...options,
        }),
};

export default api;
