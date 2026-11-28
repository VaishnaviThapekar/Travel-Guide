import React from 'react';
import { Panel } from '../common/UIComponents.tsx';
import type { ChatMessage, UploadMeta } from '../../types/travel.ts';

interface ConciergeTabProps {
    chatMessages: ChatMessage[];
    chatStreaming: boolean;
    QUICK_CHAT_PROMPTS: string[];
    chatInput: string;
    setChatInput: (val: string) => void;
    askAssistant: (customPrompt?: string) => void | Promise<void>;
    voiceActive: boolean;
    toggleVoiceInput: () => void;
    chatError: string;
    visionFiles: File[];
    setVisionFiles: (files: File[]) => void;
    visionPrompt: string;
    setVisionPrompt: (val: string) => void;
    analyzeVision: () => void | Promise<void>;
    visionLoading: boolean;
    visionResult: string;
    uploadFile: (event: React.ChangeEvent<HTMLInputElement>) => void | Promise<void>;
    uploading: boolean;
    uploadError: string;
    uploadStatus: string;
    uploadFiles: UploadMeta[];
}

export default function ConciergeTab({
    chatMessages,
    chatStreaming,
    QUICK_CHAT_PROMPTS,
    chatInput,
    setChatInput,
    askAssistant,
    voiceActive,
    toggleVoiceInput,
    chatError,
    visionFiles,
    setVisionFiles,
    visionPrompt,
    setVisionPrompt,
    analyzeVision,
    visionLoading,
    visionResult,
    uploadFile,
    uploading,
    uploadError,
    uploadStatus,
    uploadFiles,
}: ConciergeTabProps) {
    return (
        <div className="grid gap-6 lg:grid-cols-2 items-start" data-reveal>
            {/* Left Column: AI Chat + Voice Assistant */}
            <div className="grid gap-6">
                <Panel title="AI Travel Concierge" subtitle="Voice + text assistant with real-time stream" icon="🤖">
                    <div className="space-y-3">
                        <div
                            className="h-80 space-y-2.5 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 scrollbar-thin"
                            role="log"
                            aria-live="polite"
                            aria-atomic="false"
                            tabIndex={0}
                        >
                            {chatMessages.map((message, idx) => (
                                <div
                                    key={`${message.role}-${idx}`}
                                    role="article"
                                    aria-label={message.role}
                                    className={`rounded-2xl px-4 py-2.5 text-sm max-w-[85%] ${
                                        message.role === 'assistant'
                                            ? 'mr-auto bg-white text-slate-800 shadow-sm border border-slate-200/60'
                                            : 'ml-auto bg-ink text-white'
                                    }`}
                                >
                                    <p className="text-[10px] uppercase tracking-[0.18em] opacity-70 font-bold">{message.role}</p>
                                    <p className="mt-1 leading-6">{message.text || (chatStreaming && idx === chatMessages.length - 1 ? '...' : '')}</p>
                                </div>
                            ))}
                        </div>

                        {/* Quick Prompt Pills */}
                        <div className="flex flex-wrap gap-1.5 pb-1">
                            {QUICK_CHAT_PROMPTS.map((prompt) => (
                                <button
                                    key={prompt}
                                    type="button"
                                    onClick={() => { setChatInput(prompt); void askAssistant(prompt); }}
                                    className="rounded-full bg-white border border-slate-200 px-3 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 cursor-pointer"
                                >
                                    ✨ {prompt}
                                </button>
                            ))}
                        </div>

                        <div className="flex gap-2">
                            <input
                                aria-label="Chat input"
                                value={chatInput}
                                onChange={(event) => setChatInput(event.target.value)}
                                className="flex-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-ink"
                                placeholder="Ask for route tweaks, budget trimming, food spots..."
                                onKeyDown={(event) => {
                                    if (event.key === 'Enter') {
                                        event.preventDefault();
                                        void askAssistant();
                                    }
                                }}
                            />
                            <button
                                type="button"
                                aria-label={voiceActive ? 'Turn off voice input' : 'Turn on voice input'}
                                onClick={toggleVoiceInput}
                                className={`rounded-2xl border px-3.5 py-2 text-sm font-semibold transition cursor-pointer ${voiceActive ? 'border-rose-200 bg-rose-50 text-rose-600' : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
                            >
                                {voiceActive ? '🎙️ Active' : '🎙️ Mic'}
                            </button>
                            <button
                                type="button"
                                aria-label="Send chat message"
                                onClick={() => void askAssistant()}
                                disabled={chatStreaming}
                                className="rounded-2xl bg-ink px-5 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                            >
                                {chatStreaming ? 'Streaming...' : 'Send'}
                            </button>
                        </div>

                        {chatError ? <p className="text-sm text-rose-600 font-medium">{chatError}</p> : null}
                    </div>
                </Panel>

                <Panel title="Voice Assistant Mode" subtitle="Hands-free spoken travel notes" icon="🎙️">
                    <div className="rounded-[24px] border border-slate-200 bg-gradient-to-r from-rose-50/70 via-white to-sky-50/70 p-4">
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">Travel mode</p>
                                <p className="mt-1 text-base font-bold text-ink">{voiceActive ? 'Listening for quick notes' : 'Ready for voice capture'}</p>
                            </div>
                            <button
                                type="button"
                                onClick={toggleVoiceInput}
                                className={`rounded-full px-4 py-2 text-sm font-bold shadow-sm transition cursor-pointer ${voiceActive ? 'bg-rose-500 text-white' : 'bg-slate-900 text-white hover:bg-slate-800'}`}
                            >
                                {voiceActive ? 'Stop Voice' : 'Start Voice'}
                            </button>
                        </div>
                        <p className="mt-3 text-sm leading-6 text-slate-700">
                            {voiceActive
                                ? 'The assistant is ready to capture quick spoken reminders such as "find a quiet cafe nearby" or "add one museum stop."'
                                : 'Use browser speech recognition to capture spoken requests and send them directly to the travel agent.'}
                        </p>
                    </div>
                </Panel>
            </div>

            {/* Right Column: Visual Travel Agent + Travel Files */}
            <div className="grid gap-6">
                <Panel title="Visual Travel Agent" subtitle="Compare hotel screenshots or identify monuments" icon="👁️">
                    <div className="grid gap-3">
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={(event) => setVisionFiles(Array.from(event.target.files ?? []))}
                            className="block w-full rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-3 text-sm text-slate-700"
                        />
                        <textarea
                            value={visionPrompt}
                            onChange={(event) => setVisionPrompt(event.target.value)}
                            className="min-h-20 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none focus:border-ink"
                            placeholder="Ask about uploaded photos..."
                        />
                        <button
                            type="button"
                            onClick={() => void analyzeVision()}
                            disabled={visionLoading || visionFiles.length === 0}
                            className="w-fit rounded-2xl bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                        >
                            {visionLoading ? 'Analyzing images...' : 'Analyze images'}
                        </button>
                        {visionResult ? (
                            <p className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm leading-6 text-slate-700">{visionResult}</p>
                        ) : (
                            <p className="text-xs text-slate-500">Upload hotel screenshots, ticket confirmations, or landmark photos for multimodal reasoning.</p>
                        )}
                    </div>
                </Panel>

                <Panel title="Travel Documents & Files" subtitle="Upload itinerary docs, tickets, & bookings" icon="📁">
                    <div className="space-y-3">
                        <label className="flex cursor-pointer items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-700 transition hover:bg-slate-100">
                            <input type="file" className="hidden" onChange={(event) => void uploadFile(event)} />
                            {uploading ? 'Uploading document...' : '📄 Click or drop a file to upload'}
                        </label>
                        {uploadError ? <p className="text-sm text-rose-600">{uploadError}</p> : uploadStatus ? <p className="text-sm text-emerald-700">{uploadStatus}</p> : null}
                        <div className="space-y-2">
                            {uploadFiles.length > 0 ? (
                                uploadFiles.map((file) => (
                                    <div key={`${file.file_name}-${file.file_path}`} className="rounded-2xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
                                        <p className="font-bold text-ink">{file.file_name}</p>
                                        <p className="text-xs text-slate-500">{file.content_type} • {file.size} bytes</p>
                                    </div>
                                ))
                            ) : (
                                <p className="text-sm text-slate-600">No documents uploaded yet. Upload flight tickets or hotel vouchers to keep them handy.</p>
                            )}
                        </div>
                    </div>
                </Panel>
            </div>
        </div>
    );
}
