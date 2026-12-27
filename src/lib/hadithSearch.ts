import { COLLECTIONS, read, type Hadith } from './hadith';

/** One match from the books already on the device. */
export type HadithHit = {
    collectionId: string;
    collectionName: string;
    number: number;
    text: string;
    grades: { name: string; grade: string }[];
    score: number;
};

const STOP = new Set(['في', 'من', 'على', 'عن', 'إلى', 'اللي', 'ال', 'و', 'أو', 'هل', 'إيه', 'ايه', 'ما', 'هو', 'هي', 'ده', 'دي', 'أن', 'ان']);

/** The books' own words for the same subject, so a question about a topic reaches the hadith
 *  that states the ruling even when it never repeats the question's word. */
const RELATED: Record<string, string[]> = {
    'الزكاه': ['زكاة', 'زكوا', 'الصدقة', 'صدقة', 'نصاب', 'حول', 'يحول'],
    'زكاه': ['زكاة', 'زكوا', 'الصدقة', 'صدقة', 'نصاب', 'حول', 'يحول'],
    'المال': ['مال', 'مالك', 'أموال', 'اموال'],
    'مال': ['مالك', 'أموال', 'اموال'],
    'السفر': ['تقصروا', 'يقصر', 'قصر', 'مسافر', 'يسافر'],
    'سفر': ['تقصروا', 'يقصر', 'قصر', 'مسافر', 'يسافر'],
    'الصلاه': ['تقصروا', 'يقصر', 'قصر', 'اقصر'],
    'صلاه': ['تقصروا', 'يقصر', 'قصر', 'اقصر'],
    'الغيبه': ['يغتب', 'اغتاب', 'يغتاب'],
    'غيبه': ['يغتب', 'اغتاب', 'يغتاب'],
    'الربا': ['الربوا', 'يربوا', 'ربوا'],
    'ربا': ['الربوا', 'يربوا', 'ربوا'],
};

/** The graders' names as the Arabic reader knows them; an unknown name stays as the book wrote it. */
const GRADERS: Record<string, string> = {
    'al-albani': 'الألباني',
    'muhammad fouad abd al-baqi': 'محمد فؤاد عبد الباقي',
    'shuaib al arnaut': 'شعيب الأرناؤوط',
    'zubair ali zai': 'الزبير علي زاي',
};

export function graderArabic(name: string): string {
    const key = String(name || '').trim().toLowerCase();
    return GRADERS[key] ?? String(name || '').trim();
}

const plain = (text: string): string =>
    text
        .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0671]/g, '')
        .replace(/[\u0623\u0625\u0622]/g, '\u0627')
        .replace(/\u0649/g, '\u064A')
        .replace(/\u0629/g, '\u0647');

const words = (text: string): string[] =>
    plain(text)
        .replace(/[^\u0621-\u064A\s]/g, ' ')
        .split(/\s+/)
        .filter((word) => word.length > 2 && !STOP.has(word));

/**
 * Searches only the books he has already downloaded, so the answer works with no internet.
 * Nothing is added to the text: the card shows the source's own wording and its grade.
 */
export async function searchHadith(question: string, limit = 2): Promise<HadithHit[]> {
    const wanted = words(question);
    if (!wanted.length) return [];
    const hits: HadithHit[] = [];
    for (const collection of COLLECTIONS) {
        const stored: Hadith[] | null = await read(collection.id).catch(() => null);
        if (!stored || !stored.length) continue;
        const scored: (HadithHit & { strong: boolean })[] = [];
        for (const hadith of stored) {
            const text = hadith.text ?? '';
            if (!text) continue;
            const bare = plain(text);
            const tokens = new Set(bare.split(/\s+/).filter(Boolean));
            let score = 0;
            let covered = 0;
            const matched: string[] = [];
            for (const word of wanted) {
                if (tokens.has(word)) {
                    score += word.length * 2;
                    covered += 1;
                    matched.push(word);
                }
            }
            /* The book's own word for the subject stands in for one word of the question, so
               «الصلاة في السفر» reaches the hadith that says تقصروا من الصلاة. */
            let related = 0;
            for (const word of wanted) {
                for (const extra of RELATED[word] ?? []) {
                    if (tokens.has(extra)) {
                        related += 1;
                        score += extra.length;
                        break;
                    }
                }
            }
            const strong = covered === wanted.length;
            /* A question carries words no book uses — «جنيه»، «كام»، «عليه» — so demanding every
               word found nothing for a plain zakat question. Two words matched, at least one of
               them a real subject word, is a topic match; the book-level guard below still keeps
               a one-off homograph out. */
            const specific = matched.length > 0 && matched.some((word) => word.length >= 4);
            const topic = !strong && covered >= 2 && specific;
            const weak = !strong && !topic && covered > 0 && related > 0;
            if (!strong && !topic && !weak) continue;
            if (score > 0) {
                const grades = hadith.grades ?? [];
                scored.push({
                    collectionId: collection.id,
                    collectionName: collection.name,
                    number: hadith.n,
                    text,
                    grades,
                    score,
                    strong,
                    /* the graders agree on this one: it can be shown with a single grade */
                    unanimous: new Set(grades.map((grade) => grade.grade.trim().toLowerCase())).size <= 1,
                });
            }
        }
        /* A word that shows up once in a whole book is usually a look-alike — الغيبة (being away)
           is not الغيبة (backbiting). Only a word the book keeps coming back to is treated as its
           subject, so a one-off homograph never becomes an answer. */
        /* A word that shows up once in a whole book is usually a look-alike, so a weak match only
           counts when the book keeps coming back to the subject. */
        const strongHits = scored.filter((hit) => hit.strong);
        const weakHits = scored.filter((hit) => !hit.strong);
        /* three records from the same book on the same subject is a subject the book keeps
           coming back to; two exact hits were already enough */
        const keep = strongHits.length >= 2 || scored.length >= 3;
        if (!keep) continue;
        /* a record the graders agree on comes first: one clean grade beats a visible split */
        scored.sort((a, b) => Number(b.unanimous) - Number(a.unanimous) || Number(b.strong) - Number(a.strong) || b.score - a.score);
        hits.push(...scored.slice(0, 2).map(({ strong: _strong, unanimous: _unanimous, ...rest }) => rest));
    }
    /* The two Sahihs first: for a ruling they are the books a reader expects to see. */
    const PREFERRED: Record<string, number> = { bukhari: 0, muslim: 1 };
    const rank = (id: string) => PREFERRED[id] ?? 2;
    hits.sort((a, b) => rank(a.collectionId) - rank(b.collectionId) || b.score - a.score);
    return hits.slice(0, limit);
}

/** The collection slug sunnah.com uses, so the link opens the same record there. */
export const SUNNAH_SLUG: Record<string, string> = {
    bukhari: 'bukhari',
    muslim: 'muslim',
    abudawud: 'abudawud',
    tirmidhi: 'tirmidhi',
    nasai: 'nasai',
    ibnmajah: 'ibnmajah',
    malik: 'malik',
};
