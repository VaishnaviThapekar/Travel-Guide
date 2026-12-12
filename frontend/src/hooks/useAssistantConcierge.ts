import { useRef, useState } from 'react';
import type { ChatApiResponse, ChatMessage, TripApiResponse, UploadMeta } from '../types/travel.ts';
import { delay } from '../utils/itineraryBuilder.ts';

interface UseAssistantConciergeParams {
    apiBaseUrl: string;
    authH: Record<string, string>;
    tripId: string;
    onTripUpdate: (updatedTrip: TripApiResponse) => Promise<void> | void;
    onRefreshJournal: (activeTripId: string) => Promise<void>;
}

type SpeechRecognitionInstance = {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    onstart: (() => void) | null;
    onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string; confidence: number }>> }) => void) | null;
    onend: (() => void) | null;
    onerror: ((event: { error: string }) => void) | null;
    start: () => void;
    stop: () => void;
};

/**
 * Manages AI Concierge chat streaming, voice input, multimodal vision analysis, and document uploads.
 */
export function useAssistantConcierge({
    apiBaseUrl,
    authH,
    tripId,
    onTripUpdate,
    onRefreshJournal,
}: UseAssistantConciergeParams) {
    const [chatInput, setChatInput] = useState('Can you optimize day 2 for food + local culture?');
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
        { role: 'assistant', text: 'I can help refine your itinerary. Ask me for budget, route, food, or pacing adjustments.' },
    ]);
    const [chatStreaming, setChatStreaming] = useState(false);
    const [chatError, setChatError] = useState('');
    const [uploadFiles, setUploadFiles] = useState<UploadMeta[]>([]);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [uploadStatus, setUploadStatus] = useState('');
    const [visionFiles, setVisionFiles] = useState<File[]>([]);
    const [visionPrompt, setVisionPrompt] = useState('Which hotel or monument option fits my itinerary best?');
    const [visionResult, setVisionResult] = useState('');
    const [visionLoading, setVisionLoading] = useState(false);
    const [voiceActive, setVoiceActive] = useState(false);

    const recognitionRef = useRef<{ stop: () => void } | null>(null);

    async function askAssistant(providedText?: string) {
        const text = (providedText ?? chatInput).trim();
        if (!text || chatStreaming) {
            return;
        }

        setChatError('');
        setChatStreaming(true);
        setChatMessages((prev) => [...prev, { role: 'user', text }]);
        if (!providedText) {
            setChatInput('');
        }

        try {
            const response = await fetch(`${apiBaseUrl}/assistant/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authH },
                body: JSON.stringify({ message: text, trip_id: tripId || null }),
            });

            if (!response.ok) {
                throw new Error('Assistant request failed');
            }

            const data = (await response.json()) as ChatApiResponse;
            const tokens = data.stream_tokens?.length ? data.stream_tokens : data.reply.split(' ');

            if (data.trip_update) {
                await onTripUpdate(data.trip_update);
            }

            setChatMessages((prev) => [...prev, { role: 'assistant', text: '' }]);
            let partial = '';
            for (const token of tokens) {
                partial = partial ? `${partial} ${token}` : token;
                setChatMessages((prev) => {
                    const next = [...prev];
                    const idx = next.length - 1;
                    if (idx >= 0 && next[idx].role === 'assistant') {
                        next[idx] = { ...next[idx], text: partial };
                    }
                    return next;
                });
                await delay(22);
            }
        } catch (assistantError) {
            setChatError(assistantError instanceof Error ? assistantError.message : 'Assistant unavailable');
        } finally {
            setChatStreaming(false);
        }
    }

    async function uploadFile(event: React.ChangeEvent<HTMLInputElement>) {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }

        setUploading(true);
        setUploadError('');
        setUploadStatus('Uploading...');
        const formData = new FormData();
        formData.append('file', file);
        if (tripId) {
            formData.append('trip_id', tripId);
        }

        try {
            const response = await fetch(`${apiBaseUrl}/uploads`, {
                method: 'POST',
                headers: { ...authH },
                body: formData,
            });

            if (!response.ok) {
                throw new Error('Upload failed');
            }

            const uploaded = (await response.json()) as UploadMeta;
            setUploadFiles((prev) => [uploaded, ...prev]);
            setUploadStatus(`${uploaded.file_name} uploaded successfully.`);
            if (tripId) {
                await onRefreshJournal(tripId);
            }
        } catch (err) {
            setUploadError(err instanceof Error ? err.message : 'Upload failed');
            setUploadStatus('');
        } finally {
            setUploading(false);
            event.target.value = '';
        }
    }

    async function analyzeVision() {
        if (visionFiles.length === 0) {
            return;
        }
        setVisionLoading(true);
        const formData = new FormData();
        visionFiles.forEach((file) => formData.append('files', file));
        formData.append('prompt', visionPrompt);
        try {
            const response = await fetch(`${apiBaseUrl}/assistant/vision`, { method: 'POST', body: formData });
            const data = (await response.json()) as { analysis?: string };
            setVisionResult(data.analysis ?? 'No visual analysis returned.');
        } finally {
            setVisionLoading(false);
        }
    }

    function toggleVoiceInput() {
        const win = window as typeof window & {
            SpeechRecognition?: new () => SpeechRecognitionInstance;
            webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
        };
        const recognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

        if (!recognitionCtor) {
            setChatError('Voice input is not supported in this browser. Try typing your prompt instead.');
            return;
        }

        if (voiceActive) {
            recognitionRef.current?.stop();
            return;
        }

        let latestTranscript = '';
        const recognition = new recognitionCtor();
        recognitionRef.current = recognition;
        recognition.lang = 'en-US';
        recognition.continuous = false;
        recognition.interimResults = false;

        recognition.onstart = () => setVoiceActive(true);
        recognition.onresult = (event) => {
            const transcript = Array.from(event.results)
                .map((result) => Array.from(result).map((entry) => entry.transcript).join(' '))
                .join(' ')
                .trim();

            if (!transcript) {
                return;
            }

            latestTranscript = transcript;
            setChatInput(transcript);
        };
        recognition.onend = () => {
            setVoiceActive(false);
            recognitionRef.current = null;
            const spokenText = latestTranscript.trim();
            if (spokenText) {
                setChatInput(spokenText);
                void askAssistant(spokenText);
            }
        };
        recognition.onerror = (event) => {
            setChatError(`Voice input failed: ${event.error}`);
            setVoiceActive(false);
            recognitionRef.current = null;
        };

        recognition.start();
        setChatMessages((prev) => [
            ...prev,
            {
                role: 'assistant',
                text: 'Voice mode is on. Speak naturally and I will turn your request into an assistant prompt.',
            },
        ]);
    }

    return {
        chatInput,
        setChatInput,
        chatMessages,
        setChatMessages,
        chatStreaming,
        chatError,
        setChatError,
        uploadFiles,
        uploading,
        uploadError,
        uploadStatus,
        visionFiles,
        setVisionFiles,
        visionPrompt,
        setVisionPrompt,
        visionResult,
        visionLoading,
        voiceActive,
        askAssistant,
        uploadFile,
        analyzeVision,
        toggleVoiceInput,
    };
}
