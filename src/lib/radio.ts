/** بث إذاعة القرآن الكريم: مشغّل واحد على مستوى التطبيق، بيفضل شغال لو المستخدم
 *  خرج من الشاشة ورجع، وبيقف لو التطبيق اتقفل خالص. */
/* إذاعة القرآن الكريم من القاهرة + وصلة بديلة قرآنية لو الأولى وقعت.
   الوصلتين اتجربوا: بيرجعوا audio/mpeg وبيطلع منهم صوت فعلاً. */
import { hasNativeAudio, listenNativeState, nativePlay, nativeState, nativeStop } from './nativeAudio';

/* الوصلة بقت من عندنا على https: السيرفر الأصلي بيبعت على http، والموبايل بيرفض
   يشغّل http جوه صفحة https، فالصوت ما كانش بيوصل خالص. الـworker بيمرّره زي ما هو. */
const STREAMS = [
    'https://nasayem-ask.hazem-nasayem.workers.dev/?mode=radio&s=1',
    'https://nasayem-ask.hazem-nasayem.workers.dev/?mode=radio&s=2',
];
const RADIO_TITLE = 'إذاعة القرآن الكريم من القاهرة';
const RADIO_SUBTITLE = 'بث مباشر';
let streamIndex = 0;
const STREAM = STREAMS[0];

let audio: HTMLAudioElement | null = null;
let playing = false;
let volume = 1;
let failed = false;
const listeners = new Set<() => void>();

function notify() {
    listeners.forEach((listener) => listener());
}

export function radioStatus() {
    return { playing, failed, volume, url: STREAMS[streamIndex], primary: STREAM };
}

export function subscribeRadio(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

function ensure() {
    if (audio) return audio;
    audio = new Audio(STREAMS[streamIndex]);
    audio.preload = 'none';
    audio.volume = volume;
    audio.addEventListener('error', () => {
        /* الوصلة وقعت: بنجرّب البديل مرة واحدة قبل ما نقول إن البث مش شغال */
        if (streamIndex < STREAMS.length - 1) {
            streamIndex += 1;
            audio!.src = STREAMS[streamIndex];
            audio!.load();
            audio!.play().catch(() => {
                playing = false;
                failed = true;
                notify();
            });
            return;
        }
        playing = false;
        failed = true;
        notify();
    });
    audio.addEventListener('playing', () => {
        playing = true;
        failed = false;
        notify();
    });
    audio.addEventListener('pause', () => {
        playing = false;
        notify();
    });
    return audio;
}

export async function radioPlay() {
    /* في تطبيق أندرويد الصوت بيتشغّل من service نيتف، فيفضل شغال في الخلفية */
    if (hasNativeAudio()) {
        nativePlay(STREAMS[0], RADIO_TITLE, RADIO_SUBTITLE);
        playing = true;
        failed = false;
        notify();
        return;
    }
    const element = ensure();
    failed = false;
    try {
        await element.play();
        playing = true;
    } catch {
        playing = false;
        failed = true;
    }
    notify();
}

export function radioStop() {
    if (hasNativeAudio()) {
        nativeStop();
        playing = false;
        notify();
        return;
    }
    audio?.pause();
    playing = false;
    notify();
}

/* حالة الصوت من الـservice النيتف بترجع هنا */
listenNativeState((state) => {
    if (state.url && STREAMS.indexOf(state.url) >= 0) {
        playing = !!state.playing;
        notify();
    }
});

export function radioSetVolume(next: number) {
    volume = Math.min(1, Math.max(0, next));
    if (audio) audio.volume = volume;
    notify();
}
