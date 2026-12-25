import React from 'react';
import { Link } from '../shim';
import { Card } from './ui';
import { ar, clockText, countText, durationText } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { wirdLineFor } from '../data/wirds';
import type { useWird } from '../lib/wird';

/** كارت ورد النهاردة: نص الورد نفسه جوّه الكارت، أجزاء متتابعة كل جزء بعدده،
 *  والمستخدم بيقرا ويعدّ من هنا على طول. الورد بيتحدد لوحده من ترتيب الأيام،
 *  والعدّ من الفجر للمغرب. فيه كمان السلسلة، فاضل على المغرب، وسطر بمصدره. */
export default function WirdCard({ wird, compact = false }: { wird: ReturnType<typeof useWird>; compact?: boolean }) {
    const { wird: today, parts, targets, partIndex, count, target, done, add, finish, reset, phase, fajr, maghrib, maghribLeftMs, streak, dayKey } = wird;
    const timer = React.useRef<number | null>(null);
    const longPressed = React.useRef(false);
    const open = phase === 'open';
    const line = wirdLineFor(dayKey);
    const current = today.parts[partIndex];
    const nextPart = today.parts[partIndex + 1];
    const currentCount = Math.min(parts[partIndex] ?? 0, current?.count ?? 0);
    const overall = Math.min(1, count / Math.max(1, target));
    const partProgress = Math.min(1, currentCount / Math.max(1, current?.count ?? 1));
    const streakText =
        streak === 1 ? t('يوم واحد ورا بعض') : streak === 2 ? t('يومين ورا بعض') : t2(`${ar(streak)} ${streak <= 10 ? 'أيام' : 'يوم'} ورا بعض`, `${streak} days in a row`);

    /* العدّ زي ما هو: دوسة واحدة = ١، وضغطة مطوّلة = ١٠، ومفيش أي زرار عدّ زيادة */
    const stopHold = () => {
        if (timer.current) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
    };
    const startHold = () => {
        stopHold();
        longPressed.current = false;
        timer.current = window.setTimeout(() => {
            longPressed.current = true;
            add(10);
        }, 450);
    };
    const releaseHold = () => {
        const pending = timer.current !== null;
        stopHold();
        /* دوسة سريعة = ١، ولو الضغطة طالت ووصلت ١٠ مش بنزود حاجة تانية */
        if (pending && !longPressed.current) add(1);
    };
    React.useEffect(() => stopHold, []);

    return (
        <Card className={`deen-next is-gold deen-wird${compact ? ' deen-wird-home' : ''}${done ? ' is-done' : ''}`}>
            <div className="deen-wird-head">
                <p className="deen-next-label">{t('ورد النهاردة')}</p>
                {streak > 0 ? <p className="deen-wird-streak-chip">{streakText}</p> : <p className="deen-wird-streak-chip is-new">{t('ابدأ السلسلة النهاردة')}</p>}
            </div>

            <p className="deen-wird-title">{t(today.title)}</p>
            <p className="deen-wird-goal">
                {today.parts.length > 1
                    ? t2(
                          `${ar(today.parts.length)} ${today.parts.length <= 10 ? 'أجزاء' : 'جزءًا'} · إجمالي ${ar(target)} ${t(today.unit)}`,
                          `${today.parts.length} parts · ${target} in all`,
                      )
                    : `${t('الهدف')} · ${ar(target)} ${t(today.unit)}`}
            </p>
            {today.countNote === 'target' && today.note ? <p className="deen-wird-target-note">{t(today.note)}</p> : null}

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
            ) : (
                <>
                    {today.parts.length > 1 ? (
                        <p className="deen-wird-part-label">
                            {t2(`الجزء ${ar(partIndex + 1)} من ${ar(today.parts.length)}`, `Part ${partIndex + 1} of ${today.parts.length}`)}
                        </p>
                    ) : null}

                    <p className="deen-wird-text">{t(current?.text ?? '')}</p>

                    <div className="deen-wird-part">
                        <div className="deen-wird-bar is-part" role="progressbar" aria-valuemin={0} aria-valuemax={current?.count ?? 1} aria-valuenow={currentCount}>
                            <span style={{ width: `${Math.round(partProgress * 100)}%` }} />
                        </div>
                        <p className="deen-wird-big">
                            {ar(currentCount)} {t('من')} {countText(current?.count ?? 0, today.unit)}
                        </p>
                    </div>

                    {nextPart ? (
                        <p className="deen-wird-next">
                            {t('بعده')}: {t(nextPart.text.length > 70 ? `${nextPart.text.slice(0, 70)}…` : nextPart.text)} · {countText(nextPart.count, today.unit)}
                        </p>
                    ) : null}

                    {open ? (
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
                                    onPointerDown={startHold}
                                    onPointerUp={releaseHold}
                                    onPointerLeave={stopHold}
                                    onPointerCancel={stopHold}
                                    aria-label={t2('عدّ', 'Count')}
                                >
                                    {t('عدّ')}
                                </button>
                                <span className="deen-wird-tap-hint">{t('دوسة واحدة، وضغطة مطوّلة بعشرة')}</span>
                            </div>
                        </>
                    ) : null}
                </>
            )}

            {done && today.parts.length > 1 ? (
                <p className="deen-wird-part-label">{t2(`${ar(today.parts.length)} أجزاء خلصوا`, `${today.parts.length} parts done`)}</p>
            ) : null}

            {/* شريط «الورد كله» بيظهر بس لما الورد فيه أكتر من جزء، عشان ما يبقاش نفس الرقم مرتين */}
            {today.parts.length > 1 ? (
                <div className="deen-wird-total">
                    <div className="deen-wird-bar" role="progressbar" aria-valuemin={0} aria-valuemax={target} aria-valuenow={count}>
                        <span style={{ width: `${Math.round(overall * 100)}%` }} />
                    </div>
                    <p className="deen-wird-total-text">
                        {t('الورد كله')} · {ar(count)} {t('من')} {ar(target)} {t(today.unit)}
                    </p>
                </div>
            ) : null}

            {phase === 'waiting' ? (
                <p className="deen-wird-wait">{t2(`ورد النهاردة بيبدأ مع أذان الفجر · ${clockText(fajr)}`, `Today's wird starts at Fajr · ${clockText(fajr)}`)}</p>
            ) : null}

            {phase === 'closed' && !done ? (
                <p className="deen-wird-closed">{t2(`خلص وقت الورد مع المغرب · ${clockText(maghrib)}`, `The wird window closed at Maghrib · ${clockText(maghrib)}`)}</p>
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
                    {t('كل الأوراد والورد كامل')}
                </Link>
            ) : (
                <p className="deen-wird-source">{t(today.source)}</p>
            )}
        </Card>
    );
}
