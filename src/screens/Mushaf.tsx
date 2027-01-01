import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from '../shim';
import { Card, CardTitle, Note, RouteTabs, QURAN_TABS } from '../components/ui';
import { ar, countText } from '../lib/format';
import { SURAHS, surahByNumber, surahLabel } from '../data';
import { RECITERS, reciterById } from '../data/reciters';
import ReciterAvatar from '../components/ReciterAvatar';
import { audioUrl, cachedAyahUrl, loadAyah, warmAyah } from '../lib/quranAudio';
import { loadTafsir } from '../lib/tafsir';
import { TOTAL_PAGES, useKhatma, useMushaf } from '../lib/store';
import pageStarts from '../data/quranPages.json';
import SURAHS_META from '../data/surahsMeta.json';
import QURAN_LINES_RAW from '../data/quranLines.json';
import QURAN_CODES_RAW from '../data/quranCodes.json';
import { ensureQcfFont, prefetchQcfFonts, qcfFamily, qcfReady } from '../lib/qcfFont';
import { checkRecitation, tokenize, useListen, useMicLevel, wordsMatch, type CheckResult } from '../lib/recite';
import { playWordAudio, stopWordAudio } from '../lib/wordAudio';
import { useAudioListen } from '../lib/reciteAudio';
import { mapWords, useLocalReciter } from '../lib/asr';
import { t } from '../lib/i18n';
import { OFFLINE_TEXT, isOffline } from '../lib/net';

const normalize = (text: string) =>
    text
        .replace(/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/g, '')
        .replace(/[ٱأإآ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .trim();

/** Every ayah with its plain form, built once: a word search over the whole Quran stays instant. */
const AYAH_INDEX: { s: number; a: number; text: string; plain: string }[] = [];
for (const surah of SURAHS) {
    surah.ayahs.forEach((text, index) => {
        AYAH_INDEX.push({ s: surah.n, a: index + 1, text, plain: normalize(text) });
    });
}


const surahMeta = (n: number) => SURAHS_META[n - 1] ?? { n, ayahs: 0, place: 'makkah' as const };

/** The band that opens a surah: where it was sent down and its number, its name, its ayah count. */

/* The page a turn uncovers: the neighbouring leaf drawn from its own page font, without any of
   the reading state, so the paper under the turning leaf is a real page and not empty. */
/** بيبقى true لما خط الصفحة يبقى على الجهاز؛ الورقة اللي تحت الإصبع والغلاف بيسألوا قبل الرسم. */
function useQcfReady(n: number) {
    const [ok, setOk] = useState(() => qcfReady(n));
    React.useEffect(() => {
        let alive = true;
        if (qcfReady(n)) {
            setOk(true);
            return () => {
                alive = false;
            };
        }
        void ensureQcfFont(n).then((done) => {
            if (alive && done) setOk(true);
        });
        return () => {
            alive = false;
        };
    }, [n]);
    return ok;
}

function PageGhost({ n }: { n: number }) {
    const lines = QURAN_CODES[n - 1];
    const ready = useQcfReady(n);
    const font = { fontFamily: `"${qcfFamily(n)}", 'KFGQPC Naskh', serif` } as React.CSSProperties;
    /* أكواد الصفحة حروف خاصة مش في أي خط تاني: لو الخط لسه مجاش، الورقة اللي بتظهر
       تحت الإصبع كانت بتطلع فاضية أو مربعات. بنرسم النص العادي بداله لحد ما الخط يوصل. */
    if (!ready) {
        const plain = QURAN_LINES[n - 1] ?? [];
        return (
            <div className="deen-ghost" aria-hidden="true">
                {plain.map((line, lineIndex) => (
                    <div className="deen-pline" key={`ghp-${lineIndex}`}>
                        {line.map(([s, a, text], segIndex) => (
                            <span className="deen-leaf-ayah" key={`ghp-${lineIndex}-${segIndex}`}>
                                {text}
                            </span>
                        ))}
                    </div>
                ))}
            </div>
        );
    }
    if (!lines || !lines.length) return <div className="deen-ghost" style={font} aria-hidden="true" />;
    const headKey = lines[0]?.[0]?.[1] ?? '';
    const [headSurah, headAyah] = headKey.split(':').map(Number);
    const opensSurah = Boolean(headSurah) && headAyah === 1;
    return (
        <div className="deen-ghost" style={font} aria-hidden="true">
            {opensSurah ? <SurahHead n={headSurah} large /> : null}
            {lines.map((line, lineIndex) => (
                <div className="deen-pline is-glyph" key={`gh-${lineIndex}`}>
                    {line.map(([code], wordIndex) => (
                        <span className="qcf-word" key={`gh-${lineIndex}-${wordIndex}`}>
                            {code}
                        </span>
                    ))}
                </div>
            ))}
        </div>
    );
}

function SurahHead({ n, small, large }: { n: number; small?: boolean; large?: boolean }) {
    const surah = surahByNumber(n);
    const meta = surahMeta(n);
    return (
        <div className={`deen-surah-head${small ? ' is-small' : ''}${large ? ' is-large' : ''}`}>
            {large ? null : (
                <span className="sh-medal">
                    <i>{meta.place === 'makkah' ? t('مَكِّيَّة') : t('مَدَنِيَّة')}</i>
                    <b>{arabicDigits(n)}</b>
                </span>
            )}
            <span className="sh-orn" aria-hidden="true" />
            <span className="sh-name">
                {`${t('سُورَةُ')} ${surahLabel(surah.name)}`}
                {large ? <b className="sh-num">{arabicDigits(n)}</b> : null}
            </span>
            <span className="sh-orn sh-orn-r" aria-hidden="true" />
            {large ? null : (
                <span className="sh-medal">
                    <i>{t('آيَاتُهَا')}</i>
                    <b>{arabicDigits(meta.ayahs)}</b>
                </span>
            )}
        </div>
    );
}

/* the on-device recitation model is not published yet: its 18 MB file is not in the repository,
   so the button that would download it stays out until the model is approved and uploaded. The
   browser engine («التسميع أونلاين») is the one that runs. */
const OFFLINE_TASMEE_READY = false;

const AYAH_HIT_LIMIT = 60;

/** The divine name inside the basmala, coloured the way the page colours it everywhere else.
 *  The text carries its diacritics, so the name is found on a stripped copy and the marks are
 *  mapped back to where they sit in the original. */
function withDivineName(text: string) {
    let plain = '';
    const where: number[] = [];
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/.test(ch)) continue;
        plain += /[\u0671\u0623\u0625\u0622]/.test(ch) ? '\u0627' : ch;
        where.push(i);
    }
    const at = plain.indexOf('\u0627\u0644\u0644\u0647') >= 0 ? plain.indexOf('\u0627\u0644\u0644\u0647') : plain.indexOf('\u0644\u0644\u0647');
    if (at < 0) return text;
    const len = plain.startsWith('\u0627\u0644\u0644\u0647', at) ? 4 : 3;
    const from = where[at];
    const to = at + len < where.length ? where[at + len] : text.length;
    return (
        <>
            {text.slice(0, from)}
            <span className="is-allah">{text.slice(from, to)}</span>
            {text.slice(to)}
        </>
    );
}

/** The leaf prints one ink. The tajweed file marks its letters with <g>/<r>, so the marks come
 *  out here and the divine name is the only thing left coloured, as the printed mushaf has it. */
function leafInk(html: string) {
    const text = html.replace(/<\/?[gr]>/g, '');
    let plain = '';
    const where: number[] = [];
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/.test(ch)) continue;
        plain += /[\u0671\u0623\u0625\u0622]/.test(ch) ? '\u0627' : ch;
        where.push(i);
    }
    const at = plain.indexOf('\u0627\u0644\u0644\u0647') >= 0 ? plain.indexOf('\u0627\u0644\u0644\u0647') : plain.indexOf('\u0644\u0644\u0647');
    if (at < 0) return text;
    /* the span goes round the whole word, never inside it: a tag in the middle of an Arabic word
       cuts the joining and the letters come out disconnected */
    let startPlain = at;
    while (startPlain > 0 && plain[startPlain - 1] !== ' ') startPlain -= 1;
    let endPlain = at;
    while (endPlain < plain.length && plain[endPlain] !== ' ') endPlain += 1;
    const from = where[startPlain] ?? 0;
    const to = endPlain < where.length ? where[endPlain] : text.length;
    return text.slice(0, from) + '<span class="is-allah">' + text.slice(from, to) + '</span>' + text.slice(to);
}

/** The ayah as printed, with the word the reader searched for marked where it sits.
 *  The needle is normalised the same way the index is, so أ/ا and ى/ي still find the word. */
function highlightAyah(text: string, needle: string) {
    if (needle.length < 2) return text;
    let norm = '';
    const where: number[] = [];
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        let out = ch;
        if (/[\u064B-\u0652\u0670\u06D6-\u06ED\u0640]/.test(ch)) out = '';
        else if (/[ٱأإآ]/.test(ch)) out = 'ا';
        else if (ch === 'ة') out = 'ه';
        else if (ch === 'ى') out = 'ي';
        for (let k = 0; k < out.length; k += 1) {
            norm += out[k];
            where.push(i);
        }
    }
    const at = norm.indexOf(needle);
    if (at < 0) return text;
    const start = where[at];
    const endAt = at + needle.length;
    const end = endAt < where.length ? where[endAt] : text.length;
    return (
        <>
            {text.slice(0, start)}
            <mark className="deen-hit">{text.slice(start, end)}</mark>
            {text.slice(end)}
        </>
    );
}

