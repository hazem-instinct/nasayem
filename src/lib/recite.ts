// Word-level recitation check.
//
// The browser turns speech into text, this module compares that text with the ayah word by
// word, and the screen marks what was said right, wrong or missed. It checks words only:
// it cannot hear tajweed, makharij or a letter pronounced in the wrong place.
import { useCallback, useEffect, useRef, useState } from 'react';

export type WordState = 'ok' | 'wrong' | 'missed';

export type WordMark = { text: string; state: WordState };

export type CheckResult = {
    marks: WordMark[];
    total: number;
    correct: number;
    wrong: number;
    missed: number;
    extra: string[];
    score: number;
    heard: string;
};

const DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08E1\u08E3-\u08FF\uFEFF]/g;
const PUNCTUATION = /[\u060C\u061B\u061F\u066B\u066C\u06D4.,!?؟؛:«»"'\u06DD\u06DE]/g;

/** Arabic as it is compared: no diacritics, one shape for alef, hamza, ta marbuta and alef maqsura. */
export function normalizeArabic(input: string): string {
    return input
        .replace(DIACRITICS, '')
        .replace(/\u0640/g, '')
        .replace(/[\u0622\u0623\u0625\u0627\u0671\u0672\u0673]/g, '\u0627')
        .replace(/\u0624/g, '\u0648')
        .replace(/[\u0626\u0649\u064A]/g, '\u064A')
        .replace(/\u0629/g, '\u0647')
        // a standalone hamza carries no sound of its own here, and the Uthmani text
        // writes some alef forms with one (ءامنوا) that a transcript never has
        .replace(/\u0621/g, '')
        .replace(/[\u06CC\u0649]/g, '\u064A')
        .replace(/[\u200B-\u200F\uFEFF]/g, '')
        .replace(PUNCTUATION, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}


/** Edit distance, stopping early once it passes `cap`. */
export function editDistance(a: string, b: string, cap = 3): number {
    if (a === b) return 0;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > cap) return cap + 1;
    let prev: number[] = [];
    for (let j = 0; j <= lb; j += 1) prev[j] = j;
    for (let i = 1; i <= la; i += 1) {
        const row: number[] = [i];
        let best = i;
        for (let j = 1; j <= lb; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
            if (row[j] < best) best = row[j];
        }
        if (best > cap) return cap + 1;
        prev = row;
    }
    return prev[lb];
}

/**
 * Whether two normalised words are the same word for the purpose of a recitation check.
 * Recognition writes a letter or two differently often enough that an exact match marks a
 * correct recitation wrong, so a near miss is accepted: one letter in a short word, two in
 * a long one. Anything further apart stays a different word.
 */
export function wordsMatch(a: string, b: string): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    // a different first letter is a different word: يعلمون and تعلمون are not a spelling slip
    if (a[0] !== b[0]) return false;
    const shortest = Math.min(a.length, b.length);
    if (shortest < 3) return false;
    const cap = shortest >= 8 ? 2 : 1;
    return editDistance(a, b, cap) <= cap;
}

type Token = { text: string; key: string };

/** Words of a text, each keeping the shape it is shown in and the shape it is compared in. */
export function tokenize(text: string): Token[] {
    return text
        .split(/\s+/)
        .map((word) => ({ text: word, key: normalizeArabic(word).replace(/\s+/g, '') }))
        .filter((word) => word.key.length > 0);
}

/**
 * Compares what was recited with the ayah. Words that line up in order are right; a word
 * said in place of an ayah word is wrong; an ayah word with nothing said in its place is
 * missed; anything said beyond the ayah is extra.
 */
export function checkRecitation(verse: string, transcript: string): CheckResult {
    const target = tokenize(verse);
    const said = tokenize(transcript);
    const n = target.length;
    const m = said.length;

    const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i -= 1) {
        for (let j = m - 1; j >= 0; j -= 1) {
            table[i][j] = wordsMatch(target[i].key, said[j].key) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
        }
    }

    const marks: WordMark[] = target.map((word) => ({ text: word.text, state: 'missed' as WordState }));
    const unmatchedVerse: number[] = [];
    const extra: Token[] = [];
    let i = 0;
    let j = 0;
    let correct = 0;
    while (i < n && j < m) {
        if (wordsMatch(target[i].key, said[j].key)) {
            marks[i].state = 'ok';
            correct += 1;
            i += 1;
            j += 1;
        } else if (table[i + 1][j] >= table[i][j + 1]) {
            unmatchedVerse.push(i);
            i += 1;
        } else {
            extra.push(said[j]);
            j += 1;
        }
    }
    while (i < n) {
        unmatchedVerse.push(i);
        i += 1;
    }
    while (j < m) {
        extra.push(said[j]);
        j += 1;
    }

    // A missed ayah word with a spoken word standing in its place was said wrong, not skipped.
    const spare = extra.splice(0, Math.min(extra.length, unmatchedVerse.length));
    unmatchedVerse.slice(0, spare.length).forEach((index) => {
        marks[index].state = 'wrong';
    });

    const wrong = marks.filter((mark) => mark.state === 'wrong').length;
    const missed = marks.filter((mark) => mark.state === 'missed').length;
    return {
        marks,
        total: n,
        correct,
        wrong,
        missed,
        extra: extra.map((word) => word.text),
        score: n === 0 ? 0 : Math.round((correct / n) * 100),
        heard: transcript.trim(),
    };
}

