import React from 'react';
import { DONATE } from '../data/donate';
import { t } from '../lib/i18n';

/** شريط دعم هادي تحت الهيدر: بيفتح شيت فيه طرق الدعم، والدوس على طريقة بينسخ رقمها. */
export default function DonateBar() {
    const [open, setOpen] = React.useState(false);
    const [copiedId, setCopiedId] = React.useState<string | null>(null);
    const timer = React.useRef<number | null>(null);

    React.useEffect(() => () => {
        if (timer.current) window.clearTimeout(timer.current);
    }, []);

    React.useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open]);

    const copy = async (id: string, value: string) => {
        let done = false;
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(value);
                done = true;
            }
        } catch {
            done = false;
        }
        if (!done) {
            /* متصفحات قديمة أو WebView من غير صلاحية الحافظة */
            try {
                const box = document.createElement('textarea');
                box.value = value;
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
        setCopiedId(id);
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => setCopiedId(null), 2400);
    };

    return (
        <>
            <button type="button" className="deen-donate" onClick={() => setOpen(true)} aria-haspopup="dialog">
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
                    <path d="M12 20.3S4.6 15.9 4.6 10.4A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.4 2.8c0 5.5-7.4 9.9-7.4 9.9z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
                <span className="deen-donate-label">{t(DONATE.label)}</span>
                <span className="deen-donate-more" aria-hidden="true">›</span>
            </button>

            {open ? (
                <div className="deen-dback" onClick={() => setOpen(false)}>
                    <div
                        className="deen-dsheet"
                        role="dialog"
                        aria-modal="true"
                        aria-label={t(DONATE.label)}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <p className="deen-dtitle">{t(DONATE.label)}</p>
                        {DONATE.methods.map((m) => (
                            <button key={m.id} type="button" className="deen-drow" onClick={() => copy(m.id, m.value)}>
                                <span className="deen-dname">{t(m.name)}</span>
                                <span className="deen-dvalue" dir="ltr">{m.value}</span>
                                <span className="deen-dhint" aria-live="polite">
                                    {copiedId === m.id ? t(DONATE.copied) : t(DONATE.hint)}
                                </span>
                            </button>
                        ))}
                        <p className="deen-dnote">{t(DONATE.note)}</p>
                        <p className="deen-dcredits">
                            {t(DONATE.creatorLabel)}: <b>{DONATE.creator}</b>
                        </p>
                        <button type="button" className="deen-dclose" onClick={() => setOpen(false)}>{t('إغلاق')}</button>
                    </div>
                </div>
            ) : null}
        </>
    );
}
