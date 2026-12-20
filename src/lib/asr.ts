/** Quran recitation recognition on the device.
 *
 *  The model is `Abdou/quran-asr-tiny` (MIT): a 16M-parameter Conformer-CTC exported to ONNX,
 *  fed by the 80-bin log-mel features in ./fbank.ts. It writes the letters that were recited,
 *  with a time for every letter, so the page can colour word by word from the model's own
 *  timing instead of guessing from a growing transcript.
 *
 *  Everything here is plain fetch + WebAssembly: no worker threads, no SharedArrayBuffer,
 *  nothing that the Android WebView lacks. That is why the audio is fed in short windows. */

import * as React from 'react';
import { fbank, FBANK_DIM, FRAME_SECONDS } from './fbank';

export const ASR_MODEL_BYTES = 18850806;
export const ASR_TOKENS_BYTES = 180;

/** <blk> then the thirty letters the model writes. Space is carried inside the tokens as ▁. */
const TOKENS = [
    '<blk>', 'ء', 'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي', '▁',
];

const MODEL_URL = './assets/asr/model.int8.onnx';
const ORT_URL = './assets/asr/ort/ort.wasm.min.mjs';
const ORT_WASM_DIR = './assets/asr/ort/';
const CACHE = 'nasayem-asr-v1';
const WINDOW_SECONDS = 4;
const HOP_SECONDS = 2.5;
const SAMPLE_RATE = 16000;

export type AsrWord = { text: string; start: number; end: number; letters: string };

export type LoadProgress = { loaded: number; total: number };

type Ort = {
    env: { wasm: { wasmPaths?: string; numThreads?: number; simd?: boolean } };
    InferenceSession: { create: (buffer: ArrayBuffer, options: unknown) => Promise<Session> };
    Tensor: new (type: string, data: Float32Array | BigInt64Array, dims: number[]) => unknown;
};
type Session = {
    inputNames: string[];
    outputNames: string[];
    run: (feeds: Record<string, unknown>) => Promise<Record<string, { data: Float32Array; dims: number[] }>>;
};

let ortPromise: Promise<Ort> | null = null;
let sessionPromise: Promise<Session> | null = null;

function loadOrt(): Promise<Ort> {
    if (!ortPromise) {
        ortPromise = import(/* @vite-ignore */ ORT_URL).then((mod: unknown) => {
            const ort = ((mod as { default?: Ort }).default ?? mod) as Ort;
            /* absolute: a relative path is resolved against the runtime's own URL and doubles up */
            ort.env.wasm.wasmPaths = new URL(ORT_WASM_DIR, document.baseURI).href;
            /* one thread: GitHub Pages sends no COOP/COEP, so SharedArrayBuffer is unavailable */
            ort.env.wasm.numThreads = 1;
            return ort;
        });
    }
    return ortPromise;
}

/** Downloads the model once and keeps it in the cache, so the next open needs no network. */
async function fetchModel(onProgress?: (progress: LoadProgress) => void): Promise<ArrayBuffer> {
    if (typeof caches !== 'undefined') {
        try {
            const cache = await caches.open(CACHE);
            const hit = await cache.match(MODEL_URL);
            if (hit) {
                const buffer = await hit.arrayBuffer();
                onProgress?.({ loaded: buffer.byteLength, total: buffer.byteLength });
                return buffer;
            }
        } catch {
            /* private mode: the download still works, it just is not kept */
        }
    }
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error(`تعذر تنزيل الموديل (${response.status})`);
    const total = Number(response.headers.get('content-length') ?? ASR_MODEL_BYTES) || ASR_MODEL_BYTES;
    const reader = response.body?.getReader();
    if (!reader) {
        const buffer = await response.arrayBuffer();
        onProgress?.({ loaded: buffer.byteLength, total });
        return buffer;
    }
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
            chunks.push(value);
            loaded += value.byteLength;
            onProgress?.({ loaded, total });
        }
    }
    const all = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
        all.set(chunk, offset);
        offset += chunk.byteLength;
    }
    if (typeof caches !== 'undefined') {
        try {
            const cache = await caches.open(CACHE);
            await cache.put(MODEL_URL, new Response(all, { headers: { 'content-type': 'application/octet-stream' } }));
        } catch {
            /* not fatal: it will download again next time */
        }
    }
    return all.buffer;
}

