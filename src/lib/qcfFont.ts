/* The Madinah mushaf's page fonts (QPC V2, King Fahd Complex): one font for each of the 604
 * pages, where every glyph is a whole word drawn by the calligrapher. The page text is not
 * Unicode, so the reader keeps the Unicode text for search, tafsir, hifz and audio, and draws
 * the page from the glyph codes in src/data/quranCodes.json with this font.
 *
 * The fonts are not bundled: each page fetches its own font (~140 KB) the first time it is
 * opened, the browser and the service worker keep it, and the two neighbouring pages are fetched
 * in the background so turning the page is instant. Source: Quran.com CDN, package recorded in
 * QCF-SOURCE.txt.
 */
const CDN = 'https://static.qurancdn.com/fonts/quran/hafs/v2/woff2';
/* لو خطوط الصفحات متحزمة مع التطبيق (نسخة الـAPK) بنقراها من جوه التطبيق،
   ومانحتاجش نت خالص. ملف index.json هو اللي بيقول لنا إنها موجودة. */
const LOCAL_DIR = './assets/mushaf-fonts';
let localKnown: boolean | null = null;
async function localFontsAvailable(): Promise<boolean> {
    if (localKnown !== null) return localKnown;
    try {
        const res = await fetch(`${LOCAL_DIR}/index.json`, { cache: 'force-cache' });
        localKnown = res.ok;
    } catch {
        localKnown = false;
    }
    return localKnown;
}
import QURAN_CODES_RAW from '../data/quranCodes.json';
const QURAN_CODES = QURAN_CODES_RAW as unknown as string[][][];

const started = new Map<number, Promise<boolean>>();

/** True when the loaded face actually draws the glyph codes this page is made of. */
function coversPage(family: string, page: number): boolean {
    try {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) return true;
        const codes = QURAN_CODES[page - 1]?.flat?.().map((word) => word[0]).filter(Boolean) ?? [];
        const probe = codes.find((code) => typeof code === 'string' && code.length > 0);
        if (!probe) return true;
        const measure = (text: string, font: string) => {
            context.font = font;
            return context.measureText(text).width;
        };
        const drawn = measure(probe, `40px "${family}"`);
        const notdef = measure('\uFFFF', `40px "${family}"`);
        const reference = measure(probe, '40px serif');
        return Math.abs(drawn - notdef) > 0.5 || Math.abs(drawn - reference) > 0.5;
    } catch {
        return true;
    }
}

export const qcfFamily = (page: number) => `QCF-P${page}`;

export function ensureQcfFont(page: number): Promise<boolean> {
    if (!Number.isFinite(page) || page < 1 || page > 604) return Promise.resolve(false);
    const hit = started.get(page);
    if (hit) return hit;
    const family = qcfFamily(page);
    const run = (async () => {
        try {
            /* document.fonts.check() answers true for a family it has never heard of, so the
               face is always built and loaded once, and only a loaded face counts */
            const local = await localFontsAvailable();
            const src = local ? `${LOCAL_DIR}/p${page}.woff2` : `${CDN}/p${page}.woff2`;
            const face = new FontFace(family, `url(${src})`, { display: 'block' });
            await face.load();
            document.fonts.add(face);
            /* a face can load and still draw nothing for this page's own codes (a wrong or empty
               file, or a cache that kept an error page). The page text is glyph codes, so that
               would show as boxes: measure one of the page's codes against a code the font cannot
               have, and only trust the face when the two widths differ. */
            if (!coversPage(family, page)) {
                started.delete(page);
                return false;
            }
            return true;
        } catch {
            started.delete(page);
            return false;
        }
    })();
    started.set(page, run);
    return run;
}

/** Fetches the pages either side of this one, so turning a page never waits. */
export function prefetchQcfFonts(page: number) {
    [page - 1, page + 1].forEach((p) => {
        if (p >= 1 && p <= 604) void ensureQcfFont(p);
    });
}
