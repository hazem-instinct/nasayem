/** The morning and evening adhkar, read by a sheikh, kept on the device.
 *
 *  The files ship with the app, but they are not downloaded until the reader asks for one:
 *  a session is 13–29 MB and most people open the written text first. Once a session is
 *  stored it plays with no connection at all, and the reader can delete it again.
 *
 *  Source and licence for every track live in the manifest below and are shown on screen.
 */

export type AdhkarTrack = {
    id: string;
    sheikh: string;
    /** what the track covers, as the recording itself covers it */
    session: 'صباح' | 'مساء' | 'الصباح والمساء';
    title: string;
    file: string;
    /** the same file on the live site: the copy inside the APK may not carry it */
    remote: string;
    bytes: number;
    seconds: number;
    /** where the recording comes from, shown under the track */
    source: string;
    sourceUrl: string;
};

export const TRACKS: AdhkarTrack[] = [
    {
        id: 'alafasy-sabah',
        sheikh: 'مشاري راشد العفاسي',
        session: 'الصباح',
        title: 'أذكار الصباح — بصوت الشيخ مشاري راشد العفاسي',
        file: './assets/adhkar/alafasy-sabah.mp3',
        remote: 'https://hazem-instinct.github.io/nasayem/assets/adhkar/alafasy-sabah.mp3',
        bytes: 13797400,
        seconds: 1150,
        source: 'أرشيف الإنترنت (archive.org) — نسخة أذكار الصباح والمساء للشيخ مشاري العفاسي',
        sourceUrl: 'https://archive.org/details/adkar_sabah_masae_safar',
    },
    {
        id: 'alafasy-masaa',
        sheikh: 'مشاري راشد العفاسي',
        session: 'المساء',
        title: 'أذكار المساء — بصوت الشيخ مشاري راشد العفاسي',
        file: './assets/adhkar/alafasy-masaa.mp3',
        remote: 'https://hazem-instinct.github.io/nasayem/assets/adhkar/alafasy-masaa.mp3',
        bytes: 15589504,
        seconds: 1299,
        source: 'أرشيف الإنترنت (archive.org) — نسخة أذكار الصباح والمساء للشيخ مشاري العفاسي',
        sourceUrl: 'https://archive.org/details/adkar_sabah_masae_safar',
    },
    {
        id: 'abbad-sabah-masaa',
        sheikh: 'فارس عبّاد',
        session: 'الصباح والمساء',
        title: 'أذكار الصباح والمساء — بصوت الشيخ فارس عبّاد',
        file: './assets/adhkar/abbad-sabah-masaa.mp3',
        remote: 'https://hazem-instinct.github.io/nasayem/assets/adhkar/abbad-sabah-masaa.mp3',
        bytes: 29939192,
        seconds: 2495,
        source: 'أرشيف الإنترنت (archive.org) — أذكار الصباح والمساء بصوت الشيخ فارس عبّاد',
        sourceUrl: 'https://archive.org/details/20240229_20240229_0237',
    },
];

export const trackById = (id: string) => TRACKS.find((track) => track.id === id) ?? null;

/** Which sheikh the reader chose last: the written list follows his order. */
export type SheikhId = 'alafasy' | 'abbad';

export const SHEIKH_NAMES: Record<SheikhId, string> = {
    alafasy: 'مشاري راشد العفاسي',
    abbad: 'فارس عبّاد',
};

const SHEIKH_KEY = 'deen.adhkar.sheikh.v1';

export function sheikhOf(trackId: string): SheikhId {
    return trackId.startsWith('abbad') ? 'abbad' : 'alafasy';
}

export function readSheikh(): SheikhId {
    try {
        const raw = localStorage.getItem(SHEIKH_KEY);
        /* stored as JSON: the app's storage repair drops any deen.* key it cannot parse */
        return raw && JSON.parse(raw) === 'abbad' ? 'abbad' : 'alafasy';
    } catch {
        return 'alafasy';
    }
}

export function writeSheikh(id: SheikhId) {
    try {
        localStorage.setItem(SHEIKH_KEY, JSON.stringify(id));
    } catch {
        /* private mode: the list still follows the default */
    }
    emit();
}

