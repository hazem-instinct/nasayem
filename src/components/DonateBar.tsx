import React from 'react';
import { DONATE } from '../data/donate';
import { t } from '../lib/i18n';

/** شريط تبرع هادي تحت الهيدر: بيدوس عليه فينسخ الرقم ويطلع تنبيه صغير. */
export default function DonateBar() {
    const [copied, setCopied] = React.useState(false);
    const timer = React.useRef<number | null>(null);

    React.useEffect(() => () => {
        if (timer.current) window.clearTimeout(timer.current);
    }, []);

    const copy = async () => {
        let done = false;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(DONATE.number);
                done = true;
            }
        } catch {
            done = false;
        }
        if (!done) {
            /* متصفحات قديمة أو WebView من غير صلاحية الحافظة */
            try {
                const box = document.createElement('textarea');
                box.value = DONATE.number;
                box.setAttribute('readonly', '');
                box.style.cssText = 'position:fixed;top:-1000px;opacity:0';
                document.body.appendChild(box);
                box.select();
                done = document.execCommand('copy');
                box.remove();
            } catch {
                done = false;
            }
        }
        if (!done) return;
        setCopied(true);
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopied(false), 2200);
    };

    return (
        <button type="button" className="deen-donate" onClick={copy} aria-label={`${DONATE.label} — ${DONATE.number}`}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
                <path d="M12 20.3S4.6 15.9 4.6 10.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.4 2.8c0 5.5-7.4 9.9-7.4 9.9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            </svg>
            <span className="deen-donate-label">{t(DONATE.label)}</span>
            <span className="deen-donate-number" dir="ltr">{DONATE.number}</span>
            <span className="deen-donate-copied" aria-live="polite">{copied ? t(DONATE.copied) : ''}</span>
        </button>
    );
}
