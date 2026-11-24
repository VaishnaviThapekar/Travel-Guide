import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthLayout from './AuthLayout.tsx';
import api from '../services/api.ts';

export default function ForgotPassword() {
    const [email, setEmail] = useState('');
    const [status, setStatus] = useState<string | null>(null);
    const [resetToken, setResetToken] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (submitting) return;
        setStatus(null);
        setResetToken(null);
        setSubmitting(true);
        try {
            const data = await api.post<{ status: string; reset_token?: string }>('/auth/forgot-password', { email });
            setStatus('If that email exists, a reset token was generated (dev mode).');
            if (data.reset_token) {
                setResetToken(data.reset_token);
            }
        } catch (err) {
            setStatus(err instanceof Error ? err.message : 'Unable to request password reset');
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <AuthLayout eyebrow="Reset access" title="Find your way back" description="Enter your email and we’ll start the reset process for your Journey account.">
            <form onSubmit={handleSubmit} className="space-y-4">
                <label className="auth-label">
                    Email
                    <input
                        className="auth-input"
                        placeholder="you@example.com"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                </label>
                {status && (
                    <div className="auth-status">
                        {status}
                        {resetToken && (
                            <p className="mt-2 text-xs">
                                Dev mode: <Link to={`/reset?token=${encodeURIComponent(resetToken)}`} className="font-bold underline text-[#ef775b]">Click here to set a new password</Link>
                            </p>
                        )}
                    </div>
                )}
                <div className="flex items-center justify-between gap-3 pt-2">
                    <button className="auth-button disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={submitting}>
                        {submitting ? 'Sending link...' : 'Send reset link'}
                    </button>
                    <Link className="text-sm font-semibold text-[#ef775b]" to="/login">
                        Back to sign in
                    </Link>
                </div>
            </form>
        </AuthLayout>
    );
}
