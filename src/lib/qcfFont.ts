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

const started = new Map<number, Promise<boolean>>();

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
            const face = new FontFace(family, `url(${CDN}/p${page}.woff2)`, { display: 'block' });
            await face.load();
            document.fonts.add(face);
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
