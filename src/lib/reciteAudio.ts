// Recitation by recording, not by the device's speech recogniser.
//
// The Android bridge (SpeechRecognizer) ends its own session when the reader takes a breath, and
// no amount of restarting makes it hold a whole page. So this path records instead: MediaRecorder
// keeps writing while the reader breathes, and every ten seconds the piece that is ready goes to
// our Worker, which asks the model for the Arabic that was said. The text is joined in order and
// compared with the ayah exactly as before.
//
// A pause never ends the session here. After five seconds of silence the caller is told, once, so
// it can show the three words that are due; the recording itself runs until the reader stops it.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ListenState } from './recite';

const ASK_ENDPOINT = 'https://nasayem-ask.hazem-nasayem.workers.dev/?mode=asr';
const SEGMENT_MS = 10_000;
const SILENCE_MS = 5_000;
/** below this RMS the microphone is hearing the room, not the reader */
const SILENCE_RMS = 0.012;

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];

function pickMime(): string {
    if (typeof MediaRecorder === 'undefined') return '';
    for (const candidate of MIME_CANDIDATES) {
        if (MediaRecorder.isTypeSupported(candidate)) return candidate;
    }
    return '';
}

function toBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('read'));
        reader.onload = () => {
            const result = String(reader.result ?? '');
            const comma = result.indexOf(',');
            resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.readAsDataURL(blob);
    });
}

async function transcribe(blob: Blob, mime: string): Promise<string> {
    const audio = await toBase64(blob);
    const response = await fetch(ASK_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audio, mime: mime.split(';')[0] }),
    });
    if (!response.ok) throw new Error(`ask-${response.status}`);
    const data = (await response.json()) as { text?: string };
    return String(data?.text ?? '').trim();
}

export type AudioListen = {
    state: ListenState;
    /** how long the reader has been quiet, in milliseconds; the caller shows the hint at 5000 */
    silentMs: number;
    /** true once per silence: the caller shows the three words and clears it */
    hintDue: boolean;
    clearHint: () => void;
    /** the pieces still waiting on the network */
    pending: number;
    start: () => void;
    stop: () => void;
};

export function useAudioListen(): AudioListen {
    const [state, setState] = useState<ListenState>({ status: 'idle' });
    const [silentMs, setSilentMs] = useState(0);
    const [hintDue, setHintDue] = useState(false);
    const [pending, setPending] = useState(0);

    const recorder = useRef<MediaRecorder | null>(null);
    const stream = useRef<MediaStream | null>(null);
    const context = useRef<AudioContext | null>(null);
    const analyser = useRef<AnalyserNode | null>(null);
    const timer = useRef<number | null>(null);
    const stopped = useRef(false);
    const heard = useRef('');
    const inFlight = useRef<Promise<void>>([]);
    const hinted = useRef(false);
    const quietSince = useRef<number | null>(null);

    const cleanup = useCallback(() => {
        if (timer.current !== null) {
            window.clearInterval(timer.current);
            timer.current = null;
        }
        try {
            stream.current?.getTracks().forEach((track) => track.stop());
        } catch {
            /* the device already released it */
        }
        stream.current = null;
        try {
            void context.current?.close();
        } catch {
            /* already closed */
        }
        context.current = null;
        analyser.current = null;
        recorder.current = null;
    }, []);

    useEffect(() => cleanup, [cleanup]);

    const send = useCallback((blob: Blob, mime: string) => {
        if (blob.size < 2000) return;
        setPending((n) => n + 1);
        const job = transcribe(blob, mime)
            .then((text) => {
                if (text) {
                    heard.current = `${heard.current} ${text}`.trim();
                    setState({ status: 'listening', interim: '', heard: heard.current });
                }
            })
            .catch(() => {
                /* a segment the network dropped is not the end of the recitation: the reader keeps
                   going and the next segment carries on */
            })
            .finally(() => setPending((n) => Math.max(0, n - 1)));
        inFlight.current.push(job);
    }, []);

    const start = useCallback(() => {
        stopped.current = false;
        heard.current = '';
        hinted.current = false;
        quietSince.current = null;
        setSilentMs(0);
        setHintDue(false);

        const mime = pickMime();
        if (!navigator.mediaDevices?.getUserMedia || !mime) {
            setState({ status: 'failed', message: 'التسجيل مش متاح على الجهاز ده.' });
            return;
        }
        navigator.mediaDevices
            .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
            .then((media) => {
                stream.current = media;
                const rec = new MediaRecorder(media, { mimeType: mime, audioBitsPerSecond: 24_000 });
                recorder.current = rec;
                rec.ondataavailable = (event) => {
                    if (event.data && event.data.size > 0) send(event.data, mime);
                };
                rec.start(SEGMENT_MS);
                setState({ status: 'listening', interim: '', heard: '' });

                /* the wave and the silence count both come from the same analyser */
                const audio = new AudioContext();
                context.current = audio;
                const node = audio.createAnalyser();
                node.fftSize = 1024;
                analyser.current = node;
                audio.createMediaStreamSource(media).connect(node);
                const buffer = new Float32Array(node.fftSize);
                timer.current = window.setInterval(() => {
                    const analyserNode = analyser.current;
                    if (!analyserNode) return;
                    analyserNode.getFloatTimeDomainData(buffer);
                    let sum = 0;
                    for (let index = 0; index < buffer.length; index += 1) sum += buffer[index] * buffer[index];
                    const rms = Math.sqrt(sum / buffer.length);
                    const now = Date.now();
                    if (rms < SILENCE_RMS) {
                        if (quietSince.current === null) quietSince.current = now;
                        const quiet = now - quietSince.current;
                        setSilentMs(quiet);
                        if (quiet >= SILENCE_MS && !hinted.current) {
                            hinted.current = true;
                            setHintDue(true);
                        }
                    } else {
                        quietSince.current = null;
                        setSilentMs(0);
                        hinted.current = false;
                    }
                }, 250);
            })
            .catch((error: unknown) => {
                const name = (error as { name?: string })?.name ?? '';
                if (name === 'NotAllowedError' || name === 'SecurityError') {
                    setState({ status: 'denied' });
                    return;
                }
                setState({ status: 'failed', message: 'مقدرتش أفتح المايك. جرّب تاني.' });
            });
    }, [send]);

    const stop = useCallback(() => {
        stopped.current = true;
        const rec = recorder.current;
        try {
            if (rec && rec.state !== 'inactive') rec.stop();
        } catch {
            /* already stopped */
        }
        setPending(0);
        const finish = () => {
            cleanup();
            const text = heard.current.trim();
            setState(text ? { status: 'heard', transcript: text } : { status: 'empty' });
        };
        /* give the last segment a moment to come back, then report what was heard */
        const waiting = inFlight.current.slice();
        inFlight.current = [];
        if (!waiting.length) {
            window.setTimeout(finish, 400);
            return;
        }
        void Promise.race([
            Promise.allSettled(waiting),
            new Promise((resolve) => window.setTimeout(resolve, 6000)),
        ]).then(() => window.setTimeout(finish, 200));
    }, [cleanup]);

    const clearHint = useCallback(() => setHintDue(false), []);

    return { state, silentMs, hintDue, clearHint, pending, start, stop };
}