/** The model session, created once per page. */
export async function loadRecognizer(onProgress?: (progress: LoadProgress) => void): Promise<Session> {
    if (!sessionPromise) {
        sessionPromise = (async () => {
            const ort = await loadOrt();
            const buffer = await fetchModel(onProgress);
            return ort.InferenceSession.create(buffer, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
        })();
        sessionPromise.catch(() => {
            sessionPromise = null;
        });
    }
    return sessionPromise;
}

export function isLoaded(): boolean {
    return sessionPromise !== null;
}

/** CTC: best letter per frame, repeated letters collapsed, blanks dropped. */
export function decode(logits: Float32Array, frames: number, classes: number): AsrWord[] {
    const words: AsrWord[] = [];
    let current = '';
    let start = 0;
    let end = 0;
    let previous = -1;
    for (let frame = 0; frame < frames; frame += 1) {
        let best = 0;
        let bestValue = -Infinity;
        for (let index = 0; index < classes; index += 1) {
            const value = logits[frame * classes + index];
            if (value > bestValue) {
                bestValue = value;
                best = index;
            }
        }
        const time = frame * FRAME_SECONDS;
        if (best !== 0 && best !== previous) {
            const token = TOKENS[best] ?? '';
            if (token === '▁' || token.startsWith('▁')) {
                if (current) words.push({ text: current, start, end, letters: current });
                current = token.replace('▁', '');
                start = time;
            } else {
                current += token;
            }
            end = time;
        }
        if (best !== 0) previous = best;
    }
    if (current) words.push({ text: current, start, end, letters: current });
    return words;
}

/** Strips what the model never writes and the mushaf always has, so the two can be compared. */
export function normalise(text: string): string {
    return text
        .replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/[^\u0621-\u064A]/g, '');
}

/** One recitation session: audio goes in, timed words come out. Windows overlap so a word on a
 *  boundary is still heard whole, and the newest word wins when two windows both heard it. */
export class Recitation {
    private session: Session | null = null;
    private buffer: Float32Array = new Float32Array(0);
    private consumed = 0;
    private words: AsrWord[] = [];
    private running = false;
    /** samples consumed before the audio still sitting in the buffer: the clock of every word */
    private total = 0;

    constructor(session: Session) {
        this.session = session;
    }

    get recognised(): AsrWord[] {
        return this.words;
    }

    /** Adds audio and runs the model on whatever is ready, one window at a time. */
    async push(samples: Float32Array): Promise<AsrWord[]> {
        const joined = new Float32Array(this.buffer.length + samples.length);
        joined.set(this.buffer, 0);
        joined.set(samples, this.buffer.length);
        this.buffer = joined;
        if (this.running) return this.words;
        const windowFrames = WINDOW_SECONDS * SAMPLE_RATE;
        const hopFrames = HOP_SECONDS * SAMPLE_RATE;
        if (this.buffer.length - this.consumed < windowFrames) return this.words;
        this.running = true;
        try {
            while (this.buffer.length - this.consumed >= windowFrames) {
                const slice = this.buffer.subarray(this.consumed, this.consumed + windowFrames);
                const heard = await this.run(slice);
                this.absorb(heard, (this.total + this.consumed) / SAMPLE_RATE);
                this.consumed += hopFrames;
            }
            const keep = this.buffer.subarray(this.consumed);
            this.buffer = new Float32Array(keep);
            this.total += this.consumed;
            this.consumed = 0;
        } finally {
            this.running = false;
        }
        return this.words;
    }

    /** Runs the last window that was still short, then returns everything heard. */
    async finish(): Promise<AsrWord[]> {
        if (this.session && this.buffer.length > SAMPLE_RATE / 2) {
            const heard = await this.run(this.buffer);
            this.absorb(heard, (this.total + this.consumed) / SAMPLE_RATE, false);
        }
        return this.words;
    }

