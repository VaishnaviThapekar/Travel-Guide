import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext.tsx';
import AuthLayout from './AuthLayout.tsx';
import api from '../services/api.ts';

export default function Signup() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (submitting) return;
        setError('');
        setSubmitting(true);
        try {
            const data = await api.post<{ access_token: string }>('/auth/signup', { email, password });
            login(data.access_token);
            const redirectParam = new URLSearchParams(location.search).get('redirect');
            navigate(redirectParam ? decodeURIComponent(redirectParam) : '/planner');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Signup failed');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <AuthLayout eyebrow="Create your account" title="Start planning beautifully" description="Save your trips worldwide, remember your preferences, and let the assistant adapt every day to you.">
            <form onSubmit={handleSubmit} className="space-y-4">
                <label className="auth-label">Email<input className="auth-input" placeholder="you@example.com" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
                <label className="auth-label">Password<input className="auth-input" placeholder="At least 8 characters" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required /></label>
                {error && <div className="auth-error">{error}</div>}
                <div className="pt-2">
                    <button className="auth-button w-full disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={submitting}>{submitting ? 'Creating account...' : 'Create account'}</button>
                </div>
            </form>
            <p className="mt-8 text-sm text-[#69727c]">
                Already have an account? <Link to="/login" className="font-bold text-[#ef775b]">Sign in</Link>
            </p>
        </AuthLayout>
    );
}
