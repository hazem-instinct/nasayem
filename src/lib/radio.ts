/** بث إذاعة القرآن الكريم: مشغّل واحد على مستوى التطبيق، بيفضل شغال لو المستخدم
 *  خرج من الشاشة ورجع، وبيقف لو التطبيق اتقفل خالص. */
/* إذاعة القرآن الكريم من القاهرة + وصلة بديلة قرآنية لو الأولى وقعت.
   الوصلتين اتجربوا: بيرجعوا audio/mpeg وبيطلع منهم صوت فعلاً. */
const STREAMS = ['https://stream.radiojar.com/8s5u5tpdtwzuv', 'https://qurango.net/radio/tarateel'];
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
    audio?.pause();
    playing = false;
    notify();
}

export function radioSetVolume(next: number) {
    volume = Math.min(1, Math.max(0, next));
    if (audio) audio.volume = volume;
    notify();
}
