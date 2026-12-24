import React from 'react';
import { Link } from '../shim';
import { useParams } from 'react-router-dom';
import { ar } from '../lib/format';
import { ADHKAR, DUAS } from '../data';
import { t, t2 } from '../lib/i18n';
import { readSheikh } from '../lib/adhkarAudio';

/* ذكر واحد في الشاشة، بالشكل اللي حازم بعته: كارت أخضر غامق، إطار ذهبي رفيع، نص كبير مشكّل،
   وسيلويت مسجد مرسوم. بيتنقل لوحده كل ٦٠ ثانية، وبيقف أول ما يلمس الشاشة عشان يعدّ. */

type Kind = 'morning' | 'evening' | 'dua';

type Item = { text: string; repeat: number; label?: string };

const SECONDS = 60;

/** كل الأدعية اللي في حصن المسلم، كل واحد ومعاه اسم بابه. */
function duaItems(): Item[] {
    const out: Item[] = [];
    for (const chapter of DUAS.chapters) {
        for (const item of chapter.items) {
            if (item.text && item.text.trim()) out.push({ text: item.text, repeat: item.repeat || 1, label: chapter.title });
        }
    }
    return out;
}

function itemsFor(kind: Kind): Item[] {
    const abbad = readSheikh() === 'abbad';
    const morning = abbad ? ADHKAR.morningAbbad : ADHKAR.morning;
    const evening = abbad ? ADHKAR.eveningAbbad : ADHKAR.evening;
    if (kind === 'morning') return morning.map((item) => ({ text: item.text, repeat: item.repeat }));
    if (kind === 'evening') return evening.map((item) => ({ text: item.text, repeat: item.repeat }));
    return duaItems();
}

function titleFor(kind: Kind) {
    if (kind === 'morning') return t('أذكار الصباح');
    if (kind === 'evening') return t('أذكار المساء');
    return t('أدعية');
}

/** نجمة ثمانية، والزخرفة الركنية، وسيلويت المسجد — كلها مرسومة هنا، مفيش صور من برّه. */
function Star() {
    return (
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="deen-focus-star">
            <path d="M12 1.6l1.9 4.4 4.4-1.9-1.9 4.4 4.4 1.9-4.4 1.9 1.9 4.4-4.4-1.9L12 22.4l-1.9-4.4-4.4 1.9 1.9-4.4L3.2 13.6l4.4-1.9-1.9-4.4 4.4 1.9z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
            <circle cx="12" cy="12" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.1" />
        </svg>
    );
}

function CornerFlourish({ flip }: { flip?: boolean }) {
    return (
        <svg viewBox="0 0 120 120" aria-hidden="true" className={`deen-focus-corner${flip ? ' is-flip' : ''}`}>
            <path d="M4 4h54M4 4v54" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M14 14h30M14 14v30" fill="none" stroke="currentColor" strokeWidth="0.9" strokeLinecap="round" opacity="0.75" />
            <path d="M22 46c10 0 16-6 16-16 0-4-3-7-6-7s-5 2-5 5 2 5 5 5" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
            <path d="M46 22c0 10-6 16-16 16" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
        </svg>
    );
}

function Mosque() {
    return (
        <svg viewBox="0 0 200 140" aria-hidden="true" className="deen-focus-mosque">
            <g fill="currentColor">
                <path d="M100 18c14 12 24 26 24 42 0 12-8 22-24 22s-24-10-24-22c0-16 10-30 24-42z" />
                <path d="M92 8h16v10H92z" />
                <path d="M100 2c4 3 6 5 6 8h-12c0-3 2-5 6-8z" />
                <path d="M46 52c6 5 9 12 9 19 0 6-4 11-9 11s-9-5-9-11c0-7 3-14 9-19z" />
                <path d="M42 44h8v8h-8z" />
                <path d="M154 52c6 5 9 12 9 19 0 6-4 11-9 11s-9-5-9-11c0-7 3-14 9-19z" />
                <path d="M150 44h8v8h-8z" />
                <path d="M30 82h140v58H30z" />
                <path d="M60 96c0-10 8-18 18-18s18 8 18 18v44H60z" opacity="0.55" />
                <path d="M104 96c0-10 8-18 18-18s18 8 18 18v44h-36z" opacity="0.55" />
            </g>
        </svg>
    );
}