export function MushafList() {
    const { value } = useMushaf();
    const [query, setQuery] = useState('');
    const spot = surahByNumber(value.surah);
    const needle = normalize(query);
    const matches = needle
        ? SURAHS.filter((surah) => normalize(surahLabel(surah.name)).includes(needle) || String(surah.n) === needle)
        : SURAHS;
    /* a word of two letters or more also searches the ayah text itself */
    const ayahHits = needle.length >= 2 ? AYAH_INDEX.filter((row) => row.plain.includes(needle)) : [];
    const ayahShown = ayahHits.slice(0, AYAH_HIT_LIMIT);
    /* the word search takes the screen: the field stays put and the surah list gives way */
    const wordMode = needle.length >= 2 && ayahHits.length > 0;

    return (
        <>
            <Card className="deen-resume">
                <p className="deen-next-label">{t('متابعة القراءة')}</p>
                <p className="deen-resume-line">
                    سورة {surahLabel(spot.name)} · الآية {ar(Math.min(value.ayah, spot.count))}
                </p>
                <Link to="/quran/mushaf/read" className="deen-button">
                    {t('تابع من حيث توقفت')}
                </Link>
            </Card>

            <Card>
                <CardTitle hint={wordMode ? countText(ayahHits.length, 'آية') : countText(matches.length, 'سورة')}>
                    {t('ابحث في القرآن')}
                </CardTitle>
                <div className="deen-search-row">
                    <input
                        className="deen-search"
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={t('ابحث باسم السورة أو بكلمة في الآيات')}
                        aria-label={t('ابحث باسم السورة أو بكلمة في الآيات')}
                    />
                    {query ? (
                        <button
                            type="button"
                            className="deen-search-clear"
                            onClick={() => setQuery('')}
                            aria-label={t('مسح البحث')}
                        >
                            ×
                        </button>
                    ) : null}
                </div>
                {wordMode ? null : (
                <ul className="deen-surah-list">
                    {matches.map((surah) => (
                        <li key={surah.n}>
                            <Link
                                to="/quran/mushaf/read"
                                className={`deen-surah ${surah.n === value.surah ? 'is-current' : ''}`}
                                onClick={() => {
                                    if (surah.n === value.surah) return;
                                    try {
                                        window.sessionStorage.setItem('deen-open-surah', String(surah.n));
                                    } catch {
                                        /* no session storage: the reader keeps its own select */
                                    }
                                }}
                            >
                                <span className="deen-surah-number">{ar(surah.n)}</span>
                                <span className="deen-surah-name">{t('سورة')} {surahLabel(surah.name)}</span>
                                <span className="deen-surah-count">{ar(surah.count)} {t('آية')}</span>
                            </Link>
                        </li>
                    ))}
                </ul>
                )}
                {matches.length === 0 && !wordMode ? (
                    <Note>{t('لا توجد سورة بهذا الاسم. جرّب جزءًا من الاسم أو رقم السورة.')}</Note>
                ) : null}
            </Card>

            {needle.length >= 2 ? (
                <Card>
                    <CardTitle hint={`${ar(ayahHits.length)} ${t('آية')}`}>{t('بحث في الآيات')}</CardTitle>
                    {ayahShown.length ? (
                        <ul className="deen-ayah-hits">
                            {ayahShown.map((row) => (
                                <li key={`${row.s}:${row.a}`}>
                                    <Link
                                        to="/quran/mushaf/read"
                                        className="deen-ayah-hit"
                                        onClick={() => {
                                            try {
                                                window.sessionStorage.setItem('deen-open-page', String(pageOfVerse(row.s, row.a)));
                                            } catch {
                                                /* no session storage: the reader opens where it was */
                                            }
                                        }}
                                    >
                                        <span className="deen-ayah-hit-ref">
                                            {`${t('سورة')} ${surahLabel(surahByNumber(row.s).name)} · ${t('الآية')} ${ar(row.a)}`}
                                        </span>
                                        <span className="deen-ayah-hit-text">{highlightAyah(row.text, needle)}</span>
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <Note>{t('مفيش آية فيها الكلمة دي. جرّب كلمة أقصر، أو شيل «ال» من أولها.')}</Note>
                    )}
                    {ayahHits.length > AYAH_HIT_LIMIT ? (
                        <Note>{`${t('أول')} ${ar(AYAH_HIT_LIMIT)} ${t('نتيجة من')} ${ar(ayahHits.length)}`}</Note>
                    ) : null}
                </Card>
            ) : null}
        </>
    );
}

const PAGE_STARTS = pageStarts as [number, number][];
const TOTAL_PAGES = PAGE_STARTS.length;
const LAST_VERSE: [number, number] = [114, 7];

const arabicDigits = (value: number | string) =>
    String(value).replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);

const JUZ_NAMES = [
    t('الأول'), t('الثاني'), t('الثالث'), t('الرابع'), t('الخامس'), t('السادس'), t('السابع'), t('الثامن'), t('التاسع'), t('العاشر'),
    t('الحادي عشر'), t('الثاني عشر'), t('الثالث عشر'), t('الرابع عشر'), t('الخامس عشر'), t('السادس عشر'), t('السابع عشر'), t('الثامن عشر'),
    t('التاسع عشر'), t('العشرون'), t('الحادي والعشرون'), t('الثاني والعشرون'), t('الثالث والعشرون'), t('الرابع والعشرون'),
    t('الخامس والعشرون'), t('السادس والعشرون'), t('السابع والعشرون'), t('الثامن والعشرون'), t('التاسع والعشرون'), t('الثلاثون'),
];

const juzOfPage = (page: number) => Math.min(30, Math.floor((page - 1) / 20) + 1);
const hizbOfPage = (page: number) => Math.min(60, Math.floor((page - 1) / 10) + 1);
const pageOfJuz = (juz: number) => (juz - 1) * 20 + 1;

const pageOfVerse = (surah: number, ayah: number) => {
    let low = 0;
    let high = TOTAL_PAGES - 1;
    let found = 0;
    while (low <= high) {
        const mid = (low + high) >> 1;
        const [s, a] = PAGE_STARTS[mid];
        if (s < surah || (s === surah && a <= ayah)) {
            found = mid;
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    return found + 1;
};

type LeafVerse = { s: number; a: number };

const versesOfPage = (page: number): LeafVerse[] => {
    const [s0, a0] = PAGE_STARTS[page - 1];
    const [s1, a1] = page < TOTAL_PAGES ? PAGE_STARTS[page] : LAST_VERSE;
    const out: LeafVerse[] = [];
    let s = s0;
    let a = a0;
    let guard = 0;
    while ((s < s1 || (s === s1 && a < a1)) && guard < 400) {
        out.push({ s, a });
        const count = surahByNumber(s).count;
        if (a >= count) {
            s += 1;
            a = 1;
        } else {
            a += 1;
        }
        guard += 1;
    }
    return out;
};

const plainVerse = (s: number, a: number) => {
    const surah = surahByNumber(s);
    const raw = surah.ayahs[a - 1] ?? '';
    if (a === 1 && surah.basmala) return raw.slice(surah.basmala.length).trim();
    return raw;
};

const nextVerse = (s: number, a: number): [number, number] | null => {
    const surah = surahByNumber(s);
    if (a < surah.count) return [s, a + 1];
    if (s < 114) return [s + 1, 1];
    return null;
};

const BOOKMARK_KEY = 'deen.mushaf.bookmark.v1';
/** الخاتمة has its own bookmark; the two readers never read or write each other's. */
const KHATMA_BOOKMARK_KEY = 'deen.khatma.bookmark.v1';
const LIGHT_KEY = 'deen.mushaf.light.v1';

const readBookmark = (key: string = BOOKMARK_KEY): number | null => {
    try {
        const raw = window.localStorage.getItem(key);
        const page = raw ? Number(raw) : NaN;
        return Number.isFinite(page) && page >= 1 && page <= TOTAL_PAGES ? page : null;
    } catch {
        return null;
    }
};

const BandOrnament = () => (
    <svg viewBox="0 0 40 24" aria-hidden="true">
        <g fill="none" stroke="#5a3f16" strokeWidth="1.15" strokeLinecap="round">
            <path d="M2.6 21.6c0-10.4 8-18.4 18.6-19.4" />
            <path d="M7.4 21.6c0-7.4 5.6-13 13.2-14" />
            <path d="M3.2 21.6c3.4-0.8 5.8-2.2 7.2-4.4" />
            <circle cx="11.6" cy="15.2" r="2.3" fill="#5a3f16" fillOpacity="0.12" />
            <circle cx="19.6" cy="9.2" r="1.55" fill="#5a3f16" fillOpacity="0.12" />
            <circle cx="27.2" cy="5" r="1" fill="#5a3f16" fillOpacity="0.12" />
            <path d="M13.9 15.8c2.6 0.5 4.6 0 6-1.6" />
        </g>
    </svg>
);

/* The printed Madinah page: 604 pages, each as its own lines, exactly where the mushaf breaks
   them. Each line is a list of [surah, ayah, words, endsVerseHere]. Source: api.quran.com v4
   (words with line_number), which follows the Madinah mushaf's line breaks. */
type PageLine = [number, number, string, number][];
const QURAN_LINES = QURAN_LINES_RAW as unknown as PageLine[][];
/* the same pages as the page fonts draw them: [glyph code, "surah:ayah", isVerseEnd] */
type CodeWord = [string, string, number];
const QURAN_CODES = QURAN_CODES_RAW as unknown as CodeWord[][][];
/* the turning leaf is drawn as vertical strips so it can bend, the way paper does */
const CURL_STRIPS = 10;

/** شريط التسميع تحت الصفحة: المايك، والموجة من صوت المايك نفسه، والحالة، وتقدّم الصفحة. */
function ReciteBar({
    phase,
    stats,
    bars,
    hearing,
    local,
    onStartOnline,
    onStartLocal,
    onStopLocal,
    onStop,
    onExit,
}: {
    phase: 'hidden' | 'listening' | 'result';
    stats: { total: number; ok: number; wrong: number; missed: number };
    bars: number[];
    hearing: boolean;
    local: { status: 'idle' | 'loading' | 'listening' | 'failed'; progress: number; error: string | null };
    onStartOnline: () => void;
    onStartLocal: () => void;
    onStopLocal: () => void;
    onStop: () => void;
    onExit: () => void;
}) {
    const done = stats.ok + stats.wrong + stats.missed;
    const percent = stats.total ? Math.round((stats.ok / stats.total) * 100) : 0;
    const listening = phase === 'listening';
    const loading = local.status === 'loading';
    const failed = local.status === 'failed';
    const status = loading
        ? `${t('بينزّل الموديل مرة واحدة')} · ${ar(Math.round(local.progress * 100))}٪`
        : failed
          ? local.error ?? t('الموديل مشتغلش على الجهاز')
          : listening
            ? hearing
                ? t('أسمعك')
                : t('مستني صوتك…')
            : phase === 'result'
              ? `${ar(stats.ok)} ${t('من')} ${ar(stats.total)} ${t('كلمة صح')} · ${ar(percent)}٪`
              : t('التسميع أونلاين أسرع، ومن غير نت بينزّل الموديل مرة واحدة');
    return (
        <div className={`deen-recite${listening ? ' is-live' : ''}`}>
            {!listening && !loading && !failed ? (
                <div className="deen-recite-choose">
                    <button type="button" className="deen-recite-pick" onClick={onStartOnline}>
                        {t('التسميع أونلاين (أسرع)')}
                    </button>
                    {OFFLINE_TASMEE_READY ? (
                        <button type="button" className="deen-recite-pick is-offline" onClick={onStartLocal}>
                            {t('التسميع من غير نت')}
                            <span className="deen-recite-pick-sub">{t('بينزّل ١٨ ميجا مرة واحدة')}</span>
                        </button>
                    ) : null}
                </div>
            ) : (
                <>
                    <button
                        type="button"
                        className="deen-recite-mic"
                        onClick={listening ? onStop : loading ? onStopLocal : onStartLocal}
                        aria-label={listening ? t('وقّف التسميع') : t('ابدأ التسميع')}
                    >
                        <ToolIcon name={listening ? 'stop' : 'mic'} />
                    </button>
                    <div className="deen-recite-mid">
                        <div className="deen-recite-wave" aria-hidden="true">
                            {bars.map((value, index) => (
                                <span key={index} style={{ transform: `scaleY(${Math.max(0.12, Math.min(1, value))})` }} />
                            ))}
                        </div>
                        <p className="deen-recite-status" role="status">{status}</p>
                    </div>
                    <div className="deen-recite-side">
                        <span className="deen-recite-count">{`${ar(done)} / ${ar(stats.total)}`}</span>
                        <button type="button" className="deen-recite-exit" onClick={onExit} aria-label={t('رجّع الكلام')}>
                            ×
                        </button>
                    </div>
                </>
            )}
            <span className="deen-recite-progress" aria-hidden="true">
                <span
                    style={{
                        width: `${
                            loading ? Math.round(local.progress * 100) : stats.total ? Math.min(100, (done / stats.total) * 100) : 0
                        }%`,
                    }}
                />
            </span>
        </div>
    );
}

export function MushafRead({ mode = 'mushaf' }: { mode?: 'mushaf' | 'khatma' }) {
    const { value, update } = useMushaf();
    const [page, setPage] = useState(() => {
        if (mode === 'khatma') {
            const saved = Number(window.localStorage.getItem('deen.khatma.v1') ? JSON.parse(window.localStorage.getItem('deen.khatma.v1') as string).pages : 1);
            const n = Number.isFinite(saved) && saved >= 1 && saved <= TOTAL_PAGES ? saved : 1;
            return n;
        }
        try {
            const wanted = window.sessionStorage.getItem('deen-open-page');
            if (wanted) {
                window.sessionStorage.removeItem('deen-open-page');
                const n = Number(wanted);
                if (Number.isFinite(n) && n >= 1 && n <= TOTAL_PAGES) return n;
            }
        } catch {
            /* the reader still opens on the last verse it knows */
        }
        try {
            const pending = window.sessionStorage.getItem('deen-open-surah');
            if (pending) {
                window.sessionStorage.removeItem('deen-open-surah');
                return pageOfVerse(Number(pending) || value.surah, 1);
            }
        } catch {
            /* session storage is optional here */
        }
        return pageOfVerse(value.surah, value.ayah);
    });
    const [spot, setSpot] = useState<LeafVerse>(() => ({ s: value.surah, a: value.ayah }));
    const [playing, setPlaying] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sheet, setSheet] = useState<null | 'actions' | 'reciters' | 'juz' | 'pages'>(null);
    const [tajweed, setTajweed] = useState<string[][] | null>(null);
    const [bookmark, setBookmark] = useState<number | null>(() => readBookmark(mode === 'khatma' ? KHATMA_BOOKMARK_KEY : BOOKMARK_KEY));
    const [light, setLight] = useState<number>(() => {
        try {
            const raw = window.localStorage.getItem(LIGHT_KEY);
            const n = raw ? Number(raw) : 100;
            return Number.isFinite(n) && n >= 35 && n <= 100 ? n : 100;
        } catch {
            return 100;
        }
    });
    const [pageInput, setPageInput] = useState('');
    const [hifz, setHifz] = useState<null | { phase: 'hidden' } | { phase: 'listening' } | { phase: 'result'; result: CheckResult }>(null);
    const [hifzNote, setHifzNote] = useState<string | null>(null);
    /* التسميع بيبدأ من الآية اللي داس عليها مطوّل، مش من أول الصفحة */
    const [hifzFrom, setHifzFrom] = useState<{ s: number; a: number } | null>(null);
    const [rules, setRules] = useState<{ h: number; y: number } | null>(null);
    const [turn, setTurn] = useState<'next' | 'prev' | null>(null);
    /* the printed leaf turning in 3D: t is how far the page has swung (0..1) */
    const [flip, setFlip] = useState<null | { dir: 'next' | 'prev'; t: number; anim: boolean }>(null);
    const dragRef = useRef<null | { x: number; y: number; active: boolean }>(null);
    const [marker, setMarker] = useState(false);
    /* شريط الأدوات السفلي مش بيفتح لوحده في وضع الخاتمة: شريط الخاتمة فوقه فيه نفس التلات
       أزرار (قرأت / حفظ علامة / انتقال)، فكان بياخد نص الشاشة ويصغّر الصفحة من غير فايدة.
       الدوسة على الصفحة بتفتحه زي العادة. */
    const [bar, setBar] = useState(false);
    const khatma = useKhatma();
    // the same store the Home card reads, so the two can never disagree
    const khatmaRead = Math.min(TOTAL_PAGES, Math.max(0, khatma.value.pages));
    const khatmaLeft = Math.max(0, TOTAL_PAGES - khatmaRead);
    const [menu, setMenu] = useState<null | { s: number; a: number; x: number; y: number; w: number; h: number; step: 'listen' | 'reciters'; busy?: boolean }>(null);
    const [tafsir, setTafsir] = useState<null | { s: number; a: number; status: 'loading' | 'ready' | 'error'; text?: string; span?: string }>(null);
    /* التسميع بقى تسجيل مش مستمع الجهاز: SpeechRecognizer بيقفل جلسته مع أول نفس.
       لو التسجيل نفسه مش متاح على الجهاز، بنرجع لمسار الجسر القديم بدل ما التسميع يبوظ. */
    const deviceListen = useListen();
    const recorderListen = useAudioListen();
    const [recorderBroken, setRecorderBroken] = useState(false);
    const listen = recorderBroken ? deviceListen : (recorderListen as unknown as ReturnType<typeof useListen>);
    const audio = useRef<HTMLAudioElement | null>(null);
    const playingRef = useRef(false);
    const frame = useRef<HTMLDivElement | null>(null);
    const body = useRef<HTMLDivElement | null>(null);
    const gesture = useRef<{ x: number; y: number; t: number; verse: { s: number; a: number } | null; timer: number | null } | null>(null);
    /* the page is drawn with its own page font once that font is on the device; until then it
       falls back to the Unicode face, so the page never shows empty */
    const [glyphPage, setGlyphPage] = useState(0);
    /* bumps once the page font has actually settled: the fit is measured from the glyph widths, and
       a measurement taken while the face is still loading comes out too small and never corrects
       itself on a slow connection */
    const [fontTick, setFontTick] = useState(0);
    /* the printed page is one size, not a fixed number of pixels: the widest line of this page is
       made to fill the leaf's width, and fifteen lines share its height, exactly like the print */
    const [fit, setFit] = useState<{ size: number; line: number } | null>(null);
    /* تصغير الصفحة كلها لو محتواها أطول أو أعرض من صندوقها. transform مش بيعيد تخطيط
       أي حاجة، فمفيش خطر يكسر النص — بس بيصغّر لحد ما يدخل. */
    const [leafScale, setLeafScale] = useState(1);
    /* السطور بتترسم أول مرة بمقاس مؤقت وبعدين المقاس النهائي يوصل، والمتصفح بيسيب أحيانًا
       الرسمة القديمة على الشاشة فالكلمات تبان راكبة على بعض. بنخفي السطور لحد ما المقاس
       يبقى معروف، فأول رسمة ليها هي الرسمة الصح. الورقة نفسها (الخلفية والإطار) بتفضل ظاهرة،
       ولو المقاس اتأخر أكتر من نص ثانية بنعرضها زي ما هي عشان الصفحة ما تفضلش فاضية. */
    const [fitWaitOver, setFitWaitOver] = useState(false);

    const reciter = reciterById(value.reciter);
    const verses = useMemo(() => versesOfPage(page), [page]);
    const hifzVerses = useMemo(() => {
        if (!hifzFrom) return verses;
        const at = verses.findIndex((verse) => verse.s === hifzFrom.s && verse.a === hifzFrom.a);
        return at <= 0 ? verses : verses.slice(at);
    }, [verses, hifzFrom]);
    const firstVerse = verses[0] ?? { s: 1, a: 1 };
    const surahNow = surahByNumber(spot.s);
    const juz = juzOfPage(page);
    const hizb = hizbOfPage(page);
    const side: 'right' | 'left' = page % 2 === 1 ? 'right' : 'left';

    useEffect(() => {
        document.body.classList.add('deen-reading');
        return () => document.body.classList.remove('deen-reading');
    }, []);

    useEffect(() => {
        let alive = true;
        let tries = 0;
        let timer = 0;
        /* خط الصفحة بييجي من الشبكة، وأول محاولة بتحصل أحيانًا والسيرفر لسه بيثبّت الـworker
           أو النت متقطع لحظة. قبل كده كانت المحاولة بتفشل وخلاص، فالصفحة تقعد بالنص العادي
           طول الجلسة — وده اللي كان بيشوفه المستخدم صفحة ناقصة أو حروف غلط. */
        const attempt = () => {
            void ensureQcfFont(page).then((ok) => {
                if (!alive) return;
                if (ok) {
                    setGlyphPage(page);
                    prefetchQcfFonts(page);
                    return;
                }
                tries += 1;
                if (tries < 5) timer = window.setTimeout(attempt, tries * 1200);
            });
        };
        attempt();
        const online = () => {
            if (alive) attempt();
        };
        window.addEventListener('online', online);
        return () => {
            alive = false;
            window.clearTimeout(timer);
            window.removeEventListener('online', online);
        };
    }, [page]);

    useEffect(() => {
        let alive = true;
        fetch('./tajweed.json')
            .then((response) => (response.ok ? response.json() : null))
            .then((data) => {
                if (alive && Array.isArray(data)) setTajweed(data as string[][]);
            })
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, []);

    const stop = () => {
        playingRef.current = false;
        setPlaying(false);
        audio.current?.pause();
    };

    useEffect(
        () => () => {
            playingRef.current = false;
            audio.current?.pause();
        },
        [],
    );

    useEffect(() => {
        if (mode === 'khatma') return;
        const start = verses[0];
        if (!start) return;
        if (value.surah !== start.s || value.ayah !== start.a) update({ surah: start.s, ayah: start.a });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page]);

    useEffect(() => {
        if (!playing) return;
        const target = pageOfVerse(spot.s, spot.a);
        if (target !== page) setPage(target);
    }, [playing, spot, page]);

    useLayoutEffect(() => {
        const leaf = frame.current;
        const text = body.current;
        if (!leaf || !text) return;
        /* The printed page sizes itself: the biggest type where the longest printed line still
           fits the width, and fifteen lines still fit the height. The line breaks themselves are
           never recomputed — only the type size moves. */
        let alive = true;
        if (!hifz) {
            const printed = Array.from(text.querySelectorAll('.deen-pline')) as HTMLElement[];
            if (!printed.length) return;
            const run = () => {
                if (!alive || !leaf.isConnected) return;
                text.style.fontSize = '';
                const base = parseFloat(getComputedStyle(text).fontSize) || 16;
                const holder = (text.querySelector('.deen-plines') as HTMLElement | null) ?? text;
                const pad = getComputedStyle(holder);
                const availW = holder.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
                /* the room the bands leave on the page, taken from the page itself: a band at the
                   head and one at the foot are not part of the lines' share. A few pixels of air
                   stay at the foot, because the page fonts carry ink past the line box. */
                const bands = (Array.from(text.children) as HTMLElement[]).filter(
                    (el) => !el.classList.contains('deen-plines'),
                );
                const bandsH = bands.reduce((sum, el) => {
                    const cs = getComputedStyle(el);
                    return (
                        sum +
                        el.getBoundingClientRect().height +
                        (parseFloat(cs.marginTop) || 0) +
                        (parseFloat(cs.marginBottom) || 0)
                    );
                }, 0);
                const availH = text.clientHeight - bandsH - 8;
                /* one rule, the printed one: every line runs from edge to edge, and the type is
                   as large as the page allows. Grow the size until a line no longer fits the
                   width or the lines no longer fit the height, then step back one notch. */
                /* the font's own line box, measured once for this face: the printed leaf keeps one
                   line height for every page, so the height arithmetic and the drawing use the same
                   number and lines can never ride into each other */
                const probe = document.createElement('span');
                probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;line-height:normal;font-size:100px;padding:0;margin:0';
                probe.textContent = '\u0628\u0650\u0633\u0652\u0645\u0650';
                holder.appendChild(probe);
                const ratio = probe.getBoundingClientRect().height / 100 || 1.6;
                holder.removeChild(probe);
                /* one line's own width, with nothing stretching it */
                const naturalWidth = (line: HTMLElement) => {
                    line.style.transform = 'none';
                    line.style.width = 'max-content';
                    line.style.marginLeft = 'auto';
                    line.style.marginRight = '0';
                    return line.getBoundingClientRect().width;
                };
                /* one measuring size, then one multiplication: the widest printed line has to fit
                   the width, and every line at its own line height has to fit the height */
                const REF = 20;
                text.style.fontSize = `${REF}px`;
                const naturals = printed.map((line) => naturalWidth(line));
                const widest = Math.max(...naturals);
                const byWidth = widest > 0 ? REF * (availW / widest) : REF;
                /* the surah's band and the basmala take their own share of the height: measured at
                   the same size, so the whole page is one arithmetic */
                const extras = (Array.from(holder.children) as HTMLElement[]).filter(
                    (el) => !el.classList.contains('deen-pline'),
                );
                const outer = (el: HTMLElement) => {
                    const cs = getComputedStyle(el);
                    return (
                        el.getBoundingClientRect().height +
                        (parseFloat(cs.marginTop) || 0) +
                        (parseFloat(cs.marginBottom) || 0)
                    );
                };
                const extraUnits = extras.reduce((sum, el) => sum + outer(el) / REF, 0);
                /* the width is what sets the type: the printed page runs its longest line from
                   edge to edge, so the page takes the largest size that line allows. The height is
                   met by the line pitch (the room left over is shared between the lines), which is
                   why the glyphs can be as thick as the print's instead of being held back by the
                   font's own tall line box. */
                const pitch = availH / printed.length;
                const byHeight = (availH - extraUnits * REF) / printed.length;
                /* one type size for the whole book: the print sets every page at the same size, so
                   a page whose lines come out short (the Fatiha, a surah's opening) keeps the size
                   and leaves the line short instead of growing */
                const cap = text.clientWidth * 0.063;
                const PRINT_PITCH = 1.85;
                const byPitch = pitch / PRINT_PITCH;
                let size = Math.max(8, Math.min(60, Math.floor(Math.min(byWidth, cap, byHeight * 0.75, byPitch) * 4) / 4));
                text.style.fontSize = `${size}px`;
                /* the same line height on every line of every page: nothing is stretched, so a
                   long line or a short one only moves the size of the whole page */
                /* the basmala and the surah's head sit inside the lines' own box, so the pitch is
                   what is left of that box after them: without taking them out, a page that opens a
                   surah runs its last line — and the ayah medallion on it — into the foot band */
                const pitchFit = Math.max(8, (availH - extraUnits * size) / printed.length);
                const step = Math.max(1, Math.floor((Math.min(pitch, pitchFit) - 0.5) * 4) / 4);
                printed.forEach((line) => {
                    line.style.letterSpacing = '0px';
                    line.style.textAlign = 'right';
                    line.style.textAlignLast = 'right';
                    line.style.lineHeight = `${step}px`;
                    line.style.transform = 'none';
                });
                /* الكلمات كانت لازقة في بعضها: مسافة واحدة صغيرة بين كل كلمتين، بتكبر مع الخط
                   وبتتحسب في عرض السطر، فلو السطر خرج عن الإطار الصفحة بتنزل شوية. الميداليات
                   بتاخد نفس المسافة وبتفضل في مكانها، لأن مسافتها الأصلية ما اتلمستش. */
                const setGap = (at: number) => {
                    const gap = Math.round(at * 0.07 * 100) / 100;
                    printed.forEach((line) => {
                        Array.from(line.children).forEach((word, index) => {
                            (word as HTMLElement).style.marginInlineStart = index === 0 ? '0px' : `${gap}px`;
                        });
                    });
                };
                setGap(size);
                for (let guard = 0; guard < 12; guard += 1) {
                    const widestNow = printed.reduce((m, line) => Math.max(m, line.getBoundingClientRect().width), 0);
                    if (widestNow <= availW + 0.5) break;
                    size = Math.max(8, Math.floor((size - 0.25) * 4) / 4);
                    text.style.fontSize = `${size}px`;
                    printed.forEach((line) => {
                        line.style.lineHeight = `${step}px`;
                    });
                    setGap(size);
                }
                /* the arithmetic above is the plan; this makes sure the plan fits, in case a band,
                   a basmala or a rounding leaves the page a hair too tall */
                /* the plan above is arithmetic; this is the geometry: if the last line still runs
                   past the foot of the text area, the page comes down until it does not */
                const footBand = text.querySelector('.deen-leaf-foot') as HTMLElement | null;
                const footLimit = footBand
                    ? footBand.getBoundingClientRect().top - 4
                    : text.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(text).paddingBottom) || 0);
                for (let pass = 0; pass < 10; pass += 1) {
                    const last = holder.lastElementChild as HTMLElement | null;
                    const spill = last ? last.getBoundingClientRect().bottom - footLimit : 0;
                    if (spill <= 0.5) break;
                    size = Math.max(8, Math.floor((size - Math.max(0.5, size * 0.04)) * 4) / 4);
                    text.style.fontSize = `${size}px`;
                }
            };
            run();
            const later = window.setTimeout(run, 220);
            return () => {
                alive = false;
                window.clearTimeout(later);
            };
        }
        const fit = () => {
            if (!alive || !leaf.isConnected) return;
            const box = getComputedStyle(text);
            const padY = parseFloat(box.paddingTop) + parseFloat(box.paddingBottom);
            const avail = text.clientHeight - padY;
            if (avail < 60) return;
            text.style.lineHeight = '';
            text.style.fontSize = '';
            const overflows = () => text.scrollHeight > text.clientHeight + 1;
            let lo = 12;
            /* the same ceiling as the printed path: the type never grows past its share of the
               width, so a page set in the Unicode face is not larger than its neighbours */
            let hi = Math.min(44, text.clientWidth * 0.063);
            for (let i = 0; i < 16; i += 1) {
                const mid = (lo + hi) / 2;
                text.style.fontSize = `${mid}px`;
                if (overflows()) hi = mid;
                else lo = mid;
            }
            const size = Math.floor(lo * 4) / 4;
            text.style.fontSize = `${size}px`;
            // spread the height a page does not need across its own lines so the
            // last line always lands just above the bottom bar, never mid-page
            const kids = Array.from(text.children) as HTMLElement[];
            if (!kids.length) return;
            const bodyTop = text.getBoundingClientRect().top + parseFloat(box.paddingTop);
            const contentH = kids[kids.length - 1].getBoundingClientRect().bottom - bodyTop;
            let fixed = 0;
            kids.forEach((el) => {
                if (!el.classList.contains('deen-band') && !el.classList.contains('deen-leaf-basmala')) return;
                const kcs = getComputedStyle(el);
                fixed += el.getBoundingClientRect().height + parseFloat(kcs.marginTop || '0') + parseFloat(kcs.marginBottom || '0');
            });
            const lh = parseFloat(getComputedStyle(text).lineHeight) || size * 1.9;
            const lines = Math.max(1, Math.round((contentH - fixed) / lh));
            const slack = avail - contentH;
            let target = lh;
            if (slack > 1) {
                target = Math.min(lh * 1.35, lh + slack / lines);
                text.style.lineHeight = `${target}px`;
                let guard = 0;
                while (overflows() && guard < 80) {
                    guard += 1;
                    target -= 0.25;
                    text.style.lineHeight = `${target}px`;
                }
            }
            const firstAyah = text.querySelector('.deen-leaf-ayah') as HTMLElement | null;
            const lineHeightNow = parseFloat(getComputedStyle(text).lineHeight);
            if (firstAyah && lineHeightNow > 0) {
                setRules({ h: Math.round(lineHeightNow * 4) / 4, y: Math.max(0, Math.round(firstAyah.getBoundingClientRect().top - bodyTop)) });
            } else {
                setRules(null);
            }
            (window as unknown as { __leafFit?: unknown }).__leafFit = {
                size,
                avail,
                contentH,
                lines,
                lh,
                target: parseFloat(getComputedStyle(text).lineHeight),
                slack,
            };
        };
        fit();
        const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
        if (fonts?.ready) void fonts.ready.then(fit);
        return () => {
            alive = false;
        };
    }, [page, verses.length, tajweed, hifz?.phase, glyphPage]);

    // turning the page moves the reading position with it, so the surah name in the bar and
    // the saved position describe the page actually on screen
    React.useEffect(() => {
        if (!verses.length) return;
        if (verses.some((verse) => verse.s === spot.s && verse.a === spot.a)) return;
        const first = verses[0];
        if (!first) return;
        setSpot({ s: first.s, a: first.a });
        if (mode === 'khatma') khatma.update({ pages: page });
        else update({ surah: first.s, ayah: first.a });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, verses]);

    /* the page a turn uncovers has to be drawn in its own page font, so the neighbours' fonts are
       warmed while the reader is still reading this page */
    React.useEffect(() => {
        const id = window.setTimeout(() => {
            if (page < TOTAL_PAGES) void ensureQcfFont(page + 1);
            if (page > 1) void ensureQcfFont(page - 1);
        }, 150);
        return () => window.clearTimeout(id);
    }, [page]);

    /* the frame's 9-slice sizes itself from the leaf, so the width is published as a css length */
    React.useEffect(() => {
        const el = frame.current;
        if (!el) return;
        const publish = () => el.style.setProperty('--fw', `${el.getBoundingClientRect().width}px`);
        publish();
        if (typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(publish);
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    /* the leaf is photographed once into a canvas when a turn starts, and the turn is drawn on that
       picture: twenty slices of a bitmap cost nothing, twenty copies of the page's DOM do not */
    const curlSnap = useRef<HTMLCanvasElement | null>(null);
    const curlDpr = Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
    const curlCanvas = useRef<HTMLCanvasElement | null>(null);
    const [curlSize, setCurlSize] = useState({ w: 0, h: 0 });

    const captureLeaf = () => {
        const leaf = frame.current;
        if (!leaf) return;
        const box = leaf.getBoundingClientRect();
        if (!box.width || !box.height) return;
        const canvas = curlSnap.current ?? document.createElement('canvas');
        canvas.width = Math.round(box.width * curlDpr);
        canvas.height = Math.round(box.height * curlDpr);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.setTransform(curlDpr, 0, 0, curlDpr, 0, 0);
        ctx.fillStyle = '#f9f4e4';
        ctx.fillRect(0, 0, box.width, box.height);
        const parts = leaf.querySelectorAll<HTMLElement>('.qcf-word, .deen-pline:not(.is-glyph), .deen-leaf-basmala, .deen-surah-head');
        parts.forEach((el) => {
            const style = window.getComputedStyle(el);
            const r = el.getBoundingClientRect();
            if (!r.width || !r.height) return;
            ctx.fillStyle = style.color;
            ctx.textBaseline = 'alphabetic';
            const size = parseFloat(style.fontSize) || 16;
            ctx.font = `${size}px ${style.fontFamily}`;
            const text = el.textContent ?? '';
            if (!text.trim()) return;
            /* the word is placed by its own box, so the picture lands exactly where the text was */
            const family = style.fontFamily;
            ctx.font = `${size}px ${family}`;
            ctx.save();
            ctx.direction = 'rtl';
            ctx.textAlign = 'right';
            /* the word is anchored on its own right edge, the way the line draws it */
            ctx.translate(r.right - box.left, r.top - box.top + r.height * 0.82);
            const measured = ctx.measureText(text).width;
            if (measured > 0.5 && Math.abs(measured - r.width) > 0.5) ctx.scale(r.width / measured, 1);
            ctx.fillText(text, 0, 0);
            ctx.restore();
        });
        curlSnap.current = canvas;
        setCurlSize({ w: canvas.width, h: canvas.height });
    };

    /* the leaf is drawn as vertical strips. Each strip is the page's own pixels, foreshortened only
       across its width, so the text keeps its height; the free edge lags behind the hinge, which is
       what makes the sheet read as paper instead of a board, and the lag dies out by the end */
    const drawCurl = (t: number, dir: 'next' | 'prev') => {
        const canvas = curlCanvas.current;
        const snap = curlSnap.current;
        if (!canvas || !snap) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const W = canvas.width;
        const H = canvas.height;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const strips = 18;
        const sw = W / strips;
        const maxAngle = 1.50; /* the leaf stops just short of edge-on */
        const lag = Math.pow(1 - t, 1.15) * 0.65; /* how far the free edge trails the hinge */
        let px = dir === 'next' ? W : 0;
        let near = px;
        let far = px;
        for (let step = 0; step < strips; step += 1) {
            const i = dir === 'next' ? strips - 1 - step : step;
            const f = (strips - 1 - i) / (strips - 1); /* 0 at the hinge, 1 at the free edge */
            const angle = Math.min(1.50, t * maxAngle + lag * f * f);
            const dx = Math.max(0.8, sw * Math.cos(angle));
            const x = dir === 'next' ? px - dx : px;
            ctx.drawImage(snap, i * sw, 0, sw, snap.height, x, 0, dx + 0.7, H);
            near = Math.min(near, x);
            far = Math.max(far, x + dx);
            px = dir === 'next' ? px - dx : px + dx;
        }
        /* one continuous shade across the bent sheet, deepest where the paper folds away from the light */
        const turned = Math.sin(t * maxAngle);
        const hingeX = dir === 'next' ? far : near;
        const freeX = dir === 'next' ? near : far;
        const g = ctx.createLinearGradient(hingeX, 0, freeX, 0);
        g.addColorStop(0, `rgba(44, 30, 10, ${0.44 * turned})`);
        g.addColorStop(0.30, `rgba(44, 30, 10, ${0.16 * turned})`);
        g.addColorStop(0.72, `rgba(255, 252, 240, ${0.07 * turned})`);
        g.addColorStop(0.94, `rgba(255, 252, 240, ${0.34 * turned})`);
        g.addColorStop(1, `rgba(255, 253, 246, ${0.52 * turned})`);
        ctx.fillStyle = g;
        ctx.fillRect(near, 0, far - near, H);
        /* the sheet throws its shadow onto the page it uncovers */
        const side = dir === 'next' ? -1 : 1;
        const sh = ctx.createLinearGradient(freeX, 0, freeX + side * W * 0.09, 0);
        sh.addColorStop(0, `rgba(40, 28, 8, ${0.20 * t})`);
        sh.addColorStop(1, 'rgba(40, 28, 8, 0)');
        ctx.fillStyle = sh;
        ctx.fillRect(dir === 'next' ? freeX - W * 0.09 : freeX, 0, W * 0.09, H);
    };

    React.useEffect(() => {
        if (!flip) return;
        drawCurl(flip.t, flip.dir);
    }, [flip]);

    const flipTimer = useRef<number | null>(null);
    const goToPage = (target: number) => {
        if (target < 1 || target > TOTAL_PAGES) return;
        const dir: 'next' | 'prev' = target > page ? 'next' : 'prev';
        void ensureQcfFont(target);
        captureLeaf();
        if (flipTimer.current) window.clearTimeout(flipTimer.current);
        setFlip({ dir, t: 0, anim: true });
        window.requestAnimationFrame(() => {
            window.requestAnimationFrame(() => setFlip({ dir, t: 1, anim: true }));
        });
        flipTimer.current = window.setTimeout(() => {
            setPage(target);
            setFlip(null);
        }, 300);
    };

    const playVerse = async (s: number, a: number, reciterId: string) => {
        if (!playingRef.current) return;
        setSpot({ s, a });
        if (mode === 'khatma') update({ reciter: reciterId });
        else update({ surah: s, ayah: a, reciter: reciterId });
        try {
            const url = await loadAyah(reciterById(reciterId).folder, s, a);
            if (!playingRef.current) return;
            if (!audio.current) audio.current = new Audio();
            const element = audio.current;
            element.src = url;
            element.onended = () => {
                if (!playingRef.current) return;
                const following = nextVerse(s, a);
                if (following) void playVerse(following[0], following[1], reciterId);
                else {
                    playingRef.current = false;
                    setPlaying(false);
                }
            };
            await element.play();
            const following = nextVerse(s, a);
            if (following) {
                void loadAyah(reciterById(reciterId).folder, following[0], following[1]).catch(() => {});
            }
        } catch {
            playingRef.current = false;
            setPlaying(false);
            setError(t('تعذر تشغيل التلاوة. تأكد من الاتصال بالإنترنت ثم حاول مرة أخرى.'));
        }
    };

    // a rosette tap in تسميع mode plays that one ayah, without starting the page
    /* أقرب حل لو ملف الكلمة مش متاح (نت قاطع والكلمة مش متنزّلة): بنشغّل الآية من أولها،
       من غير أي رسالة خطأ */
    const playAyahQuiet = React.useCallback(
        async (s: number, a: number) => {
            try {
                const url = await loadAyah(reciterById(reciter.id).folder, s, a);
                if (!audio.current) audio.current = new Audio();
                audio.current.src = url;
                await audio.current.play();
            } catch {
                /* ساكت: التسميع بيكمل عادي */
            }
        },
        [reciter],
    );

    /* تشغيل آية واحدة: بنشغّل من الرابط على طول (ستريمنج) بدل ما نستنى الملف كله ينزل
       الأول — ده اللي كان بيخلي «اسمع» تقعد ثواني من غير أي صوت. الملف بيتخزّن في الخلفية
       بعد كده، فالمرة الجاية بتشتغل من الجهاز ومن غير نت. */
    const playOne = async (s: number, a: number, reciterId: string = reciter.id) => {
        setError(null);
        playingRef.current = false;
        audio.current?.pause();
        setSpot({ s, a });
        const folder = reciterById(reciterId).folder;
        try {
            if (!audio.current) audio.current = new Audio();
            const element = audio.current;
            const ready = cachedAyahUrl(folder, s, a);
            element.onended = () => setPlaying(false);
            element.src = ready ?? audioUrl(folder, s, a);
            await element.play();
            setPlaying(true);
            if (!ready) warmAyah(folder, s, a);
            return true;
        } catch {
            setPlaying(false);
            setError(t('تعذر تشغيل التلاوة. تأكد من الاتصال بالإنترنت ثم حاول مرة أخرى.'));
            return false;
        }
    };

    const startPlaying = (reciterId: string = reciter.id) => {
        setError(null);
        setSheet(null);
        playingRef.current = true;
        setPlaying(true);
        const onThisPage = verses.some((verse) => verse.s === spot.s && verse.a === spot.a);
        const from = onThisPage ? spot : firstVerse;
        void playVerse(from.s, from.a, reciterId);
    };

    const saveBookmark = () => {
        try {
            window.localStorage.setItem(mode === 'khatma' ? KHATMA_BOOKMARK_KEY : BOOKMARK_KEY, String(page));
        } catch {
            /* private mode */
        }
        setBookmark(page);
        setSheet(null);
    };

    const setLightAndStore = (next: number) => {
        const clamped = Math.min(100, Math.max(35, Math.round(next)));
        setLight(clamped);
        try {
            window.localStorage.setItem(LIGHT_KEY, String(clamped));
        } catch {
            /* private mode */
        }
    };

    const sharePage = () => {
        const url = `${window.location.origin}${window.location.pathname}#/quran/mushaf/p${page}`;
        const data = { title: t('نسائم'), text: `${t('صفحة')} ${page} ${t('من المصحف')}`, url };
        if (navigator.share) {
            void navigator.share(data).catch(() => {});
            return;
        }
        try {
            void navigator.clipboard.writeText(url);
        } catch {
            /* ignore */
        }
    };

    const openTafsir = (s: number, a: number) => {
        setMenu(null);
        setTafsir({ s, a, status: 'loading' });
        void loadTafsir(s, a)
            .then((result) => {
                setTafsir((current) =>
                    current && current.s === s && current.a === a
                        ? { ...current, status: 'ready', text: result.text, span: result.span }
                        : current,
                );
            })
            .catch(() => {
                setTafsir((current) => (current && current.s === s && current.a === a ? { ...current, status: 'error' } : current));
            });
    };

    const onPointerDown = (event: React.PointerEvent) => {
        const box = frame.current?.getBoundingClientRect();
        const target = event.target as HTMLElement | null;
        /* the printed page is drawn word by word from the page font, so the word carries the
           ayah link; the plain leaf carries it on the whole ayah span */
        /* أي عنصر شايل data-verse: الكلمة في الصفحة المطبوعة، الآية، والبسملة كمان */
        const holder = target?.closest?.('[data-verse]') as HTMLElement | null;
        const parts = holder?.dataset.verse?.split(':');
        const verse = parts && parts.length === 2 ? { s: Number(parts[0]), a: Number(parts[1]) } : null;
        const x = event.clientX;
        const y = event.clientY;
        const bodyBox = body.current?.getBoundingClientRect();
        const timer = verse
            ? window.setTimeout(() => {
                  gesture.current = null;
                  const origin = bodyBox ?? box;
                  setMenu({
                      s: verse.s,
                      a: verse.a,
                      x: origin ? x - origin.left : 40,
                      y: origin ? y - origin.top : 40,
                      w: bodyBox?.width ?? 320,
                      h: bodyBox?.height ?? 520,
                      step: 'listen',
                  });
              }, 520)
            : null;
        gesture.current = { x, y, t: Date.now(), verse, timer };
        dragRef.current = { x, y, active: false };
    };

    const onPointerMove = (event: React.PointerEvent) => {
        const drag = dragRef.current;
        if (drag && !hifz && !menu && !tafsir) {
            const dx = event.clientX - drag.x;
            const dy = event.clientY - drag.y;
            if (!drag.active && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.1) {
                drag.active = true;
                void ensureQcfFont(dx > 0 ? Math.min(TOTAL_PAGES, page + 1) : Math.max(1, page - 1));
                captureLeaf();
                const start = gesture.current;
                if (start?.timer) {
                    window.clearTimeout(start.timer);
                    start.timer = null;
                }
            }
            if (drag.active) {
                const dir: 'next' | 'prev' = dx > 0 ? 'next' : 'prev';
                if ((dir === 'next' && page >= TOTAL_PAGES) || (dir === 'prev' && page <= 1)) return;
                const width = frame.current?.getBoundingClientRect().width || 320;
                const t = Math.min(1, Math.abs(dx) / (width * 0.62));
                setFlip({ dir, t, anim: false });
                return;
            }
        }
        const start = gesture.current;
        if (!start || start.timer === null) return;
        if (Math.abs(event.clientX - start.x) > 12 || Math.abs(event.clientY - start.y) > 12) {
            window.clearTimeout(start.timer);
            start.timer = null;
        }
    };

    const onPointerUp = (event: React.PointerEvent) => {
        const drag = dragRef.current;
        dragRef.current = null;
        if (drag?.active) {
            const dx = event.clientX - drag.x;
            const width = frame.current?.getBoundingClientRect().width || 320;
            const t = Math.min(1, Math.abs(dx) / (width * 0.62));
            const dir: 'next' | 'prev' = dx > 0 ? 'next' : 'prev';
            gesture.current = null;
            if (flipTimer.current) window.clearTimeout(flipTimer.current);
            if (t > 0.3) {
                setFlip({ dir, t: 1, anim: true });
                flipTimer.current = window.setTimeout(() => {
                    setPage(dir === 'next' ? page + 1 : page - 1);
                    setFlip(null);
                }, 280);
            } else {
                setFlip({ dir, t: 0, anim: true });
                flipTimer.current = window.setTimeout(() => setFlip(null), 240);
            }
            return;
        }
        const start = gesture.current;
        gesture.current = null;
        if (!start) return;
        if (start.timer !== null) window.clearTimeout(start.timer);
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
            setMenu(null);
            setTafsir(null);
            // turning the other way: a swipe to the right moves on, a swipe to the left goes back
            goToPage(dx > 0 ? page + 1 : page - 1);
            return;
        }
        if (Math.abs(dx) > 14 || Math.abs(dy) > 14) return;
        // a tap never turns the page: it takes the tafsir away, then the menu, then the marker, or marks the ayah
        if (tafsir) {
            setTafsir(null);
            return;
        }
        if (menu) {
            setMenu(null);
            return;
        }
        if (marker || bar) {
            setMarker(false);
            setBar(false);
            return;
        }
        if (start.verse) setSpot(start.verse);
        setMarker(true);
        setBar(true);
    };

    useLayoutEffect(() => {
        const el = body.current;
        const container = el?.querySelector<HTMLElement>('.deen-plines.is-glyph');
        if (!el || !container) {
            setFit(null);
            return;
        }
        const lines = Array.from(container.querySelectorAll<HTMLElement>('.deen-pline'));
        if (!lines.length) return;
        const box = getComputedStyle(el);
        const contentWidth = el.clientWidth - parseFloat(box.paddingLeft) - parseFloat(box.paddingRight);
        const contentHeight = el.clientHeight - parseFloat(box.paddingTop) - parseFloat(box.paddingBottom);
        if (contentWidth <= 0 || contentHeight <= 0) return;
        const beforeSize = container.style.fontSize;
        const beforeLine = container.style.lineHeight;
        container.style.fontSize = '100px';
        let widest = 0;
        let widestGap = 0;
        for (const line of lines) {
            /* the hair of air the page's first word keeps is a fixed number of pixels, so it does
               not grow with the type and scrollWidth leaves it out: it comes off the room instead */
            const mark = line.querySelector<HTMLElement>('.qcf-word.is-page-start');
            const gap = mark ? parseFloat(getComputedStyle(mark).marginInlineEnd) || 0 : 0;
            const w = line.scrollWidth;
            if (w > widest) {
                widest = w;
                widestGap = gap;
            }
        }
        if (!widest) {
            container.style.fontSize = beforeSize;
            return;
        }
        let step = contentHeight / lines.length;
        let size = ((contentWidth - widestGap) / widest) * 100;
        /* واحدة من الطبعة: نسبة ثابتة بين حجم الحرف ومسافة السطر، فحبر السطر ما يوصلش
           للسطر اللي تحته. لو الصندوق أقصر من إنه يشيل السطور كلها بالنسبة دي، الصفحة
           كلها بتصغر مع بعضها — الحرف والمسافة — بدل ما السطور تزنق في بعضها. */
        const PRINT_PITCH = 1.85;
        size = Math.min(size, step / PRINT_PITCH);
        container.style.fontSize = `${size}px`;
        container.style.lineHeight = `${step}px`;
        /* the print fills the leaf's width and still fits fifteen lines: if the lines come out taller
           than the print's, the leaf's own top and bottom margins give way first, and only then the
           letters shrink */
        let over = el.scrollHeight - el.clientHeight;
        if (over > 0) {
            const padTop = parseFloat(box.paddingTop);
            const padBottom = parseFloat(box.paddingBottom);
            const give = Math.min(over / 2, Math.max(0, padTop - el.clientHeight * 0.02), Math.max(0, padBottom - el.clientHeight * 0.02));
            if (give > 0.5) {
                el.style.paddingTop = `${padTop - give}px`;
                el.style.paddingBottom = `${padBottom - give}px`;
                const room = el.clientHeight - parseFloat(el.style.paddingTop) - parseFloat(el.style.paddingBottom);
                step = room / lines.length;
                container.style.lineHeight = `${step}px`;
                over = el.scrollHeight - el.clientHeight;
            }
        }
        if (over > 0) size *= Math.max(0.6, el.clientHeight / (el.clientHeight + over));
        container.style.fontSize = beforeSize;
        container.style.lineHeight = beforeLine;
        setFit({ size, line: step });
    }, [page, glyphPage, fontTick, fit === null]);

    /* مقاس الصفحة بيتغير بعد الرسم (شريط التنقل، السيف-إيريا، الدوران، لوحة المفاتيح)،
       والخط بيتحسب مرة واحدة على المقاس القديم فيطلع آخر سطر مقطوع. بنعيد الحساب مع أي تغيير. */
    useEffect(() => {
        const el = body.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        let last = el.clientHeight;
        const observer = new ResizeObserver(() => {
            const now = el.clientHeight;
            if (Math.abs(now - last) < 2) return;
            last = now;
            setFontTick((tick) => tick + 1);
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [glyphPage]);

    /* fit-to-box: نقيس المحتوى الفعلي (بدون أي transform سابق) ونصغّر بنسبة واحدة */
    useEffect(() => {
        const el = body.current?.querySelector<HTMLElement>('.deen-plines');
        if (!el) {
            setLeafScale(1);
            return;
        }
        const previous = el.style.transform;
        el.style.transform = 'none';
        const box = el.getBoundingClientRect();
        let top = Infinity;
        let bottom = -Infinity;
        let left = Infinity;
        let right = -Infinity;
        for (const kid of Array.from(el.children) as HTMLElement[]) {
            const rect = kid.getBoundingClientRect();
            top = Math.min(top, rect.top);
            bottom = Math.max(bottom, rect.bottom);
            left = Math.min(left, rect.left);
            right = Math.max(right, rect.right);
        }
        el.style.transform = previous;
        const height = bottom - top;
        const width = right - left;
        if (!Number.isFinite(height) || !Number.isFinite(width) || height <= 0 || width <= 0) return;
        const ratio = Math.min(1, box.height / height, box.width / width);
        setLeafScale(Math.max(0.6, Math.min(1, Math.round(ratio * 1000) / 1000)));
    }, [fit, page, glyphPage, fontTick]);

    /* نفس الفكرة من غير أي لمسة على الشفافية: السطور بتستنى المقاس النهائي، ولو المقاس
       اتأخر (خط بطيء، شاشة بطيئة) بنسلّم بعد نص ثانية بدل ما نسيب الصفحة فاضية. */
    useEffect(() => {
        setFitWaitOver(false);
        const id = window.setTimeout(() => setFitWaitOver(true), 600);
        return () => window.clearTimeout(id);
    }, [page, glyphPage]);

    useEffect(() => {
        if (fit) setFitWaitOver(true);
    }, [fit]);

    useEffect(() => {
        let alive = true;
        const bump = () => {
            if (alive) setFontTick((tick) => tick + 1);
        };
        if (typeof document !== 'undefined' && document.fonts) {
            void document.fonts.ready.then(bump);
            document.fonts.addEventListener?.('loadingdone', bump);
        }
        return () => {
            alive = false;
            document.fonts?.removeEventListener?.('loadingdone', bump);
        };
    }, [page]);

    const verseHtml = (s: number, a: number) => {
        const fromTajweed = tajweed?.[s - 1]?.[a - 1];
        return leafInk(fromTajweed || plainVerse(s, a));
    };

    // the recorder could not open the microphone: fall back to the device bridge
    useEffect(() => {
        if (recorderListen.state.status === 'failed') setRecorderBroken(true);
    }, [recorderListen.state]);



    // the listening session ends: compare what he recited with the ayat on this page
    useEffect(() => {
        if (!hifz || hifz.phase !== 'listening') return;
        const state = listen.state;
        if (state.status === 'heard') {
            const text = verses.map((verse) => plainVerse(verse.s, verse.a)).join(' ');
            setHifz({ phase: 'result', result: checkRecitation(text, state.transcript) });
            setHifzNote(null);
            return;
        }
        if (state.status === 'empty') {
            setHifz({ phase: 'hidden' });
            setHifzNote(t('مسمعتش حاجة. اضغط «ابدأ التسميع» واقرأ بصوت أعلى.'));
            return;
        }
        if (state.status === 'denied') {
            setHifz({ phase: 'hidden' });
            setHifzNote(t('المتصفح مش سامح بالميكروفون، فمش هقدر أسمعك. اسمح بالميكروفون من إعدادات المتصفح.'));
            return;
        }
        if (state.status === 'failed') {
            /* The engine only gets here after a full round of silent restarts, so this is not a
               hiccup: keep the session on screen (the «وقف» button is still the only way out) and
               say plainly what is missing instead of dropping back to the start button. */
            setHifzNote(state.message);
        }
    }, [listen.state, hifz, verses]);

    const marksByVerse = useMemo(() => {
        if (!hifz || hifz.phase !== 'result') return null;
        let index = 0;
        return hifzVerses.map((verse) => {
            const count = tokenize(plainVerse(verse.s, verse.a)).length;
            const slice = hifz.result.marks.slice(index, index + count);
            index += count;
            return slice;
        });
    }, [hifz, hifzVerses]);

    // words written onto the page as he recites: matched in order, one word at a time, and the
    // page's own words are what is drawn, so the layout never jumps while the text fills in
    const liveByVerse = useMemo(() => {
        if (!hifz || hifz.phase !== 'listening') return null;
        const state = listen.state;
        const text = state.status === 'listening' ? `${state.heard} ${state.interim}`.trim() : '';
        const spoken = tokenize(text).map((word) => word.key);
        const perVerse = hifzVerses.map((verse) => tokenize(plainVerse(verse.s, verse.a)));
        const flat = perVerse.reduce<{ text: string; key: string }[]>((all, words) => all.concat(words), []);
        type LiveState = 'ok' | 'wrong' | 'missed' | 'pending' | 'next';
        const states: LiveState[] = flat.map(() => 'pending');
        let expected = 0;
        let said = 0;
        /* three words of slack: a word he skipped or said early must not turn the rest of the page red */
        const LOOKAHEAD = 3;
        while (expected < flat.length && said < spoken.length) {
            if (wordsMatch(flat[expected].key, spoken[said])) {
                states[expected] = 'ok';
                expected += 1;
                said += 1;
                continue;
            }
            let jump = -1;
            for (let ahead = 1; ahead <= LOOKAHEAD && expected + ahead < flat.length; ahead += 1) {
                if (wordsMatch(flat[expected + ahead].key, spoken[said])) {
                    jump = ahead;
                    break;
                }
            }
            if (jump > 0) {
                for (let index = 0; index < jump; index += 1) states[expected + index] = 'missed';
                expected += jump;
            } else {
                states[expected] = 'wrong';
                expected += 1;
                said += 1;
            }
        }
        /* the word he is on: the first one not spoken yet, drawn with the waiting outline */
        const waiting = states.indexOf('pending');
        if (waiting >= 0) states[waiting] = 'next';
        let cursor = 0;
        return perVerse.map((words) => words.map((word) => ({ text: word.text, state: states[cursor++] })));
    }, [hifz, hifzVerses, listen.state]);

    /* الكلمات كلها في سطر واحد بالترتيب، عشان نعرف الكلمة اللي عليها الدور والكلمة الغلط
       ونشغّل صوت الشيخ على الكلمة دي لوحدها */
    const liveFlat = useMemo(() => {
        if (!liveByVerse) return null;
        const out: { s: number; a: number; i: number; state: string }[] = [];
        hifzVerses.forEach((verse, index) => {
            const words = liveByVerse[index] ?? [];
            words.forEach((word, i) => out.push({ s: verse.s, a: verse.a, i, state: word.state }));
        });
        return out;
    }, [liveByVerse, hifzVerses]);

    const playedWrong = React.useRef(new Set<string>());
    React.useEffect(() => {
        if (!hifz || hifz.phase !== 'listening') {
            playedWrong.current.clear();
            stopWordAudio();
            return;
        }
        if (!liveFlat) return;
        let latest: { s: number; a: number; i: number } | null = null;
        for (const word of liveFlat) if (word.state === 'wrong') latest = word;
        if (!latest) return;
        const key = `${latest.s}:${latest.a}:${latest.i}`;
        if (playedWrong.current.has(key)) return;
        playedWrong.current.add(key);
        /* الكلمة اتسمعت غلط: صوت الشيخ عليها لوحدها فورًا */
        void playWordAudio(latest.s, latest.a, latest.i).then((ok) => {
            if (!ok) void playAyahQuiet(latest.s, latest.a);
        });
    }, [liveFlat, hifz]);

    /* five seconds of silence is not the end of the recitation: show the three words that are
       due, once, and take the line away as soon as he speaks again */
    useEffect(() => {
        if (recorderBroken) return;
        if (recorderListen.hintDue) {
            /* وقف؟ بنشغّل صوت الكلمة اللي عليها الدور نفسها، مش بنكتب أول ٣ كلمات */
            const due = liveFlat?.find((word) => word.state === 'next');
            if (due)
                void playWordAudio(due.s, due.a, due.i).then((ok) => {
                    if (!ok) void playAyahQuiet(due.s, due.a);
                });
            setHifzNote(t('واقف شوية؟ اسمع الكلمة اللي عليها الدور'));
            recorderListen.clearHint();
            return;
        }
        if (recorderListen.silentMs === 0) setHifzNote((note) => (note && note.startsWith(t('واقف شوية؟')) ? null : note));
    }, [recorderListen.hintDue, recorderListen.silentMs, recorderBroken, verses, liveFlat]);

    const reciteStats = useMemo(() => {
        const total = hifzVerses.reduce((count, verse) => count + tokenize(plainVerse(verse.s, verse.a)).length, 0);
        if (hifz?.phase === 'result') {
            return { total, ok: hifz.result.correct, wrong: hifz.result.wrong, missed: hifz.result.missed };
        }
        let ok = 0;
        let wrong = 0;
        let missed = 0;
        if (liveByVerse) {
            for (const words of liveByVerse) {
                for (const word of words) {
                    if (word.state === 'ok') ok += 1;
                    else if (word.state === 'wrong') wrong += 1;
                    else if (word.state === 'missed') missed += 1;
                }
            }
        }
        return { total, ok, wrong, missed };
    }, [hifzVerses, liveByVerse, hifz]);

    const local = useLocalReciter();

    /* the page is done: stop listening and show the score instead of listening to an empty page */
    useEffect(() => {
        if (hifz?.phase !== 'listening') return;
        const done = reciteStats.ok + reciteStats.wrong + reciteStats.missed;
        if (reciteStats.total > 0 && done >= reciteStats.total) {
            if (local.status === 'listening') void local.stop();
            else listen.stop();
        }
    }, [hifz, reciteStats, listen, local]);

    /* the same page, coloured from the on-device model's own word timings */
    const localByVerse = useMemo(() => {
        if (!hifz || hifz.phase !== 'listening' || local.status !== 'listening') return null;
        const perVerse = hifzVerses.map((verse) => tokenize(plainVerse(verse.s, verse.a)));
        const flat = perVerse.reduce<{ text: string; key: string }[]>((all, words) => all.concat(words), []);
        const states = mapWords(flat.map((word) => word.text), local.heard);
        let cursor = 0;
        return perVerse.map((words) => words.map((word) => ({ text: word.text, state: states[cursor++] })));
    }, [hifz, hifzVerses, local.status, local.heard]);

    /* the bar's wave and its «أسمعك» come from the microphone itself */
    const mic = useMicLevel(hifz?.phase === 'listening' && (local.status === 'listening' || local.status === 'idle'));
    const hearing = hifz?.phase === 'listening' && (mic.level > 0.03 || (listen.state.status === 'listening' && `${listen.state.heard}${listen.state.interim}`.trim().length > 0));

    /* the printed page: 604 pages of 15 lines, the words split where the mushaf splits them */
    const pageLines = QURAN_LINES[page - 1] ?? [];
    const startsSurah = pageLines[0]?.[0]?.[1] === 1;
    const pageSurah = pageLines[0]?.[0]?.[0] ?? 1;
    const lineItems: React.ReactNode[] = [];
    const printedLines: React.ReactNode[] = [];
    /* With the page font on the device the leaf is drawn the way the print draws it: this page's
       own glyph codes in this page's own font, word by word, so a tap still knows its ayah. */
    const coded = glyphPage === page ? QURAN_CODES[page - 1] : undefined;
    /* ست صفحات البيانات المكتوبة بتقول إنها بتبدأ سورة، والرموز بتقول إن آخر السورة اللي قبلها
       لسه عليها. لما الاتنين يختلفوا بنمشي على اللي بيترسم فعلًا (الرموز) عشان مايبقاش فيه
       عنوانين للسورة في نفس الصفحة. */
    const codedFirstKey = coded?.[0]?.[0]?.[1] ?? '';
    const codedStartsSurah = !coded || codedFirstKey.split(':')[1] === '1';
    const showPageHead = startsSurah && codedStartsSurah;
    if (coded) {
        /* the Fatiha page draws its basmala small inside the page font, so it is set here at the
           page's own size with its own marker, and its glyph line is skipped */
        const fatihaBasmala = coded[0]?.length && coded[0].every(([, key]) => key === '1:1');
        if (fatihaBasmala) {
            printedLines.push(
                <p className="deen-leaf-basmala is-fatiha" key="b-1" data-verse="1:1">
                    <span className="deen-ayah-rosette is-head">{arabicDigits(1)}</span>
                    <span className="qcf-word">{withDivineName(surahByNumber(1).ayahs[0])}</span>
                </p>,
            );
        }
        /* Surah of the word the previous line ended on. A head belongs to the line where the surah
           actually changes, not to every line that happens to start with a word of ayah 1, which
           is what doubled «سورة الكهف» and its basmala on page 293 (18:1 runs over two lines). */
        let previousLineSurah = 0;
        /* the print leaves a hair of air after the page's first word; at our fit size the
           calligrapher's own gap collapses to nothing and the first two words touch */
        let markedPageStart = false;
        coded.forEach((line, lineIndex) => {
            if (fatihaBasmala && lineIndex === 0) return;
            /* a surah that opens in the middle of the page takes its name and its basmala with it,
               on their own lines, the way the printed leaf does */
            const firstKey = line[0]?.[1] ?? '';
            const [headSurah, headAyah] = firstKey.split(':').map(Number);
            const lastKey = line[line.length - 1]?.[1] ?? firstKey;
            const lastLineSurah = Number(lastKey.split(':')[0]) || headSurah;
            const opensSurah = Boolean(headSurah) && headAyah === 1 && headSurah !== previousLineSurah;
            if (opensSurah && headSurah !== 1 && lineIndex === 0) {
                const surah = surahByNumber(headSurah);
                if (surah.basmala && headSurah !== 9) {
                    printedLines.push(
                        <p className="deen-leaf-basmala" key={`b-head-${headSurah}`}>
                            {withDivineName(surah.basmala)}
                        </p>,
                    );
                }
            }
            if (opensSurah && headSurah !== 1 && lineIndex > 0) {
                const surah = surahByNumber(headSurah);
                printedLines.push(<SurahHead n={headSurah} small key={`cart-${headSurah}-${lineIndex}`} />);
                if (surah.basmala && headSurah !== 9) {
                    printedLines.push(
                        <p className="deen-leaf-basmala" key={`b-${headSurah}-${lineIndex}`}>
                            {surah.basmala}
                        </p>,
                    );
                }
            }
            printedLines.push(
                <div className="deen-pline is-glyph" key={`g-${lineIndex}`}>
                    {line.map(([code, verseKey, isEnd, isAllah], wordIndex) => {
                        const [gs, ga] = verseKey.split(':').map(Number);
                        const current = spot.s === gs && spot.a === ga;
                        const pageStart = !markedPageStart;
                        if (pageStart) markedPageStart = true;
                        return (
                            <span
                                key={`g-${lineIndex}-${wordIndex}`}
                                className={`qcf-word${isEnd ? ' is-end' : ''}${isAllah ? ' is-allah' : ''}${current ? ' is-current' : ''}${pageStart ? ' is-page-start' : ''}`}
                                data-verse={verseKey}
                            >
                                {code}
                            </span>
                        );
                    })}
                </div>,
            );
            previousLineSurah = lastLineSurah;
        });
    }
    if (!coded)
        pageLines.forEach((line, lineIndex) => {
        printedLines.push(
            <div className="deen-pline" key={`l-${lineIndex}`}>
                {line.map(([s, a, text, ends], segIndex) => {
                    const current = spot.s === s && spot.a === a;
                    return (
                        <React.Fragment key={`${s}-${a}-${segIndex}`}>
                            <span className={`deen-leaf-ayah${current ? ' is-current' : ''}`} data-verse={`${s}:${a}`}>
                                {text}
                            </span>
                            {ends ? (
                                <span
                                    className={`deen-ayah-rosette${hifz && current ? ' is-current' : ''}`}
                                    onClick={hifz ? () => void playOne(s, a) : undefined}
                                    role={hifz ? 'button' : undefined}
                                    aria-label={hifz ? `${t('اسمع الآية')} ${ar(a)}` : undefined}
                                >
                                    {arabicDigits(a)}
                                </span>
                            ) : null}
                        </React.Fragment>
                    );
                })}
            </div>,
        );
    });
    lineItems.push(
        <div
            className={`deen-plines${coded ? ' is-glyph' : ''}`}
            key="plines"
            style={
                coded
                    ? {
                          fontFamily: `"${qcfFamily(page)}", 'KFGQPC Naskh', serif`,
                          fontSize: fit ? `${fit.size}px` : undefined,
                          lineHeight: fit ? `${fit.line}px` : undefined,
                          transform: leafScale < 1 ? `scale(${leafScale})` : undefined,
                          transformOrigin: 'top center',
                          /* أول رسمة للسطور بتبقى بالمقاس الصح، مش بمقاس مؤقت بيتغير بعد الرسم */
                          visibility: fit || fitWaitOver ? undefined : 'hidden',
                      }
                    : undefined
            }
        >
            {printedLines}
        </div>,
    );

    const leafItems: React.ReactNode[] = [];
    let shownSurah = 0;
    verses.forEach(({ s, a }, verseIndex) => {
        const surah = surahByNumber(s);
        if (s !== shownSurah && a === 1) {
            leafItems.push(
                <div className="deen-band" key={`band-${s}`}>
                    <span className="deen-band-orn" aria-hidden="true">
                        <BandOrnament />
                    </span>
                    <span className="deen-band-side">
                        <span className="deen-band-med">{`${t('الحزب')} ${arabicDigits(hizbOfPage(page))}`}</span>
                    </span>
                    <span className="deen-band-name">{`${t('سُورَةُ')} ${surahLabel(surah.name)}`}</span>
                    <span className="deen-band-side">
                        <span className="deen-band-med">{`${arabicDigits(surah.count)} ${t('آية')}`}</span>
                    </span>
                    <span className="deen-band-orn deen-band-orn-flip" aria-hidden="true">
                        <BandOrnament />
                    </span>
                </div>,
            );
            if (surah.basmala && s !== 1) {
                leafItems.push(
                    <p className="deen-leaf-basmala" key={`b-${s}`}>
                        {surah.basmala}
                    </p>,
                );
            }
        }
        shownSurah = s;
        const isCurrent = spot.s === s && spot.a === a;
        const marks: { text: string; state: string }[] | undefined = marksByVerse?.[verseIndex] ?? localByVerse?.[verseIndex] ?? liveByVerse?.[verseIndex];
        leafItems.push(
            <React.Fragment key={`v-${s}-${a}`}>
                {marks ? (
                    <span data-verse={`${s}:${a}`} className="deen-leaf-ayah is-checked">
                        {marks.map((word, index) => (
                            <span key={`${word.text}-${index}`} className={`deen-word is-${word.state}`}>
                                {word.text}{' '}
                            </span>
                        ))}
                    </span>
                ) : (
                    <span
                        data-verse={`${s}:${a}`}
                        className={`deen-leaf-ayah${isCurrent ? ' is-current' : ''}`}
                        dangerouslySetInnerHTML={{ __html: verseHtml(s, a) }}
                    />
                )}{' '}
                <span
                    className={`deen-ayah-rosette${hifz && isCurrent ? ' is-current' : ''}`}
                    onClick={hifz ? () => void playOne(s, a) : undefined}
                    onPointerDown={hifz ? (event) => event.stopPropagation() : undefined}
                    onPointerUp={hifz ? (event) => event.stopPropagation() : undefined}
                    role={hifz ? 'button' : undefined}
                    aria-label={hifz ? `${t('اسمع الآية')} ${ar(a)}` : undefined}
                >
                    {arabicDigits(a)}
                </span>{' '}
            </React.Fragment>,
        );
    });

    const khatmaTools: { label: string; icon: string; onClick: () => void }[] = [
        {
            label: t('انتقال إلى صفحة الخاتمة'),
            icon: 'khatma',
            onClick: () => {
                // the saved mark first: «حفظ علامة الخاتمة» then «انتقال» must come back to it
                const target = bookmark ?? khatma.value.pages;
                goToPage(Math.min(TOTAL_PAGES, Math.max(1, target)));
                setSheet(null);
            },
        },
        { label: t('حفظ علامة الخاتمة'), icon: 'bookmark', onClick: saveBookmark },
        {
            label: t('قرأت'),
            icon: 'check',
            onClick: () => {
                khatma.markRead(page);
                setSheet(null);
            },
        },
    ];

    const tools: { label: string; icon: string; onClick: () => void }[] = [
        { label: t('بحث'), icon: 'search', onClick: () => window.location.assign('#/quran/mushaf') },
        { label: t('حفظ علامة'), icon: 'bookmark', onClick: saveBookmark },
        {
            label: t('انتقال إلى العلامة'),
            icon: 'bookmarkOpen',
            onClick: () => {
                if (bookmark) goToPage(bookmark);
                setSheet(null);
            },
        },
        { label: t('الفهرس'), icon: 'list', onClick: () => window.location.assign('#/quran/mushaf') },
        { label: t('الأجزاء'), icon: 'grid', onClick: () => setSheet('juz') },
        { label: t('الصفحات'), icon: 'pages', onClick: () => setSheet('pages') },
        { label: t('مشاركة'), icon: 'share', onClick: sharePage },
        {
            label: t('قرأت'),
            icon: 'check',
            onClick: () => {
                khatma.markRead(page);
                setSheet(null);
            },
        },
        {
            label: t('الخاتمة'),
            icon: 'khatma',
            onClick: () => {
                goToPage(Math.min(TOTAL_PAGES, Math.max(1, khatma.value.pages + 1)));
                setSheet(null);
            },
        },
        {
            label: t('حفظ الخاتمة'),
            icon: 'bookmark',
            onClick: () => {
                khatma.update({ pages: page });
                setSheet(null);
            },
        },
    ];
    if (mode === 'khatma') {
        tools.length = 0;
        tools.push(...khatmaTools);
    }
    if (!hifz && mode !== 'khatma') {
        // right after «بحث»: the bar grows a third row on a phone and the bottom nav covers it,
        // so the button has to sit in the first row to be seen at all
        tools.splice(1, 0, {
            label: t('تسميع'),
            icon: 'hifz',
            onClick: () => {
                setHifz({ phase: 'hidden' });
                setHifzNote(null);
                setSheet(null);
                setMarker(false);
                setBar(false);
                stop();
            },
        });
    }
    if (hifz) {
        // one tool swapped for two keeps the bar at the same height, so the page never shifts
        const keep = tools.filter((tool) => tool.label !== t('مشاركة'));
        keep.push({ label: t('رجّع الكلام'), icon: 'hifz', onClick: () => { setHifz(null); setHifzFrom(null); setHifzNote(null); setSheet(null); } });
        keep.push({
            label: hifz.phase === 'listening' ? t('خلصت، صحّح') : hifz.phase === 'result' ? t('صحّح تاني') : t('ابدأ التسميع'),
            icon: 'mic',
            onClick: () => {
                setHifzNote(null);
                if (hifz.phase === 'listening') listen.stop();
                else {
                    setHifz({ phase: 'listening' });
                    listen.start();
                }
            },
        });
        tools.length = 0;
        tools.push(...keep);
    }

    return (
        <div className="deen-reader">
            <div className="deen-top">
                <span className="deen-top-juz">{`${t('الجزء')} ${JUZ_NAMES[juz - 1]}`}</span>
                <span className="deen-top-page">{arabicDigits(page)}</span>
                <span className="deen-top-surah">{`${t('سورة')} ${surahLabel(surahNow.name)}`}</span>
            </div>

            <div
                className={`deen-leaf${flip ? ' is-flipping' : ''}${hifz ? ' is-hifz-mode' : ''}${hifz && hifz.phase === 'hidden' ? ' is-hifz' : ''}${!hifz && showPageHead ? ' is-surah-start' : ''}${!hifz && startsSurah ? ' has-foot' : ''}${!hifz ? ' is-printed' : ''}`}
                ref={frame}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                role="group"
                aria-label={`${t('صفحة')} ${page} ${t('من')} ${TOTAL_PAGES}`}
                style={{ filter: `brightness(${light}%)` }}
            >
                <span className="deen-print-frame" aria-hidden="true" />
                {flip ? (
                    <canvas
                        ref={curlCanvas}
                        className="deen-curl-canvas"
                        width={curlSize.w}
                        height={curlSize.h}
                        style={{ width: `${curlSize.w / curlDpr}px`, height: `${curlSize.h / curlDpr}px` }}
                        aria-hidden="true"
                    />
                ) : null}
                {flip ? (
                    <div
                        className={`deen-flip-under is-flip-${flip.dir}${flip.anim ? ' is-flip-anim' : ''}`}
                        style={{ '--t': flip.t } as React.CSSProperties}
                        aria-hidden="true"
                    >
                        <PageGhost n={flip.dir === 'next' ? Math.min(TOTAL_PAGES, page + 1) : Math.max(1, page - 1)} />
                    </div>
                ) : null}
                <div
                    className={`deen-leaf-body${turn ? ` is-turn-${turn}` : ''}${flip ? ` is-flip is-flip-${flip.dir}${flip.anim ? ' is-flip-anim' : ''}` : ''}`}
                    data-turn={turn ?? 'none'}
                    style={flip ? ({ '--t': flip.t } as React.CSSProperties) : undefined}
                    ref={body}
                    key={page}
                >
                    {hifz && hifz.phase !== 'result' && rules ? (
                        <div
                            className="deen-leaf-rules"
                            aria-hidden="true"
                            style={{
                                top: `${rules.y}px`,
                                backgroundImage: `repeating-linear-gradient(to bottom, transparent 0px, transparent ${rules.h - 1}px, rgba(90, 63, 22, 0.17) ${rules.h - 1}px, rgba(90, 63, 22, 0.17) ${rules.h}px)`,
                            }}
                        />
                    ) : null}
                    {!hifz && showPageHead ? <SurahHead n={pageSurah} large key={`head-${page}`} /> : null}
                    {hifz ? leafItems : lineItems}
                    {!hifz && startsSurah ? (
                        <div className="deen-leaf-foot" key={`foot-${page}`}>
                            <span className="orn" aria-hidden="true" />
                            <span className="txt">وَإِنَّهُۥ لَتَنزِيلُ رَبِّ ٱلْعَٰلَمِينَ</span>
                            <span className="orn orn-r" aria-hidden="true" />
                        </div>
                    ) : null}
                    {menu ? (
                        <div
                            className={`deen-ayah-menu is-${menu.step}`}
                            style={{
                                left: `${Math.max(6, Math.min(menu.x - (menu.step === 'listen' ? 132 : 109), Math.max(6, menu.w - (menu.step === 'listen' ? 264 : 218) - 6)))}px`,
                                top: `${Math.max(
                                    6,
                                    Math.min(
                                        menu.step === 'listen' ? (menu.y - 74 < 6 ? menu.y + 24 : menu.y - 74) : menu.y + 18,
                                        Math.max(6, menu.h - (menu.step === 'listen' ? 66 : 214) - 6),
                                    ),
                                )}px`,
                            }}
                            onPointerDown={(event) => event.stopPropagation()}
                            onPointerMove={(event) => event.stopPropagation()}
                            onPointerUp={(event) => event.stopPropagation()}
                        >
                            {menu.step === 'listen' ? (
                                <div className="deen-ayah-menu-listen-box">
                                <div className="deen-ayah-menu-row">
                                    <button
                                        type="button"
                                        className="deen-ayah-menu-listen"
                                        disabled={menu.busy}
                                        onClick={() => {
                                            setMenu({ ...menu, busy: true });
                                            void playOne(menu.s, menu.a).then((ok) => {
                                                setMenu((current) => (current && current.step === 'listen' ? (ok ? null : { ...current, busy: false }) : current));
                                            });
                                        }}
                                    >
                                        {menu.busy ? t('بيتشغّل…') : t('اسمع')}
                                    </button>
                                    <button type="button" className="deen-ayah-menu-tafsir" onClick={() => openTafsir(menu.s, menu.a)}>
                                        {t('التفسير')}
                                    </button>
                                    <button
                                        type="button"
                                        className="deen-ayah-menu-tafsir"
                                        onClick={() => {
                                            setHifzFrom({ s: menu.s, a: menu.a });
                                            setMenu(null);
                                            setHifzNote(null);
                                            local.reset();
                                            setHifz({ phase: 'listening' });
                                            listen.start();
                                        }}
                                    >
                                        {t('سمّع من هنا')}
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    className="deen-ayah-menu-reciter"
                                    onClick={() => setMenu({ ...menu, step: 'reciters', busy: false })}
                                >
                                    {`${t('القارئ')}: ${reciter.name} ›`}
                                </button>
                                </div>
                            ) : (
                                <>
                                    <p className="deen-ayah-menu-title">{`${t('آية')} ${arabicDigits(menu.a)} ${t('· اختر القارئ')}`}</p>
                                    <div className="deen-ayah-menu-list">
                                        {RECITERS.map((item) => (
                                            <button
                                                key={item.id}
                                                type="button"
                                                className={`deen-ayah-menu-item${item.id === reciter.id ? ' is-current' : ''}`}
                                                onClick={() => {
                                                    update({ reciter: item.id });
                                                    setMenu(null);
                                                    void playOne(menu.s, menu.a, item.id);
                                                }}
                                            >
                                                <span>{item.name}</span>
                                                <ReciterAvatar id={item.id} name={item.name} size={26} />
                                            </button>
                                        ))}
                                    </div>
                                </>
                            )}
                        </div>
                    ) : null}
                    {tafsir ? (
                        <div
                            className="deen-tafsir"
                            role="dialog"
                            aria-label={t('التفسير')}
                            onPointerDown={(event) => event.stopPropagation()}
                            onPointerMove={(event) => event.stopPropagation()}
                            onPointerUp={(event) => event.stopPropagation()}
                        >
                            <p className="deen-tafsir-head">
                                {`${t('سورة')} ${surahLabel(surahByNumber(tafsir.s).name)} · ${
                                    tafsir.span && tafsir.span.includes('-')
                                        ? `الآيات ${arabicDigits(tafsir.span.split('-')[0])}-${arabicDigits(tafsir.span.split('-')[1])}`
                                        : `الآية ${arabicDigits(tafsir.a)}`
                                }`}
                            </p>
                            <div className="deen-tafsir-scroll">
                                {tafsir.status === 'loading' ? <p className="deen-tafsir-body is-muted">{t('جارٍ جلب التفسير…')}</p> : null}
                                {tafsir.status === 'error' ? (
                                    <p className="deen-tafsir-body is-error">{isOffline() ? t(OFFLINE_TEXT) : t('تعذر جلب التفسير الآن. تأكد من الاتصال بالإنترنت ثم حاول مرة أخرى.')}</p>
                                ) : null}
                                {tafsir.status === 'ready' ? <p className="deen-tafsir-body">{tafsir.text}</p> : null}
                            </div>
                            <p className="deen-tafsir-src">{t('التفسير الميسر · مجمع الملك فهد لطباعة المصحف الشريف · عبر Quran.com وalquran.cloud')}</p>
                        </div>
                    ) : null}
                    {marker ? (
                        <div className="deen-marker" role="status">
                            <p className="deen-marker-top">{`${t('الجزء')} ${JUZ_NAMES[juz - 1]} ${t('· الحزب')} ${arabicDigits(hizb)}`}</p>
                            <p className="deen-marker-page">{`${t('صفحة')} ${arabicDigits(page)}`}</p>
                            <div className="deen-spread" aria-hidden="true">
                                <span className={`deen-spread-leaf${side === 'right' ? ' is-lit' : ''}`} />
                                <span className="deen-spread-spine" />
                                <span className={`deen-spread-leaf${side === 'left' ? ' is-lit' : ''}`} />
                            </div>
                            <p className="deen-marker-side">{side === 'right' ? t('الصفحة على اليمين') : t('الصفحة على الشمال')}</p>
                            <button
                                type="button"
                                className="deen-marker-play"
                                onPointerDown={(event) => event.stopPropagation()}
                                onPointerUp={(event) => event.stopPropagation()}
                                onClick={(event) => {
                                    event.stopPropagation();
                                    setMarker(false);
                                    setSheet('actions');
                                }}
                            >
                                {t('اسمع التلاوة')}
                            </button>
                        </div>
                    ) : null}
                </div>
            </div>

            {hifz && hifz.phase === 'result' ? (
                <div className="deen-hifz-score" role="status">
                    <p className="deen-hifz-count">
                        {ar(hifz.result.correct)} من {ar(hifz.result.total)} كلمة صح · {ar(hifz.result.score)}٪
                        {hifz.result.wrong ? ` · ${ar(hifz.result.wrong)} ${t('غلط')}` : ''}
                        {hifz.result.missed ? ` · ${ar(hifz.result.missed)} ${t('ناقص')}` : ''}
                    </p>
                    <p className="deen-hifz-sub">{t('المقارنة على الكلمات اللي اتعرّف عليها من كلامك، مش على نطقك ولا تجويدك.')}</p>
                </div>
            ) : null}
            {hifzNote ? <Note>{hifzNote}</Note> : null}
            {error ? <Note>{error}</Note> : null}

            <p className="deen-read-line">
                {`${t('صفحة')} ${ar(page)} ${t('من')} ${ar(TOTAL_PAGES)} · ${t('فاضل')} ${ar(Math.max(0, TOTAL_PAGES - page))}`}
                {mode === 'khatma' && khatmaRead > 0
                    ? ` · ${t('الخاتمة')} ${ar(khatmaRead)}/${ar(TOTAL_PAGES)}`
                    : ''}
            </p>

            {mode === 'khatma' ? (
                <div className="deen-khatma-bar">
                    {khatmaTools.map((tool) => (
                        <button key={tool.label} type="button" className="deen-khatma-bar-item" onClick={tool.onClick}>
                            <ToolIcon name={tool.icon} />
                            <span>{tool.label}</span>
                        </button>
                    ))}
                </div>
            ) : null}

            {hifz ? (
                <ReciteBar
                    phase={hifz.phase}
                    stats={reciteStats}
                    bars={mic.bars}
                    hearing={hearing}
                    local={local}
                    onStartOnline={() => {
                        setHifzNote(null);
                        local.reset();
                        setHifz({ phase: 'listening' });
                        listen.start();
                    }}
                    onStartLocal={() => {
                        setHifzNote(null);
                        setHifz({ phase: 'listening' });
                        void local.start();
                    }}
                    onStopLocal={() => {
                        local.reset();
                        setHifz({ phase: 'hidden' });
                    }}
                    onStop={() => {
                        if (local.status === 'listening') void local.stop();
                        else listen.stop();
                    }}
                    onExit={() => {
                        local.reset();
                        setHifz(null);
                        setHifzFrom(null);
                        setHifzNote(null);
                        setSheet(null);
                    }}
                />
            ) : null}

            <div className="deen-bottom" hidden={!bar}>
                <div className="deen-tools">
                    {tools.map((tool) => (
                        <button key={tool.label} type="button" className="deen-tool" onClick={tool.onClick}>
                            <ToolIcon name={tool.icon} />
                            <span>{tool.label}</span>
                        </button>
                    ))}
                    <label className="deen-tool deen-tool-light">
                        <ToolIcon name="sun" />
                        {hifz && hifz.phase !== 'result' ? (
                            <span className="deen-hifz-hint">{t('الصوت بيتبعت لخدمة التعرف على الكلام في المتصفح.')}</span>
                        ) : (
                            <input
                                type="range"
                                min={35}
                                max={100}
                                value={light}
                                onChange={(event) => setLightAndStore(Number(event.target.value))}
                                aria-label={t('سطوع الصفحة')}
                            />
                        )}
                    </label>
                </div>
            </div>

            {sheet ? (
                <div className="deen-sheet-backdrop" onClick={() => setSheet(null)}>
                    <div className="deen-sheet" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
                        {sheet === 'actions' ? (
                            <>
                                <p className="deen-sheet-title">{`${t('سورة')} ${surahLabel(surahNow.name)} ${t('· الآية')} ${ar(spot.a)}`}</p>
                                <p className="deen-sheet-sub">{reciter.name}</p>
                                <div className="deen-sheet-actions">
                                    <button
                                        type="button"
                                        className="deen-button"
                                        onClick={() => {
                                            if (playing) {
                                                stop();
                                                setSheet(null);
                                            } else {
                                                startPlaying();
                                            }
                                        }}
                                    >
                                        {playing ? t('إيقاف') : t('اسمع')}
                                    </button>
                                    <button type="button" className="deen-button deen-button-ghost" onClick={() => setSheet('reciters')}>
                                        {t('شغل')}
                                    </button>
                                </div>
                            </>
                        ) : null}

                        {sheet === 'reciters' ? (
                            <>
                                <p className="deen-sheet-title">{t('اختر القارئ')}</p>
                                <p className="deen-sheet-sub">{`${t('التشغيل من الآية')} ${ar(spot.a)}`}</p>
                                <div className="deen-reciter-list">
                                    {RECITERS.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            className={`deen-reciter-item${item.id === reciter.id ? ' is-current' : ''}`}
                                            onClick={() => {
                                                update({ reciter: item.id });
                                                startPlaying(item.id);
                                            }}
                                        >
                                            <span>{item.name}</span>
                                            {item.id === reciter.id ? <span className="deen-reciter-flag">{t('الحالي')}</span> : null}
                                        </button>
                                    ))}
                                </div>
                            </>
                        ) : null}

                        {sheet === 'juz' ? (
                            <>
                                <p className="deen-sheet-title">{t('الأجزاء')}</p>
                                <div className="deen-juz-grid">
                                    {JUZ_NAMES.map((name, index) => (
                                        <button
                                            key={name}
                                            type="button"
                                            className={`deen-juz${juz === index + 1 ? ' is-current' : ''}`}
                                            onClick={() => {
                                                goToPage(pageOfJuz(index + 1));
                                                setSheet(null);
                                            }}
                                        >
                                            {arabicDigits(index + 1)}
                                        </button>
                                    ))}
                                </div>
                            </>
                        ) : null}

                        {sheet === 'pages' ? (
                            <>
                                <p className="deen-sheet-title">{t('الصفحات')}</p>
                                <p className="deen-sheet-sub">{`${t('من')} ${arabicDigits(1)} ${t('إلى')} ${arabicDigits(TOTAL_PAGES)}`}</p>
                                <form
                                    className="deen-page-form"
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        const target = Number(pageInput.replace(/[^0-9٠-٩]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
                                        if (target) goToPage(target);
                                        setSheet(null);
                                    }}
                                >
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        value={pageInput}
                                        onChange={(event) => setPageInput(event.target.value)}
                                        placeholder={t('رقم الصفحة')}
                                        aria-label={t('رقم الصفحة')}
                                    />
                                    <button type="submit" className="deen-button">
                                        {t('انتقال')}
                                    </button>
                                </form>
                            </>
                        ) : null}
                    </div>
                </div>
            ) : null}
        </div>
    );
}

function ToolIcon({ name }: { name: string }) {
    const paths: Record<string, React.ReactNode> = {
        search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
        bookmark: <path d="M7 4h10v16l-5-4-5 4z" />,
        bookmarkOpen: <path d="M7 4h10v16l-5-4-5 4z" strokeDasharray="2 2" />,
        list: <><path d="M4 6h16M4 12h16M4 18h10" /></>,
        grid: <><rect x="4" y="4" width="6" height="6" /><rect x="14" y="4" width="6" height="6" /><rect x="4" y="14" width="6" height="6" /><rect x="14" y="14" width="6" height="6" /></>,
        pages: <><rect x="6" y="3" width="12" height="18" rx="2" /><path d="M9 8h6M9 12h6" /></>,
        share: <><circle cx="7" cy="12" r="2.4" /><circle cx="17" cy="6" r="2.4" /><circle cx="17" cy="18" r="2.4" /><path d="M9 11l6-4M9 13l6 4" /></>,
        sun: <><circle cx="12" cy="12" r="4" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4" /></>,
        hifz: <><path d="M4 6h16M4 12h10M4 18h7" /><path d="M17 13v6M17 13l3 1.5-3 1.5" /></>,
        mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6" /></>,
        check: <path d="M5 13l4 4L19 7" />,
        stop: <rect x="7" y="7" width="10" height="10" rx="2" />,
        khatma: <><path d="M4 5h7a3 3 0 0 1 3 3v11a3 3 0 0 0-3-3H4z" /><path d="M20 5h-3a3 3 0 0 0-3 3v11a3 3 0 0 1 3-3h3z" /></>,
    };
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                {paths[name] ?? null}
            </g>
        </svg>
    );
}

/** الخاتمة reader: the same page renderer, with its own position and its own three controls. */
export function KhatmaReader() {
    return <MushafRead mode="khatma" />;
}
