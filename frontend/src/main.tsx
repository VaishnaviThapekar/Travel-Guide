import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import App from './App.tsx';
import LandingPage from './LandingPage.tsx';
import './index.css';
import { AuthProvider } from './auth/AuthContext.tsx';
import Login from './auth/Login.tsx';
import Signup from './auth/Signup.tsx';
import ForgotPassword from './auth/ForgotPassword.tsx';
import ResetPassword from './auth/ResetPassword.tsx';
import ErrorBoundary from './components/ErrorBoundary.tsx';

// Register Service Worker for offline PWA capabilities
if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {
            // Service worker registration ignored in environments without full HTTPS/workers
        });
    });
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
        <ErrorBoundary>
            <AuthProvider>
                <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                    <Routes>
                        <Route path="/" element={<LandingPage />} />
                        <Route path="/planner" element={<App />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="/signup" element={<Signup />} />
                        <Route path="/forgot" element={<ForgotPassword />} />
                        <Route path="/reset" element={<ResetPassword />} />
                    </Routes>
                </BrowserRouter>
            </AuthProvider>
        </ErrorBoundary>
    </React.StrictMode>,
);
