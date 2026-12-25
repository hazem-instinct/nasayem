import React from 'react';
import { Link } from '../shim';
import { Card } from './ui';
import { ar, clockText } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import type { useWird } from '../lib/wird';

/** كارت ورد النهاردة: نفس الكارت في الرئيسية وفي صفحة الأوراد.
 *  الورد بيتحدد لوحده من ترتيب الأيام، ومفيش اختيار بإيد المستخدم.
 *  العدّ من الفجر للمغرب، وعدّاد بدوسة واحدة أو ضغطة مطوّلة بعشرة،
 *  و«انتهيت من الورد» بتعلّم اليوم خلص. بعد المغرب الكارت بيقول إن الوقت خلص. */
export default function WirdCard({ wird, compact = false }: { wird: ReturnType<typeof useWird>; compact?: boolean }) {
    const { wird: today, count, done, add, finish, reset, phase, fajr, maghrib } = wird;
    const timer = React.useRef<number | null>(null);
    const longPressed = React.useRef(false);
    const progress = Math.min(1, count / Math.max(1, today.target));
    const open = phase === 'open';

    const start = () => {
        longPressed.current = false;
        timer.current = window.setTimeout(() => {
            longPressed.current = true;
            add(10);
        }, 450);
    };
    const stop = () => {
        if (timer.current) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
        if (!longPressed.current) add(1);
    };
    React.useEffect(() => () => {
        if (timer.current) window.clearTimeout(timer.current);
    }, []);

    return (
        <Card className={`deen-next is-gold deen-wird${compact ? ' deen-wird-home' : ''}`}>
            <p className="deen-next-label">{t('ورد النهاردة')}</p>
            <p className="deen-wird-title">{t(today.title)}</p>
            {compact ? null : <p className="deen-wird-text">{t(today.text)}</p>}

            <div className="deen-wird-bar" role="progressbar" aria-valuemin={0} aria-valuemax={today.target} aria-valuenow={Math.min(count, today.target)}>
                <span style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="deen-wird-count">
                {ar(Math.min(count, today.target))} / {ar(today.target)} {t(today.unit)}
            </p>

            {done ? <p className="deen-wird-done">{t('خلصته النهاردة ✓')}</p> : null}

            {open && !done ? (
                <>
                    <button
                        type="button"
                        className="deen-wird-tap"
                        onPointerDown={start}
                        onPointerUp={stop}
                        onPointerLeave={() => {
                            if (timer.current) {
                                window.clearTimeout(timer.current);
                                timer.current = null;
                            }
                        }}
                        aria-label={t2('عدّ', 'Count')}
                    >
                        {t('عدّ')}
                    </button>
                    <p className="deen-wird-hint">{t('دوسة بتحسب واحدة، وضغطة مطوّلة بتحسب عشرة')}</p>
                    <button type="button" className="deen-button deen-wird-finish" onClick={finish}>
                        {t('انتهيت من الورد')}
                    </button>
                </>
            ) : null}

            {phase === 'waiting' ? (
                <p className="deen-wird-wait">
                    {t2(`ورد النهاردة بيبدأ مع أذان الفجر · ${clockText(fajr)}`, `Today's wird starts at Fajr · ${clockText(fajr)}`)}
                </p>
            ) : null}

            {phase === 'closed' && !done ? (
                <p className="deen-wird-closed">
                    {t2(`خلص وقت الورد مع المغرب · ${clockText(maghrib)}`, `The wird window closed at Maghrib · ${clockText(maghrib)}`)}
                </p>
            ) : null}

            {phase !== 'waiting' ? (
                <p className="deen-wird-window">{t2('الورد من الفجر للمغرب، وبيتغيّر مع فجر اليوم اللي بعده.', 'The wird runs from Fajr to Maghrib, then turns over at the next Fajr.')}</p>
            ) : null}

            {!compact && open && count > 0 && !done ? (
                <button type="button" className="deen-wird-reset" onClick={reset}>
                    {t('ابدأ العدّ من الأول')}
                </button>
            ) : null}

            <p className="deen-wird-source">{t(today.source)}</p>
            {!compact && today.countNote === 'target' && today.note ? <p className="deen-wird-note">{t(today.note)}</p> : null}

            {compact ? (
                <Link to="/wird" className="deen-wird-more">
                    {t('كل الأوراد والسلسلة')}
                </Link>
            ) : null}
        </Card>
    );
}
