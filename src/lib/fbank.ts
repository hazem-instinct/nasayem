/** Kaldi-style 80-bin log-mel features, the input the Quran ASR model was trained on.
 *  Frame 25 ms, hop 10 ms, Povey window, pre-emphasis 0.97, mel from 20 Hz to Nyquist.
 *  Written here rather than pulled from a library so the same code runs in the browser and
 *  inside the Android WebView, with nothing native behind it. */

const SAMPLE_RATE = 16000;
const FRAME_LENGTH = 400; // 25 ms
const FRAME_SHIFT = 160; // 10 ms
const FFT_SIZE = 512;
const NUM_BINS = 80;
const LOW_FREQ = 20;
const PREEMPHASIS = 0.97;

const melOf = (hz: number) => 1127 * Math.log(1 + hz / 700);
const hzOf = (mel: number) => 700 * (Math.exp(mel / 1127) - 1);

/** Kaldi's triangular banks on the mel scale, built once for 16 kHz. */
function melBanks(): { start: number; weights: Float32Array }[] {
    const nyquist = SAMPLE_RATE / 2;
    const lowMel = melOf(LOW_FREQ);
    const highMel = melOf(nyquist);
    const points: number[] = [];
    for (let index = 0; index <= NUM_BINS + 1; index += 1) {
        const mel = lowMel + ((highMel - lowMel) * index) / (NUM_BINS + 1);
        // Kaldi snaps the edge frequencies to FFT bins, which is what the model saw in training
        const bin = Math.floor(((FFT_SIZE + 1) * hzOf(mel)) / SAMPLE_RATE);
        points.push(bin);
    }
    const banks: { start: number; weights: Float32Array }[] = [];
    for (let index = 0; index < NUM_BINS; index += 1) {
        const left = points[index];
        const centre = points[index + 1];
        const right = points[index + 2];
        const width = Math.max(1, right - left);
        const weights = new Float32Array(FFT_SIZE / 2 + 1);
        for (let bin = left; bin < right; bin += 1) {
            const rising = (bin - left) / Math.max(1, centre - left);
            const falling = (right - bin) / Math.max(1, right - centre);
            weights[bin] = Math.max(0, Math.min(rising, falling));
        }
        banks.push({ start: left, weights });
        void width;
    }
    return banks;
}

let banksCache: { start: number; weights: Float32Array }[] | null = null;
function banks() {
    if (!banksCache) banksCache = melBanks();
    return banksCache;
}

/** In-place iterative radix-2 FFT. */
function fft(re: Float32Array, im: Float32Array) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i += 1) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
            [re[i], re[j]] = [re[j], re[i]];
            [im[i], im[j]] = [im[j], im[i]];
        }
    }
    for (let len = 2; len <= n; len <<= 1) {
        const angle = (-2 * Math.PI) / len;
        const wRe = Math.cos(angle);
        const wIm = Math.sin(angle);
        for (let i = 0; i < n; i += len) {
            let curRe = 1;
            let curIm = 0;
            for (let k = 0; k < len / 2; k += 1) {
                const uRe = re[i + k];
                const uIm = im[i + k];
                const vRe = re[i + k + len / 2] * curRe - im[i + k + len / 2] * curIm;
                const vIm = re[i + k + len / 2] * curIm + im[i + k + len / 2] * curRe;
                re[i + k] = uRe + vRe;
                im[i + k] = uIm + vIm;
                re[i + k + len / 2] = uRe - vRe;
                im[i + k + len / 2] = uIm - vIm;
                const nextRe = curRe * wRe - curIm * wIm;
                curIm = curRe * wIm + curIm * wRe;
                curRe = nextRe;
            }
        }
    }
}

const window = (() => {
    const w = new Float32Array(FRAME_LENGTH);
    for (let n = 0; n < FRAME_LENGTH; n += 1) {
        w[n] = Math.pow(0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (FRAME_LENGTH - 1)), 0.85);
    }
    return w;
})();

/** [frames, 80] log-mel features for 16 kHz mono audio. */
export function fbank(samples: Float32Array): Float32Array {
    if (samples.length < FRAME_LENGTH) return new Float32Array(0);
    const frames = 1 + Math.floor((samples.length - FRAME_LENGTH) / FRAME_SHIFT);
    const out = new Float32Array(frames * NUM_BINS);
    const re = new Float32Array(FFT_SIZE);
    const im = new Float32Array(FFT_SIZE);
    const filter = banks();
    const epsilon = 1.19209290e-7;

    for (let frame = 0; frame < frames; frame += 1) {
        const offset = frame * FRAME_SHIFT;
        let mean = 0;
        for (let n = 0; n < FRAME_LENGTH; n += 1) mean += samples[offset + n];
        mean /= FRAME_LENGTH;
        re.fill(0);
        im.fill(0);
        for (let n = 0; n < FRAME_LENGTH; n += 1) {
            let value = samples[offset + n] - mean;
            if (n > 0) value -= PREEMPHASIS * (samples[offset + n - 1] - mean);
            else value -= PREEMPHASIS * value;
            re[n] = value * window[n];
        }
        fft(re, im);
        for (let bank = 0; bank < NUM_BINS; bank += 1) {
            const { start, weights } = filter[bank];
            let sum = 0;
            for (let bin = start; bin < weights.length; bin += 1) {
                const w = weights[bin];
                if (w === 0) continue;
                sum += w * (re[bin] * re[bin] + im[bin] * im[bin]);
            }
            out[frame * NUM_BINS + bank] = Math.log(Math.max(sum, epsilon));
        }
    }
    return out;
}

export const FBANK_DIM = NUM_BINS;
export const FRAME_SECONDS = FRAME_SHIFT / SAMPLE_RATE;
