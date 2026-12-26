/* صوت الكلمة الواحدة في وضع التسميع.
   مصدره ملفات الكلمة-كلمة بتاعة quran.com (wbw/SSS_AAA_WWW.mp3)، وكل كلمة ليها ملفها
   القصير (٤٠-٦٠ كيلو) فمش محتاجين ننزّل سورة كاملة عشان نسمّعه كلمة.
   الاستماع العادي لسه على everyayah زي ما هو — ده للتسميع بس. */

const API = 'https://api.quran.com/api/v4/verses/by_key';
const AUDIO_BASE = 'https://audio.qurancdn.com/';
const CACHE = 'deen-word-audio-v1';
const LIST_KEY = (s: number, a: number) => `deen.wbw.${s}:${a}`;

export type WordClip = { url: string };

const lists = new Map<string, WordClip[]>();

function readStored(s: number, a: number): WordClip[] | null {
    try {
        const raw = localStorage.getItem(LIST_KEY(s, a));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as WordClip[];
        return Array.isArray(parsed) && parsed.length ? parsed : null;
    } catch {
        return null;
    }
}

function writeStored(s: number, a: number, list: WordClip[]) {
    try {
        localStorage.setItem(LIST_KEY(s, a), JSON.stringify(list));
    } catch {
        /* التخزين ممتلئ أو مقفول: بنكمل من غير كاش */
    }
}

/** ملفات الكلمات للآية، بالترتيب نفسه اللي بنقارن بيه كلمات الآية. */
export async function verseWordClips(s: number, a: number): Promise<WordClip[] | null> {
    const key = `${s}:${a}`;
    const memory = lists.get(key);
    if (memory) return memory;
    const stored = readStored(s, a);
    if (stored) {
        lists.set(key, stored);
        return stored;
    }
    try {
        const res = await fetch(`${API}/${s}:${a}?words=true&word_fields=audio_url`, { cache: 'force-cache' });
        if (!res.ok) return null;
        const data = (await res.json()) as { verse?: { words?: { char_type_name?: string; audio_url?: string }[] } };
        const words = (data.verse?.words ?? []).filter((word) => word.char_type_name === 'word' && word.audio_url);
        if (!words.length) return null;
        const list = words.map((word) => ({ url: AUDIO_BASE + String(word.audio_url).replace(/^\//, '') }));
        lists.set(key, list);
        writeStored(s, a, list);
        return list;
    } catch {
        return null;
    }
}

async function clipBlob(url: string): Promise<Blob | null> {
    if (typeof caches !== 'undefined') {
        try {
            const store = await caches.open(CACHE);
            const hit = await store.match(url);
            if (hit) return await hit.blob();
            const res = await fetch(url, { cache: 'force-cache' });
            if (!res.ok) return null;
            const copy = res.clone();
            try {
                await store.put(url, copy);
            } catch {
                /* مساحة الكاش مش كفاية: بنشغّل من الشبكة برضه */
            }
            return await res.blob();
        } catch {
            return null;
        }
    }
    try {
        const res = await fetch(url);
        return res.ok ? await res.blob() : null;
    } catch {
        return null;
    }
}

let player: HTMLAudioElement | null = null;
let objectUrl: string | null = null;

export function stopWordAudio() {
    if (player) {
        try {
            player.pause();
        } catch {
            /* مفيش حاجة شغالة */
        }
        player = null;
    }
    if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = null;
    }
}

/** بيشغّل الكلمة لوحدها. بيرجّع false لو الملف مش متاح (الشبكة قاطعة والملف مش متنزّل). */
export async function playWordAudio(s: number, a: number, index: number): Promise<boolean> {
    const list = await verseWordClips(s, a);
    const clip = list?.[index];
    if (!clip) return false;
    const blob = await clipBlob(clip.url);
    if (!blob) return false;
    stopWordAudio();
    objectUrl = URL.createObjectURL(blob);
    const audio = new Audio(objectUrl);
    player = audio;
    try {
        await audio.play();
        return true;
    } catch {
        return false;
    }
}
