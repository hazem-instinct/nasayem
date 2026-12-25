import React from 'react';
import { t } from '../lib/i18n';
import { GUIDE_VARIANT, tourFor, type GuideVariant } from '../data/tour';

/* شرح الصفحات: شخصية صغيرة من هوية التطبيق (فانوس أو هلال) بتظهر أول مرة
   في كل صفحة، تقول جملة واحدة، وتختفي باللمس أو بعد ٦ ثواني.
   مفيش صوت، ومابتغطيش المحتوى: الصندوق كله pointer-events: none ما عدا الفقاعة. */
const SEEN_KEY = 'deen.tour.v1';

function readSeen(): string[] {
    try {
        const raw = window.localStorage.getItem(SEEN_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : [];
    } catch {
        return [];
    }
}

function markSeen(path: string) {
    try {
        const seen = readSeen();
        if (!seen.includes(path)) {
            seen.push(path);
            window.localStorage.setItem(SEEN_KEY, JSON.stringify(seen.slice(-200)));
        }
    } catch {
        /* private mode */
    }
}

export function resetTour() {
    try {
        window.localStorage.removeItem(SEEN_KEY);
    } catch {
        /* ignore */
    }
}

function currentPath(): string {
    const hash = window.location.hash || '';
    const raw = hash.replace(/^#/, '').split('?')[0];
    return raw || '/';
}

function variantNow(): GuideVariant {
    try {
        const param = new URLSearchParams(window.location.search).get('guide');
        if (param === 'moon' || param === 'lantern') return param;
    } catch {
        /* ignore */
    }
    return GUIDE_VARIANT;
}

function Lantern() {
    return (
        <svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true" focusable="false" className="deen-guide-art">
            <path d="M32 4v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
            <path d="M24 12h16l-2.5 4h-11z" fill="currentColor" opacity="0.55" />
            <path d="M22 18h20l4 6v22a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V24z" fill="currentColor" opacity="0.14" />
            <path d="M22 18h20l4 6v22a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V24z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M26 50v4M38 50v4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
            <circle cx="32" cy="34" r="6.5" fill="currentColor" opacity="0.85" className="deen-guide-flame" />
            <circle cx="32" cy="34" r="11" fill="currentColor" opacity="0.12" className="deen-guide-glow" />
            <path d="M18 24h-4M46 24h4M18 38h-4M46 38h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity="0.35" />
        </svg>
    );
}

function Moon() {
    return (
        <svg viewBox="0 0 64 64" width="52" height="52" aria-hidden="true" focusable="false" className="deen-guide-art">
            <path
                d="M38 10a22 22 0 1 0 14 33 17 17 0 0 1-14-33z"
                fill="currentColor"
                opacity="0.16"
            />
            <path
                d="M38 10a22 22 0 1 0 14 33 17 17 0 0 1-14-33z"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinejoin="round"
            />
            <path d="M44 14l1.6 3.4L49 19l-3.4 1.6L44 24l-1.6-3.4L39 19l3.4-1.6z" fill="currentColor" className="deen-guide-star-a" />
            <path d="M52 32l1.1 2.3 2.3 1.1-2.3 1.1L52 39l-1.1-2.5-2.3-1.1 2.3-1.1z" fill="currentColor" opacity="0.75" className="deen-guide-star-b" />
            <circle cx="26" cy="46" r="1.6" fill="currentColor" opacity="0.5" />
            <circle cx="20" cy="24" r="1.2" fill="currentColor" opacity="0.4" />
        </svg>
    );
}

export default function Guide() {
    const [path, setPath] = React.useState<string>(() => currentPath());
    const [line, setLine] = React.useState<string | null>(null);
    const [variant, setVariant] = React.useState<GuideVariant>(() => variantNow());
    const timer = React.useRef<number | null>(null);

    const hide = React.useCallback((mark: boolean) => {
        if (mark) markSeen(currentPath());
        if (timer.current) window.clearTimeout(timer.current);
        setLine(null);
    }, []);

    React.useEffect(() => {
        const onHash = () => setPath(currentPath());
        window.addEventListener('hashchange', onHash);
        return () => window.removeEventListener('hashchange', onHash);
    }, []);

    React.useEffect(() => {
        const text = tourFor(path);
        setVariant(variantNow());
        if (!text) {
            setLine(null);
            return;
        }
        const seen = readSeen();
        const key = path.split('?')[0].replace(/\/+$/, '') || '/';
        if (seen.includes(key) || seen.includes(path)) {
            setLine(null);
            return;
        }
        setLine(t(text));
        /* بنسجّلها مرة واحدة عند العرض: الشرح ميتكررش بعد كده أبدًا */
        markSeen(key);
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => hide(true), 6000);
        return () => {
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, [path, hide]);

    if (!line) return null;

    return (
        <div className="deen-guide" dir="rtl">
            <button type="button" className="deen-guide-bubble" onClick={() => hide(true)} aria-label={line}>
                <span className="deen-guide-text">{line}</span>
                <span className="deen-guide-tap">{t('دوس تقفلها')}</span>
            </button>
            <button type="button" className="deen-guide-char" onClick={() => hide(true)} aria-hidden="true" tabIndex={-1}>
                {variant === 'moon' ? <Moon /> : <Lantern />}
            </button>
        </div>
    );
}