const CACHE = 'deen-adhkar-audio-v1';

type State = { stored: boolean; progress: number; busy: boolean };
const listeners = new Set<() => void>();
const states = new Map<string, State>();
let started = false;

function emit() {
    for (const listener of listeners) listener();
}

export function subscribe(listener: () => void) {
    listeners.add(listener);
    if (!started) {
        started = true;
        void refresh();
    }
    return () => listeners.delete(listener);
}

function set(id: string, next: Partial<State>) {
    const now = states.get(id) ?? { stored: false, progress: 0, busy: false };
    states.set(id, { ...now, ...next });
    emit();
}

export function trackState(id: string): State {
    return states.get(id) ?? { stored: false, progress: 0, busy: false };
}

const hasCache = () => typeof caches !== 'undefined';

/** what is already on the device: one lookup per track, once per screen */
export async function refresh() {
    if (!hasCache()) return;
    try {
        const cache = await caches.open(CACHE);
        for (const track of TRACKS) {
            const hit = await cache.match(track.file);
            set(track.id, { stored: Boolean(hit), progress: hit ? 1 : 0 });
        }
    } catch {
        /* no cache store: the download button then simply re-fetches every time */
    }
}

export async function download(id: string) {
    const track = trackById(id);
    if (!track || trackState(id).busy) return;
    set(id, { busy: true, progress: 0 });
    try {
        /* inside the APK the site is served from the package's own assets, so a track the
           package does not carry is missing locally: take it from the live site instead */
        let response = await fetch(track.file);
        if (!response.ok) response = await fetch(track.remote);
        if (!response.ok) throw new Error('fetch');
        /* read it in chunks so the bar moves instead of freezing */
        const total = Number(response.headers.get('content-length') || track.bytes);
        const reader = response.body?.getReader();
        const chunks: Uint8Array[] = [];
        let read = 0;
        if (reader) {
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                if (value) {
                    chunks.push(value);
                    read += value.byteLength;
                    set(id, { progress: total > 0 ? Math.min(0.99, read / total) : 0 });
                }
            }
        }
        const body = new Blob(chunks as BlobPart[], { type: 'audio/mpeg' });
        if (hasCache()) {
            const cache = await caches.open(CACHE);
            await cache.put(track.file, new Response(body, { headers: { 'content-type': 'audio/mpeg', 'content-length': String(body.size) } }));
        }
        set(id, { stored: true, busy: false, progress: 1 });
    } catch {
        set(id, { busy: false, progress: 0 });
    }
}

export async function remove(id: string) {
    const track = trackById(id);
    if (!track || !hasCache()) return;
    try {
        const cache = await caches.open(CACHE);
        await cache.delete(track.file);
    } catch {
        /* nothing stored */
    }
    set(id, { stored: false, progress: 0, busy: false });
}

/** the stored copy as a blob URL, so playback needs no network */
export async function playableUrl(id: string): Promise<string | null> {
    const track = trackById(id);
    if (!track) return null;
    if (hasCache()) {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(track.file);
        if (hit) return URL.createObjectURL(await hit.blob());
    }
    return track.file;
}

/* ---------- where the reader stopped ---------- */
const POSITION_KEY = 'deen.adhkar.audio.position.v1';

export function readPositions(): Record<string, number> {
    try {
        const raw = localStorage.getItem(POSITION_KEY);
        return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
        return {};
    }
}

export function writePosition(id: string, seconds: number) {
    try {
        const all = readPositions();
        all[id] = Math.max(0, Math.round(seconds));
        localStorage.setItem(POSITION_KEY, JSON.stringify(all));
    } catch {
        /* storage full or blocked */
    }
}

/** "١٣٫٢ ميجا" — the size the reader is agreeing to before pressing download */
export function sizeLabel(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    const rounded = mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10;
    return `${String(rounded).replace('.', '٫').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])} ميجا`;
}

export function durationLabel(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = Math.round(seconds % 60);
    const digits = (n: number) => String(n).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
    return `${digits(m)}:${digits(s)}`;
}