export default function DhikrFocus() {
    const params = useParams<{ kind?: string }>();
    const raw = (params.kind || 'morning') as Kind;
    const kind: Kind = raw === 'evening' || raw === 'dua' ? raw : 'morning';
    const items = React.useMemo(() => itemsFor(kind), [kind]);

    const [index, setIndex] = React.useState(0);
    const [left, setLeft] = React.useState(SECONDS);
    const [paused, setPaused] = React.useState(false);
    const [counts, setCounts] = React.useState<Record<number, number>>({});

    const item = items[Math.min(index, items.length - 1)];
    const count = counts[index] ?? 0;
    const repeat = item?.repeat ?? 1;
    const finished = count >= repeat;

    const next = React.useCallback(() => {
        setIndex((value) => (value + 1) % items.length);
        setLeft(SECONDS);
    }, [items.length]);

    React.useEffect(() => {
        setIndex(0);
        setLeft(SECONDS);
        setCounts({});
    }, [kind]);

    /* العدّاد بيتحرك مرة كل ثانية، وبيوقف أول ما يلمس الشاشة */
    React.useEffect(() => {
        if (paused) return;
        const timer = window.setInterval(() => {
            setLeft((value) => {
                if (value > 1) return value - 1;
                next();
                return SECONDS;
            });
        }, 1000);
        return () => window.clearInterval(timer);
    }, [paused, next]);

    const tapCard = () => {
        if (!paused) setPaused(true);
    };

    const countOne = (event: React.MouseEvent) => {
        event.stopPropagation();
        setPaused(true);
        setCounts((all) => ({ ...all, [index]: Math.min(repeat, (all[index] ?? 0) + 1) }));
    };

    const markDone = (event: React.MouseEvent) => {
        event.stopPropagation();
        setCounts((all) => ({ ...all, [index]: repeat }));
        next();
    };

    React.useEffect(() => {
        document.body.classList.add('deen-focusing');
        return () => document.body.classList.remove('deen-focusing');
    }, []);

    /* الكارت بيملا اللي بين سطر الرجوع وشريط التنقل، أيًا كان مقاس الشاشة */
    const cardRef = React.useRef<HTMLDivElement | null>(null);
    const [cardHeight, setCardHeight] = React.useState<number | null>(null);
    React.useEffect(() => {
        const fit = () => {
            const card = cardRef.current;
            if (!card) return;
            const nav = document.querySelector('.deen-bottomnav') as HTMLElement | null;
            const navHeight = nav ? nav.offsetHeight : 0;
            const top = card.getBoundingClientRect().top;
            setCardHeight(Math.max(320, Math.round(window.innerHeight - navHeight - top - 8)));
        };
        fit();
        const again = window.setTimeout(fit, 350);
        window.addEventListener('resize', fit);
        return () => {
            window.clearTimeout(again);
            window.removeEventListener('resize', fit);
        };
    }, []);

    /* النص بيكبر لوحده: بيبدأ كبير، وبنقيسه لحد أكبر حجم يخليه يدخل كله في المساحة بين
       العنوان والأزرار، بحد أقصى معقول عشان الذكر الطويل يفضل مقروء */
    const textRef = React.useRef<HTMLParagraphElement | null>(null);
    const [fontSize, setFontSize] = React.useState(26);
    React.useLayoutEffect(() => {
        const el = textRef.current;
        const card = cardRef.current;
        if (!el || !card) return;
        const foot = card.querySelector('.deen-focus-foot') as HTMLElement | null;
        const head = card.querySelector('.deen-focus-head') as HTMLElement | null;
        const label = card.querySelector('.deen-focus-label') as HTMLElement | null;
        const top = (label ?? head ?? card).getBoundingClientRect().bottom;
        const bottom = foot ? foot.getBoundingClientRect().top : card.getBoundingClientRect().bottom - 70;
        const room = Math.max(120, bottom - top - 28);
        const fits = (size: number) => {
            el.style.fontSize = `${size}px`;
            return el.scrollHeight <= room && el.scrollWidth <= el.clientWidth + 1;
        };
        let lo = 15;
        let hi = 50;
        let best = lo;
        for (let step = 0; step < 9; step += 1) {
            const mid = Math.round((lo + hi) / 2);
            if (fits(mid)) {
                best = mid;
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
            if (lo > hi) break;
        }
        setFontSize(best);
    }, [index, kind, cardHeight]);

    const progress = Math.max(0, Math.min(1, left / SECONDS));
    const remaining = items.length - Object.keys(counts).filter((key) => (counts[Number(key)] ?? 0) >= (items[Number(key)]?.repeat ?? 1)).length;

    return (
        <>
            <div className="deen-focus-tabs">
                <Link to="/adhkar" className="deen-focus-back">
                    {t('رجوع')}
                </Link>
                <span className="deen-focus-remaining">
                    {ar(Math.max(0, remaining))} {t('فاضل')} · {ar(index + 1)}/{ar(items.length)}
                </span>
            </div>

            <div className={`deen-focus${paused ? ' is-paused' : ''}`} onClick={tapCard} role="presentation">
                <div className="deen-focus-card" ref={cardRef} style={cardHeight ? { height: `${cardHeight}px` } : undefined}>
                    <CornerFlourish />
                    <CornerFlourish flip />
                    <header className="deen-focus-head">
                        <span className="deen-focus-title">{titleFor(kind)}</span>
                        <Star />
                    </header>
                    {item?.label ? <p className="deen-focus-label">{item.label}</p> : null}
                    <p className="deen-focus-text" ref={textRef} style={{ fontSize: `${fontSize}px` }}>
                        {item?.text}
                    </p>
                    <Mosque />
                    <div className="deen-focus-foot" onClick={(event) => event.stopPropagation()}>
                        <button type="button" className={`deen-focus-count${finished ? ' is-done' : ''}`} onClick={countOne}>
                            {repeat > 1 ? `${ar(count)} / ${ar(repeat)}` : finished ? t('تم') : t('عدّ')}
                        </button>
                        <button type="button" className="deen-focus-done" onClick={markDone}>
                            {t('تم')}
                        </button>
                        <button type="button" className={`deen-focus-play${paused ? '' : ' is-on'}`} onClick={() => setPaused((value) => !value)}>
                            {paused ? t('تشغيل') : t2(`بيتنقل لوحده · ${ar(left)} ث`, `auto · ${ar(left)}s`)}
                        </button>
                    </div>
                    <div className="deen-focus-timer" aria-hidden="true">
                        <span style={{ width: `${progress * 100}%` }} />
                    </div>
                </div>
            </div>

            {paused ? null : (
                <p className="deen-focus-hint">{t('لمس الشاشة يوقف التنقل عشان تعدّ بنفسك')}</p>
            )}
        </>
    );
}
