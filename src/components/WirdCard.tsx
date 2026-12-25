import React from 'react';
import { Link } from '../shim';
import { Card } from './ui';
import { ar, clockText, durationText } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { wirdLineFor } from '../data/wirds';
import type { useWird } from '../lib/wird';

/** كارت ورد النهاردة: الورد بيتحدد لوحده من ترتيب الأيام، ومفيش اختيار بإيد المستخدم.
 *  يوم الورد من الفجر للمغرب: العدّ شغال في الوقت ده، وبعده الكارت بيقول إن الوقت خلص.
 *  فيه الورد وهدفه بخط كبير، التقدّم، فاضل قد إيه على المغرب، عدّاد الالتزام،
 *  سطر تحفيزي بمصدره، وزرار «انتهيت من الورد». */
export default function WirdCard({ wird, compact = false }: { wird: ReturnType<typeof useWird>; compact?: boolean }) {
    const { wird: today, count, done, add, finish, reset, phase, fajr, maghrib, maghribLeftMs, streak, dayKey } = wird;
    const timer = React.useRef<number | null>(null);
    const longPressed = React.useRef(false);
    const shown = Math.min(count, today.target);
    const progress = Math.min(1, count / Math.max(1, today.target));
    const open = phase === 'open';
    const line = wirdLineFor(dayKey);
    /* عدّاد الالتزام: يوم واحد / يومين / ٣ أيام… بالعربي الصح */
    const streakText =
        streak === 1 ? t('يوم واحد ورا بعض') : streak === 2 ? t('يومين ورا بعض') : t2(`${ar(streak)} ${streak <= 10 ? 'أيام' : 'يوم'} ورا بعض`, `${streak} days in a row`);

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
        <Card className={`deen-next is-gold deen-wird${compact ? ' deen-wird-home' : ''}${done ? ' is-done' : ''}`}>
            <div className="deen-wird-head">
                <p className="deen-next-label">{t('ورد النهاردة')}</p>
                {streak > 0 ? (
                    <p className="deen-wird-streak-chip">{streakText}</p>
                ) : (
                    <p className="deen-wird-streak-chip is-new">{t('ابدأ السلسلة النهاردة')}</p>
                )}
            </div>

            <p className="deen-wird-title">{t(today.title)}</p>
            <p className="deen-wird-goal">
                {t('الهدف')} · {ar(today.target)} {t(today.unit)}
            </p>

            <div className="deen-wird-progress">
                <div className="deen-wird-bar" role="progressbar" aria-valuemin={0} aria-valuemax={today.target} aria-valuenow={shown}>
                    <span style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
                <p className="deen-wird-big">
                    {ar(shown)} {t('من')} {ar(today.target)} {t(today.unit)}
                </p>
            </div>

            {done ? (
                <div className="deen-wird-accepted">
                    <span className="deen-wird-tick" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="34" height="34" focusable="false">
                            <path d="M5 12.8l4.4 4.4L19 7.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </span>
                    <p className="deen-wird-accepted-text">{t('ربنا يتقبل')}</p>
                    <p className="deen-wird-accepted-sub">{t('خلصت ورد النهاردة قبل المغرب ✓')}</p>
                </div>
            ) : null}

            {open && !done ? (
                <>
                    <p className="deen-wird-left">
                        {t('فاضل')} <strong>{durationText(maghribLeftMs)}</strong> {t2('على المغرب', 'to Maghrib')}
                    </p>
                    <button type="button" className="deen-button deen-wird-cta" onClick={finish}>
                        {t('انتهيت من الورد')}
                    </button>
                    <div className="deen-wird-count-row">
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
                        <span className="deen-wird-tap-hint">{t('دوسة، وضغطة مطوّلة بعشرة')}</span>
                    </div>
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

            {compact && phase === 'open' ? null : (
                <p className="deen-wird-window">
                    {phase === 'open'
                        ? t2('الورد من الفجر للمغرب، وبيتغيّر مع فجر بكرة.', 'The wird runs from Fajr to Maghrib, then turns over at the next Fajr.')
                        : t2('الورد من الفجر للمغرب.', 'The wird runs from Fajr to Maghrib.')}
                </p>
            )}

            {!compact && open && count > 0 && !done ? (
                <button type="button" className="deen-wird-reset" onClick={reset}>
                    {t('ابدأ العدّ من الأول')}
                </button>
            ) : null}

            <p className="deen-wird-line">{t(line.text)}</p>
            <p className="deen-wird-line-src">{t(line.source)}</p>

            {compact ? (
                <Link to="/wird" className="deen-wird-more">
                    {t('كل الأوراد والسلسلة')}
                </Link>
            ) : (
                <>
                    <p className="deen-wird-source">{t(today.source)}</p>
                    {today.countNote === 'target' && today.note ? <p className="deen-wird-note">{t(today.note)}</p> : null}
                </>
            )}
        </Card>
    );
}
