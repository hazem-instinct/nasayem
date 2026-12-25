/** Correcting a recitation has two engines. Ours records the take and has it transcribed by our own
 *  worker, which keeps going through a breath, a pause, or a noise. Android's own recogniser is the
 *  other one: it ends its session the moment he stops talking, which is exactly what made the
 *  in-app hifz feel like talking into the browser's microphone. So our recorder goes first, and the
 *  device recogniser is only the last resort when recording is not possible, or when the recording
 *  came back with nothing at all. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { checkRecitation, useRecitation, type ReciteState } from './recite';
import { useAudioListen } from './reciteAudio';

function canRecord(): boolean {
    try {
        return (
            typeof window !== 'undefined' &&
            typeof window.MediaRecorder !== 'undefined' &&
            !!navigator.mediaDevices &&
            typeof navigator.mediaDevices.getUserMedia === 'function'
        );
    } catch {
        return false;
    }
}

export function useRecitationAny(verse: string) {
    const recorded = useAudioListen();
    const spoken = useRecitation(verse);
    const possible = canRecord();
    const [state, setState] = useState<ReciteState>({ status: 'idle' });
    const verseRef = useRef(verse);
    verseRef.current = verse;
    /* once a take ends, the recorder's own state must not paint over the result we show */
    const finished = useRef(false);

    useEffect(() => {
        if (!possible || finished.current) return;
        const now = recorded.state;
        if (now.status === 'listening') {
            setState({ status: 'listening', interim: '', heard: now.heard });
            return;
        }
        if (now.status === 'heard') {
            finished.current = true;
            const text = now.transcript.trim();
            setState(text ? { status: 'result', result: checkRecitation(verseRef.current, text) } : { status: 'empty' });
            return;
        }
        if (now.status === 'empty') {
            /* the worker heard nothing: fall back to the device recogniser instead of telling him
               his recitation was empty */
            finished.current = true;
            spoken.start();
            return;
        }
        if (now.status === 'denied') setState({ status: 'denied' });
        else if (now.status === 'failed') setState({ status: 'failed', message: now.message });
    }, [recorded.state, possible, spoken]);

    /* without a recorder there is nothing but the device recogniser */
    useEffect(() => {
        if (!possible) setState(spoken.state);
    }, [spoken.state, possible]);

    const start = useCallback(() => {
        if (!possible) {
            spoken.start();
            return;
        }
        finished.current = false;
        setState({ status: 'listening', interim: '', heard: '' });
        recorded.start();
    }, [possible, recorded, spoken]);

    const stop = useCallback(() => {
        if (!possible) {
            spoken.stop();
            return;
        }
        recorded.stop();
    }, [possible, recorded, spoken]);

    return { state, start, stop };
}