export type ReciteState =
    | { status: 'idle' }
    | { status: 'unsupported' }
    | { status: 'denied' }
    | { status: 'listening'; interim: string; heard: string }
    | { status: 'empty' }
    | { status: 'result'; result: CheckResult }
    | { status: 'failed'; message: string };

type Recognition = {
    lang: string;
    continuous: boolean;
    interimResults: boolean;
    maxAlternatives: number;
    start: () => void;
    stop: () => void;
    abort: () => void;
    onresult: ((event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
    onerror: ((event: { error: string }) => void) | null;
    onend: (() => void) | null;
};

function recognitionCtor(): (new () => Recognition) | null {
    if (typeof window === 'undefined') return null;
    const scope = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    return scope.SpeechRecognition || scope.webkitSpeechRecognition || null;
}

export function speechSupported(): boolean {
    return recognitionCtor() !== null || speechBridge() !== null;
}

/** The app's own recognizer, when it ships one: the APK's WebView has no SpeechRecognition, so
 *  the native side speaks through this instead. Same shape on both paths, one session. */
type SpeechBridge = {
    available?: () => 'local' | 'network' | 'none';
    start: (lang: string) => void;
    stop: () => void;
    cancel?: () => void;
};

export function speechBridge(): SpeechBridge | null {
    if (typeof window === 'undefined') return null;
    const scope = window as unknown as { NasayemSpeech?: SpeechBridge };
    const bridge = scope.NasayemSpeech;
    return bridge && typeof bridge.start === 'function' ? bridge : null;
}

export type BridgeDetail = { type?: 'partial' | 'final' | 'error' | 'stopped'; text?: string; code?: string; message?: string };

/* The session ends when the reader presses «وقف» and at no other time: the recogniser's own
   pauses, restarts and network hiccups are answered with a silent retry, not with an ending. */
const RETRY_LIMIT = 400;
/* how long a run of failures is answered silently before the reader is told what is missing */
const GIVE_UP_MS = 90_000;
const RETRY_DELAY_MS = 350;
const NO_NET_MESSAGE = 'التسميع محتاج نت عشان يسمعك. الجلسة لسه مفتوحة — أول ما النت يرجع بيكمّل من نفس الكلمة.';
/* تسميع صفحة كاملة: الجلسة تفضل شغالة لحد ما يقف بنفسه أو يخلص الصفحة */

/** Records one attempt through the browser's speech recognition and checks it against the ayah. */
export function useRecitation(verse: string) {
    const [state, setState] = useState<ReciteState>({ status: 'idle' });
    const recognition = useRef<Recognition | null>(null);
    const heard = useRef('');
    const timer = useRef<number | null>(null);
    const verseRef = useRef(verse);
    verseRef.current = verse;

    const stopped = useRef(false);
    const tries = useRef(0);
    const failedSince = useRef<number | null>(null);

    const clearTimer = () => {
        if (timer.current !== null) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
    };

    const finish = useCallback((text: string) => {
        clearTimer();
        const clean = text.trim();
        if (!clean) {
            setState({ status: 'empty' });
            return;
        }
        setState({ status: 'result', result: checkRecitation(verseRef.current, clean) });
    }, []);

    const stop = useCallback(() => {
        stopped.current = true;
        clearTimer();
        try {
            recognition.current?.stop();
        } catch {
            finish(heard.current);
        }
    }, [finish]);

    useEffect(
        () => () => {
            clearTimer();
            bridgeEvents.current?.();
            bridgeEvents.current = null;
            try {
                recognition.current?.abort();
            } catch {
                /* already gone */
            }
        },
        [],
    );

    // a new ayah is a new attempt
    useEffect(() => {
        setState({ status: 'idle' });
    }, [verse]);

    const start = useCallback(() => {
        const Ctor = recognitionCtor();
        if (!Ctor) {
            setState({ status: 'unsupported' });
            return;
        }
        heard.current = '';
        stopped.current = false;
        const next = new Ctor();
        next.lang = 'ar-EG';
        next.continuous = true;
        next.interimResults = true;
        next.maxAlternatives = 1;
        let closed = false;
        const close = (text: string) => {
            if (closed) return;
            closed = true;
            finish(text);
        };
        next.onresult = (event) => {
            tries.current = 0;
            failedSince.current = null;
            let interim = '';
            for (let index = event.resultIndex; index < event.results.length; index += 1) {
                const result = event.results[index];
                const text = result[0]?.transcript ?? '';
                if (result.isFinal) heard.current = `${heard.current} ${text}`;
                else interim = `${interim} ${text}`;
            }
            interimRef.current = interim.trim();
            setState({ status: 'listening', interim: interim.trim(), heard: heard.current.trim() });
        };
        next.onerror = (event) => {
            const code = event.error;
            if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
                closed = true;
                clearTimer();
                setState({ status: 'denied' });
                return;
            }
            if (code === 'no-speech') {
                /* a breath is not the end of the ayah: the session is opened again below */
                return;
            }
            if (code === 'aborted') {
                close(heard.current);
                return;
            }
            reopen();
        };
        next.onend = () => {
            if (stopped.current) {
                close(heard.current);
                return;
            }
            /* the browser's recognizer ends on silence; the attempt continues where it stopped */
            reopen();
        };
        /* the same silent reopen as the page session: no «try again», no lost words */
        function reopen() {
            if (stopped.current || closed) return;
            tries.current += 1;
            if (tries.current === 1) failedSince.current = Date.now();
            if (tries.current > RETRY_LIMIT || (failedSince.current && Date.now() - failedSince.current > GIVE_UP_MS)) {
                closed = true;
                clearTimer();
                setState({ status: 'failed', message: NO_NET_MESSAGE });
                return;
            }
            window.setTimeout(() => {
                if (stopped.current || closed) return;
                try {
                    next.start();
                    setState({ status: 'listening', interim: interimRef.current, heard: heard.current.trim() });
                } catch {
                    reopen();
                }
            }, RETRY_DELAY_MS);
        }
        recognition.current = next;
        try {
            next.start();
            setState({ status: 'listening', interim: '', heard: '' });
            clearTimer();
            tries.current = 0;
        } catch {
            setState({ status: 'failed', message: 'مقدرتش أبدأ التعرف على الكلام. جرّب تاني.' });
        }
    }, [finish, stop]);

    return { state, start, stop };
}

export type ListenState =
    | { status: 'idle' }
    | { status: 'listening'; interim: string; heard: string }
    | { status: 'denied' }
    | { status: 'failed'; message: string }
    | { status: 'heard'; transcript: string }
    | { status: 'empty' };

/** One listening session, with the transcript handed back rather than compared. */
export function useListen() {
    const [state, setState] = useState<ListenState>({ status: 'idle' });
    const recognition = useRef<Recognition | null>(null);
    const heard = useRef('');
    const interimRef = useRef('');
    const stopped = useRef(false);
    const bridgeEvents = useRef<null | (() => void)>(null);
    const timer = useRef<number | null>(null);
    /* how many silent restarts in a row without a single word heard, and since when */
    const tries = useRef(0);
    const failedSince = useRef<number | null>(null);

    const clearTimer = () => {
        if (timer.current !== null) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
    };

    /** everything said so far: the finals plus whatever the last partial added, without repeating it */
    const fullText = () => {
        const base = heard.current.trim();
        const tail = interimRef.current.trim();
        if (!tail) return base;
        if (!base) return tail;
        return tail.startsWith(base) ? tail : `${base} ${tail}`.trim();
    };

    const stop = useCallback(() => {
        stopped.current = true;
        clearTimer();
        const text = fullText();
        const bridge = speechBridge();
        if (bridge && bridgeEvents.current) {
            const detach = bridgeEvents.current;
            try {
                bridge.stop();
            } catch {
                /* the native side is already gone */
            }
            /* the native side answers with «stopped»; if it never does, the session still ends */
            window.setTimeout(() => {
                if (!bridgeEvents.current) return;
                detach();
                setState(text ? { status: 'heard', transcript: text } : { status: 'empty' });
            }, 1500);
            return;
        }
        try {
            recognition.current?.stop();
        } catch {
            setState(text ? { status: 'heard', transcript: text } : { status: 'empty' });
        }
    }, []);

    useEffect(
        () => () => {
            clearTimer();
            try {
                recognition.current?.abort();
            } catch {
                /* already gone */
            }
        },
        [],
    );

    const start = useCallback(() => {
        stopped.current = false;
        heard.current = '';
        interimRef.current = '';
        const bridge = speechBridge();
        if (bridge) {
            const availability = bridge.available?.() ?? 'network';
            if (availability === 'none') {
                setState({ status: 'failed', message: 'التسميع محتاج تطبيق Google على التليفون. نزّله من بلاي ستور وارجع جرّب.' });
                return;
            }
            function onEvent(event: Event) {
                const detail = ((event as CustomEvent).detail ?? {}) as BridgeDetail;
                const type = detail.type;
                if (type === 'partial') {
                    /* a partial may rewrite words already said, so it replaces the last one and the
                       page is matched again from its first word. It usually repeats the finals, and
                       that repeated part is cut so the matcher never sees the same words twice. */
                    const text = String(detail.text ?? '').trim();
                    const base = heard.current.trim();
                    tries.current = 0;
                    failedSince.current = null;
                    interimRef.current = text;
                    const tail = base && text.startsWith(base) ? text.slice(base.length).trim() : text;
                    setState({ status: 'listening', interim: tail, heard: base });
                    return;
                }
                if (type === 'final') {
                    tries.current = 0;
                    failedSince.current = null;
                    const text = String(detail.text ?? '').trim();
                    interimRef.current = '';
                    const before = heard.current.trim();
                    heard.current = text && text.startsWith(before) ? text : `${before} ${text}`.trim();
                    setState({ status: 'listening', interim: '', heard: heard.current.trim() });
                    return;
                }
                if (type === 'error') {
                    const code = String(detail.code ?? '');
                    if (code === 'not-allowed' || code === 'denied' || code === 'audio-capture' || code === 'permission') {
                        detach();
                        clearTimer();
                        setState({ status: 'denied' });
                        return;
                    }
                    /* every other code — silence, timeout, busy, a dropped connection — is answered
                       by opening the session again, never by ending the recitation */
                    restart();
                    return;
                }
                if (type === 'stopped') {
                    /* the device's recognizer closes its own session when the reader takes a
                       breath or goes quiet for a moment. That is not the end of the recitation:
                       open a new session and keep every word already heard. */
                    if (!stopped.current) {
                        restart();
                        return;
                    }
                    detach();
                    clearTimer();
                    const text = fullText();
                    interimRef.current = '';
                    setState(text ? { status: 'heard', transcript: text } : { status: 'empty' });
                }
            }
            function detach() {
                window.removeEventListener('nasayem-speech', onEvent);
                bridgeEvents.current = null;
            }
            /* a short pause so the native side has finished closing the last session before it
               is asked for a new one; the wait never ends the recitation on its own */
            function restart() {
                if (stopped.current || !bridgeEvents.current) return;
                tries.current += 1;
                if (tries.current === 1) failedSince.current = Date.now();
                if (tries.current > RETRY_LIMIT || (failedSince.current && Date.now() - failedSince.current > GIVE_UP_MS)) {
                    detach();
                    clearTimer();
                    setState({ status: 'failed', message: NO_NET_MESSAGE });
                    return;
                }
                window.setTimeout(() => {
                    if (stopped.current || !bridgeEvents.current) return;
                    try {
                        bridge.start('ar-EG');
                        setState({ status: 'listening', interim: interimRef.current, heard: heard.current.trim() });
                    } catch {
                        /* the device refused to reopen it yet: try again a moment later */
                        restart();
                    }
                }, 150);
            }
            bridgeEvents.current = detach;
            window.addEventListener('nasayem-speech', onEvent);
            try {
                bridge.start('ar-EG');
                setState({ status: 'listening', interim: '', heard: '' });
                clearTimer();
                tries.current = 0;
            } catch {
                detach();
                setState({ status: 'failed', message: 'مقدرتش أبدأ التسميع على الجهاز ده. جرّب تاني.' });
            }
            return;
        }
        const Ctor = recognitionCtor();
        if (!Ctor) {
            setState({ status: 'failed', message: 'المتصفح ده مش بيدعم تحويل الكلام لنص، فالتصحيح مش متاح عليه.' });
            return;
        }
        const next = new Ctor();
        next.lang = 'ar-EG';
        next.continuous = true;
        next.interimResults = true;
        next.maxAlternatives = 1;
        let closed = false;
        const close = (text: string) => {
            if (closed) return;
            closed = true;
            clearTimer();
            const clean = text.trim();
            setState(clean ? { status: 'heard', transcript: clean } : { status: 'empty' });
        };
        next.onresult = (event) => {
            tries.current = 0;
            failedSince.current = null;
            let interim = '';
            for (let index = event.resultIndex; index < event.results.length; index += 1) {
                const result = event.results[index];
                const text = result[0]?.transcript ?? '';
                if (result.isFinal) heard.current = `${heard.current} ${text}`;
                else interim = `${interim} ${text}`;
            }
            setState({ status: 'listening', interim: interim.trim(), heard: heard.current.trim() });
        };
        next.onerror = (event) => {
            const code = event.error;
            if (code === 'not-allowed' || code === 'service-not-allowed' || code === 'audio-capture') {
                closed = true;
                clearTimer();
                setState({ status: 'denied' });
                return;
            }
            if (code === 'no-speech') {
                /* silence is not the end: the page session keeps listening */
                return;
            }
            if (code === 'aborted') {
                close(heard.current);
                return;
            }
            /* any other code is a hiccup, not an ending: open the session again */
            reopen();
        };
        next.onend = () => {
            if (stopped.current) {
                close(heard.current);
                return;
            }
            /* the service stops on its own after a pause; the session picks it up again so a whole
               page can be recited without the screen falling out of تسميع */
            reopen();
        };
        /* silent reopen with a budget: the reader never sees a «try again» button */
        function reopen() {
            if (stopped.current || closed) return;
            tries.current += 1;
            if (tries.current === 1) failedSince.current = Date.now();
            if (tries.current > RETRY_LIMIT || (failedSince.current && Date.now() - failedSince.current > GIVE_UP_MS)) {
                closed = true;
                clearTimer();
                setState({ status: 'failed', message: NO_NET_MESSAGE });
                return;
            }
            window.setTimeout(() => {
                if (stopped.current || closed) return;
                try {
                    next.start();
                } catch {
                    reopen();
                }
            }, RETRY_DELAY_MS);
        }
        recognition.current = next;
        try {
            next.start();
            setState({ status: 'listening', interim: '', heard: '' });
            clearTimer();
            tries.current = 0;
        } catch {
            setState({ status: 'failed', message: 'مقدرتش أبدأ التعرف على الكلام. جرّب تاني.' });
        }
    }, [stop]);

    return { state, start, stop };
}

/** The microphone's own loudness, for the bar under the page: real levels from the audio the
 *  phone is hearing, not an animation standing in for them. */
export function useMicLevel(active: boolean, bands = 9) {
    const [bars, setBars] = useState<number[]>(() => new Array(bands).fill(0));
    const [level, setLevel] = useState(0);

    useEffect(() => {
        if (!active) {
            setBars(new Array(bands).fill(0));
            setLevel(0);
            return;
        }
        let stream: MediaStream | null = null;
        let context: AudioContext | null = null;
        let frame = 0;
        let closed = false;
        const flat = () => new Array(bands).fill(0);

        const run = async () => {
            try {
                if (!navigator.mediaDevices?.getUserMedia) return;
                stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                if (closed) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }
                const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
                if (!Ctor) return;
                context = new Ctor();
                const source = context.createMediaStreamSource(stream);
                const analyser = context.createAnalyser();
                analyser.fftSize = 512;
                analyser.smoothingTimeConstant = 0.72;
                source.connect(analyser);
                const wave = new Uint8Array(analyser.fftSize);
                const spectrum = new Uint8Array(analyser.frequencyBinCount);
                let smooth = 0;
                const tick = () => {
                    if (closed) return;
                    analyser.getByteTimeDomainData(wave);
                    let peak = 0;
                    for (let index = 0; index < wave.length; index += 1) {
                        const value = Math.abs(wave[index] - 128) / 128;
                        if (value > peak) peak = value;
                    }
                    smooth = smooth * 0.7 + peak * 0.3;
                    setLevel(smooth);
                    analyser.getByteFrequencyData(spectrum);
                    const next: number[] = [];
                    const step = Math.floor(spectrum.length / bands) || 1;
                    for (let band = 0; band < bands; band += 1) {
                        let sum = 0;
                        for (let index = 0; index < step; index += 1) sum += spectrum[band * step + index] ?? 0;
                        next.push(Math.min(1, sum / step / 180));
                    }
                    setBars(next);
                    frame = window.requestAnimationFrame(tick);
                };
                tick();
            } catch {
                /* no meter: the bar still works, it just does not move */
            }
        };
        void run();

        return () => {
            closed = true;
            window.cancelAnimationFrame(frame);
            stream?.getTracks().forEach((track) => track.stop());
            void context?.close().catch(() => undefined);
        };
    }, [active, bands]);

    return { level, bars };
}
