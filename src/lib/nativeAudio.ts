/** الصوت في تطبيق أندرويد: بيتشغّل من service نيتف عشان يفضل شغال في الخلفية
 *  (إشعار + شاشة قفل + AudioFocus). في المتصفح بنرجع لمشغل الصفحة العادي. */

type NativeBridge = {
    audioPlay?: (url: string, title: string, subtitle: string) => void;
    audioToggle?: () => void;
    audioStop?: () => void;
    audioState?: () => string;
};

export type AudioState = { playing: boolean; title: string; subtitle: string; url: string };

function bridge(): NativeBridge | null {
    if (typeof window === 'undefined') return null;
    const native = (window as unknown as { NasayemAndroid?: NativeBridge }).NasayemAndroid;
    return native && typeof native.audioPlay === 'function' ? native : null;
}

export function hasNativeAudio() {
    return bridge() !== null;
}

export function nativePlay(url: string, title: string, subtitle: string) {
    bridge()?.audioPlay?.(url, title, subtitle);
}

export function nativeToggle() {
    bridge()?.audioToggle?.();
}

export function nativeStop() {
    bridge()?.audioStop?.();
}

export function nativeState(): AudioState | null {
    const raw = bridge()?.audioState?.();
    if (!raw) return null;
    try {
        return JSON.parse(raw) as AudioState;
    } catch {
        return null;
    }
}

/** الـservice بيبعت الحالة للصفحة عن طريق الدالة دي */
export function listenNativeState(listener: (state: AudioState) => void) {
    if (typeof window === 'undefined') return () => undefined;
    const host = window as unknown as { __nasayemAudio?: (state: AudioState) => void };
    host.__nasayemAudio = listener;
    return () => {
        if (host.__nasayemAudio === listener) delete host.__nasayemAudio;
    };
}