    /** Adds the words of one window. Windows overlap by 1.5 s, so only the fresh part counts and a
     *  word already heard at the seam is dropped by its text as well as its time: comparing the
     *  time alone used to throw away a fast word that began a fraction of a second later. */
    private absorb(heard: AsrWord[], base: number, freshOnly = true): void {
        for (const word of heard) {
            if (freshOnly && word.start >= HOP_SECONDS) continue;
            /* a word cut by the window's last edge is heard whole by the next window: keep the
               fragment out, otherwise «الرحيم» arrives as «الر» «ح» «يم» */
            if (freshOnly && word.end > WINDOW_SECONDS - 0.35) continue;
            /* and a word cut by the window's first edge was already heard whole by the window
               before it (never on the first window, which really does start at the beginning) */
            if (freshOnly && base > 0 && word.start < 0.25) continue;
            const start = base + word.start;
            const again = this.words.some(
                (known) => Math.abs(known.start - start) < 0.3 && normalise(known.text) === normalise(word.text),
            );
            if (again) continue;
            this.words.push({ ...word, start, end: base + word.end });
        }
        this.words.sort((a, b) => a.start - b.start);
    }

    private async run(samples: Float32Array): Promise<AsrWord[]> {
        if (!this.session) return [];
        const features = fbank(samples);
        const frames = features.length / FBANK_DIM;
        if (!frames) return [];
        const ort = await loadOrt();
        const x = new ort.Tensor('float32', features, [1, frames, FBANK_DIM]);
        const xl = new ort.Tensor('int64', BigInt64Array.from([BigInt(frames)]), [1]);
        const out = await this.session.run({ x, x_lens: xl });
        const logits = out.log_probs ?? Object.values(out)[0];
        const dims = logits.dims;
        return decode(logits.data, dims[1], dims[2]);
    }
}

/** Microphone → mono 16 kHz float samples, through a plain ScriptProcessor so it also runs in the
 *  Android WebView, which does not always have AudioWorklet. */
export async function startCapture(onAudio: (samples: Float32Array) => void): Promise<{ stop: () => void }> {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('لا يوجد صوت في المتصفح');
    const context = new Ctor({ sampleRate: SAMPLE_RATE });
    const source = context.createMediaStreamSource(stream);
    const node = context.createScriptProcessor(4096, 1, 1);
    const rate = context.sampleRate;
    node.onaudioprocess = (event) => {
        const input = event.inputBuffer.getChannelData(0);
        let samples: Float32Array;
        if (Math.abs(rate - SAMPLE_RATE) < 1) {
            samples = new Float32Array(input);
        } else {
            /* linear resample to 16 kHz: the model was trained at 16 kHz and nothing else will do */
            const ratio = rate / SAMPLE_RATE;
            const length = Math.floor(input.length / ratio);
            samples = new Float32Array(length);
            for (let index = 0; index < length; index += 1) {
                const at = index * ratio;
                const low = Math.floor(at);
                const high = Math.min(input.length - 1, low + 1);
                samples[index] = input[low] + (input[high] - input[low]) * (at - low);
            }
        }
        onAudio(samples);
    };
    source.connect(node);
    node.connect(context.destination);
    return {
        stop: () => {
            try {
                node.disconnect();
                source.disconnect();
                stream.getTracks().forEach((track) => track.stop());
                void context.close();
            } catch {
                /* already stopped */
            }
        },
    };
}

/** How much of the page the model has confirmed, word by word. */
export type PageWordState = 'ok' | 'wrong' | 'next' | 'pending';

/** Folds the two spellings of the same word together: the page writes the Uthmani form and the
 *  model writes the plain one (the divine name comes out «الهى» for «الله»), and a doubled letter
 *  on the page is a single letter for the model. */
export function fold(text: string): string {
    return normalise(text)
        .replace(/الله/g, 'اله')
        .replace(/الرحمن/g, 'الرحم')
        .replace(/(.)\1+/g, '$1');
}

