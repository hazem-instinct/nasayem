/** Quran recitation recognition on the device.
 *
 *  The model is `Abdou/quran-asr-tiny` (MIT): a 16M-parameter Conformer-CTC exported to ONNX,
 *  fed by the 80-bin log-mel features in ./fbank.ts. It writes the letters that were recited,
 *  with a time for every letter, so the page can colour word by word from the model's own
 *  timing instead of guessing from a growing transcript.
 *
 *  Everything here is plain fetch + WebAssembly: no worker threads, no SharedArrayBuffer,
 *  nothing that the Android WebView lacks. That is why the audio is fed in short windows. */

import { fbank, FBANK_DIM, FRAME_SECONDS } from './fbank';

export const ASR_MODEL_BYTES = 18850806;
export const ASR_TOKENS_BYTES = 180;

/** <blk> then the thirty letters the model writes. Space is carried inside the tokens as ▁. */
const TOKENS = [
    '<blk>', 'ء', 'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي', 'ى',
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
            ort.env.wasm.wasmPaths = ORT_WASM_DIR;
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
    private offset = 0;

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
                const base = (this.offset + this.consumed) / SAMPLE_RATE;
                for (const word of heard) {
                    const start = base + word.start;
                    if (this.words.some((known) => Math.abs(known.start - start) < 0.35)) continue;
                    this.words.push({ ...word, start, end: base + word.end });
                }
                this.words.sort((a, b) => a.start - b.start);
                this.consumed += hopFrames;
                this.offset = 0;
            }
            const keep = this.buffer.subarray(this.consumed);
            this.buffer = new Float32Array(keep);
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
            const base = this.consumed / SAMPLE_RATE;
            for (const word of heard) {
                const start = base + word.start;
                if (this.words.some((known) => Math.abs(known.start - start) < 0.35)) continue;
                this.words.push({ ...word, start, end: base + word.end });
            }
            this.words.sort((a, b) => a.start - b.start);
        }
        return this.words;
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