/** Levenshtein distance: how many letters have to change for one word to become the other. */
function distance(a: string, b: string): number {
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let row = 1; row <= a.length; row += 1) {
        const current = [row];
        for (let column = 1; column <= b.length; column += 1) {
            const change = a[row - 1] === b[column - 1] ? 0 : 1;
            current[column] = Math.min(previous[column] + 1, current[column - 1] + 1, previous[column - 1] + change);
        }
        previous = current;
    }
    return previous[b.length];
}

/** Compares a heard word with a page word: the same word once both spellings are folded, or one
 *  or two letters away, which is what a listener hears differently on a short or long word. */
function close(heard: string, written: string): boolean {
    const a = fold(heard);
    const b = fold(written);
    if (!a || !b) return false;
    if (a === b) return true;
    const longest = Math.max(a.length, b.length);
    const allowed = longest <= 3 ? 0 : longest <= 5 ? 1 : 2;
    return distance(a, b) <= allowed;
}

/** Lays the timed words over the page's words in order: the page fills as the model confirms it. */
export function mapWords(pageWords: string[], heard: AsrWord[]): PageWordState[] {
    const states: PageWordState[] = pageWords.map(() => 'pending');
    let expected = 0;
    for (const word of heard) {
        if (expected >= pageWords.length) break;
        let matched = -1;
        for (let ahead = 0; ahead <= 3 && expected + ahead < pageWords.length; ahead += 1) {
            if (close(word.text, pageWords[expected + ahead])) {
                matched = expected + ahead;
                break;
            }
        }
        if (matched < 0) {
            states[expected] = 'wrong';
            expected += 1;
            continue;
        }
        for (let index = expected; index < matched; index += 1) states[index] = 'wrong';
        states[matched] = 'ok';
        expected = matched + 1;
    }
    const waiting = states.indexOf('pending');
    if (waiting >= 0) states[waiting] = 'next';
    return states;
}

export type LocalStatus = 'idle' | 'loading' | 'listening' | 'failed';

/** One on-device تسميع session: the model downloads once, then listens and hands back the words
 *  it recognised with their times. Nothing here touches the network after the first download. */
export function useLocalReciter() {
    const [status, setStatus] = React.useState<LocalStatus>('idle');
    const [progress, setProgress] = React.useState(0);
    const [error, setError] = React.useState<string | null>(null);
    const [heard, setHeard] = React.useState<AsrWord[]>([]);
    const recitation = React.useRef<Recitation | null>(null);
    const capture = React.useRef<{ stop: () => void } | null>(null);

    const stop = React.useCallback(async () => {
        capture.current?.stop();
        capture.current = null;
        const session = recitation.current;
        if (session) {
            try {
                setHeard([...(await session.finish())]);
            } catch {
                /* the words already shown stay */
            }
        }
        setStatus('idle');
    }, []);

    const start = React.useCallback(async () => {
        setStatus('loading');
        setError(null);
        setProgress(0);
        setHeard([]);
        try {
            const session = await loadRecognizer(({ loaded, total }) => setProgress(total ? Math.min(1, loaded / total) : 0));
            const engine = new Recitation(session);
            recitation.current = engine;
            capture.current = await startCapture((samples) => {
                void engine.push(samples).then((words) => setHeard([...words])).catch(() => undefined);
            });
            setStatus('listening');
        } catch (caught) {
            capture.current?.stop();
            capture.current = null;
            setStatus('failed');
            setError(caught instanceof Error && caught.message ? caught.message : 'تعذر تشغيل الموديل على الجهاز');
        }
    }, []);

    const reset = React.useCallback(() => {
        capture.current?.stop();
        capture.current = null;
        recitation.current = null;
        setHeard([]);
        setStatus('idle');
        setError(null);
        setProgress(0);
    }, []);

    React.useEffect(() => () => capture.current?.stop(), []);

    /* a switch for support: open the page with ?asrdebug to see the words the model heard */
    React.useEffect(() => {
        if (typeof window === 'undefined' || !window.location.search.includes('asrdebug')) return;
        (window as unknown as { __nasayemAsr?: unknown }).__nasayemAsr = { status, progress, error, heard };
    }, [status, progress, error, heard]);

    return { status, progress, error, heard, start, stop, reset };
}
