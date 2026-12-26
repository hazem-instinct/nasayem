import React from 'react';
import { Link } from '../shim';
import { Card } from './ui';
import { ar, clockText, countText, durationText } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { wirdLineFor, wirdTarget, type Wird } from '../data/wirds';
import { crowdFinish } from '../lib/wirdCrowd';
import type { useWird } from '../lib/wird';

type BlockProps = {
    wird: Wird;
    parts: number[];
    done: boolean;
    phase: 'waiting' | 'open' | 'closed';
    onAdd: (step: number) => void;
    onFinish: () => void;
    onReset?: () => void;
    isPrimary?: boolean;
};

/** بلوك ورد واحد: نصه وعدده وشريطه وزرايره. بيستخدم في الكارت وفي صفحة الأوراد. */
export function WirdBlock({ wird, parts, done, phase, onAdd, onFinish, onReset, isPrimary = false }: BlockProps) {
    const timer = React.useRef<number | null>(null);
    const longPressed = React.useRef(false);
    const targets = wird.parts.map((part) => part.count);
    const target = wirdTarget(wird);
    const count = parts.reduce((sum, value) => sum + value, 0);
    const firstOpen = parts.findIndex((value, index) => value < targets[index]);
    const partIndex = firstOpen === -1 ? targets.length - 1 : firstOpen;
    const current = wird.parts[partIndex];
    const nextPart = wird.parts[partIndex + 1];
    const currentCount = Math.min(parts[partIndex] ?? 0, current?.count ?? 0);
    const partProgress = Math.min(1, currentCount / Math.max(1, current?.count ?? 1));
    const open = phase === 'open';

    /* العدّ زي ما هو: دوسة واحدة = ١، وضغطة مطوّلة = ١٠ */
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
            onAdd(10);
        }, 450);
    };
    const releaseHold = () => {
        const pending = timer.current !== null;
        stopHold();
        if (pending && !longPressed.current) onAdd(1);
    };
    React.useEffect(() => stopHold, []);

    return (
        <div className={`deen-wird-block${done ? ' is-done' : ''}${isPrimary ? ' is-primary' : ''}`}>
            <p className="deen-wird-title">{t(wird.title)}</p>
            <p className="deen-wird-goal">
                {wird.parts.length > 1
                    ? t2(
                          `${ar(wird.parts.length)} ${wird.parts.length <= 10 ? 'أجزاء' : 'جزءًا'} · إجمالي ${ar(target)} ${t(wird.unit)}`,
                          `${wird.parts.length} parts · ${target} in all`,
                      )
                    : `${t('الهدف')} · ${countText(target, wird.unit)}`}
            </p>
            {wird.countNote === 'target' && wird.note ? <p className="deen-wird-target-note">{t(wird.note)}</p> : null}

            {done ? (
                <p className="deen-wird-block-done">{t('خلصته النهاردة ✓')}</p>
            ) : (
                <>
                    {wird.parts.length > 1 ? (
                        <p className="deen-wird-part-label">{t2(`الجزء ${ar(partIndex + 1)} من ${ar(wird.parts.length)}`, `Part ${partIndex + 1} of ${wird.parts.length}`)}</p>
                    ) : null}
                    <p className="deen-wird-text">{t(current?.text ?? '')}</p>
                    <div className="deen-wird-bar is-part" role="progressbar" aria-valuemin={0} aria-valuemax={current?.count ?? 1} aria-valuenow={currentCount}>
                        <span style={{ width: `${Math.round(partProgress * 100)}%` }} />
                    </div>
                    <p className="deen-wird-big">{t2(`${ar(currentCount)} من ${countText(current?.count ?? 0, wird.unit)}`, `${currentCount} of ${current?.count ?? 0}`)}</p>
                    {nextPart ? (
                        <p className="deen-wird-next">
                            {t('بعده')}: {t(nextPart.text.length > 70 ? `${nextPart.text.slice(0, 70)}…` : nextPart.text)} · {countText(nextPart.count, wird.unit)}
                        </p>
                    ) : null}
                    {wird.parts.length > 1 ? (
                        <p className="deen-wird-total-text">{t('الورد كله')} · {ar(count)} {t('من')} {countText(target, wird.unit)}</p>
                    ) : null}
                    {open ? (
                        <>
                            <button type="button" className="deen-button deen-wird-cta" onClick={onFinish}>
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
                    {onReset && open && count > 0 ? (
                        <button type="button" className="deen-wird-reset" onClick={onReset}>
                            {t('ابدأ العدّ من الأول')}
                        </button>
                    ) : null}
                </>
            )}
            {!isPrimary ? <p className="deen-wird-source">{t(wird.source)}</p> : null}
        </div>
    );
}

/** كارت ورد النهاردة في الرئيسية: ورد النهاردة الأساسي، وتحته أوراد اليوم الخاص
 *  (زي الجمعة)، وكل واحد بعدّاده وزرار «انتهيت» بتاعه. اليوم بيتعلّم لما كلهم يخلصوا. */
export default function WirdCard({ wird, compact = false }: { wird: ReturnType<typeof useWird>; compact?: boolean }) {
    const { wirds, progress, doneCount, allDone, phase, fajr, maghrib, maghribLeftMs, streak, dayKey, add, finish, reset } = wird;
    const line = wirdLineFor(dayKey);
    /* العدّاد الجماعي: بيتسجّل مرة واحدة في اليوم من الجهاز، ولو الخدمة وقعت بيفضل مخفي */
    const [crowd, setCrowd] = React.useState<number | null>(null);
    React.useEffect(() => {
        if (!allDone) {
            setCrowd(null);
            return undefined;
        }
        let alive = true;
        void crowdFinish(dayKey).then((value) => {
            if (alive) setCrowd(value);
        });
        return () => {
            alive = false;
        };
    }, [allDone, dayKey]);
    const primary = { wird: wirds[0], parts: progress[0]?.parts ?? [], done: progress[0]?.done ?? false };
    const extras = wirds.slice(1).map((item, index) => ({ wird: item, parts: progress[index + 1]?.parts ?? [], done: progress[index + 1]?.done ?? false }));
    const streakText =
        streak === 1 ? t('يوم واحد ورا بعض') : streak === 2 ? t('يومين ورا بعض') : t2(`${ar(streak)} ${streak <= 10 ? 'أيام' : 'يوم'} ورا بعض`, `${streak} days in a row`);

    return (
        <Card className={`deen-next is-gold deen-wird${compact ? ' deen-wird-home' : ''}${allDone ? ' is-done' : ''}`}>
            <div className="deen-wird-head">
                <p className="deen-next-label">{t('ورد النهاردة')}</p>
                {streak > 0 ? <p className="deen-wird-streak-chip">{streakText}</p> : <p className="deen-wird-streak-chip is-new">{t('ابدأ السلسلة النهاردة')}</p>}
            </div>

            {primary.wird ? (
                <WirdBlock
                    wird={primary.wird}
                    parts={primary.parts}
                    done={primary.done}
                    phase={phase}
                    isPrimary
                    onAdd={(step) => add(0, step)}
                    onFinish={() => finish(0)}
                    onReset={() => reset(0)}
                />
            ) : null}
            {primary.wird ? <p className="deen-wird-source">{t(primary.wird.source)}</p> : null}

            {extras.length ? (
                <div className="deen-wird-extra">
                    <p className="deen-wird-extra-label">{t('أوراد النهاردة')}</p>
                    {extras.map((item, index) => (
                        <WirdBlock
                            key={item.wird.id}
                            wird={item.wird}
                            parts={item.parts}
                            done={item.done}
                            phase={phase}
                            onAdd={(step) => add(index + 1, step)}
                            onFinish={() => finish(index + 1)}
                            onReset={() => reset(index + 1)}
                        />
                    ))}
                </div>
            ) : null}

            {wirds.length > 1 ? (
                <p className="deen-wird-day-count">
                    {allDone
                        ? t2(`خلصت أوراد النهاردة كلها (${ar(wirds.length)} من ${ar(wirds.length)}) ✓`, `All of today's wirds are done (${wirds.length} of ${wirds.length}) ✓`)
                        : t2(`خلصت ${ar(doneCount)} من ${ar(wirds.length)} من أوراد النهاردة`, `${doneCount} of ${wirds.length} of today's wirds done`)}
                </p>
            ) : null}

            {allDone ? (
                <div className="deen-wird-accepted">
                    <span className="deen-wird-tick" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="34" height="34" focusable="false">
                            <path d="M5 12.8l4.4 4.4L19 7.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </span>
                    <p className="deen-wird-accepted-text">{t('ربنا يتقبل')}</p>
                    <p className="deen-wird-accepted-sub">{t('خلصت ورد النهاردة قبل المغرب ✓')}</p>
                    {crowd !== null ? (
                        <p className="deen-wird-crowd">{t2(`كام واحد خلّص النهاردة: ${ar(crowd)}`, `${crowd} finished today`)}</p>
                    ) : null}
                </div>
            ) : null}

            {phase === 'open' ? (
                <p className="deen-wird-left">
                    {t('فاضل')} <strong>{durationText(maghribLeftMs)}</strong> {t2('على المغرب', 'to Maghrib')}
                </p>
            ) : null}

            {phase === 'waiting' ? (
                <p className="deen-wird-wait">{t2(`ورد النهاردة بيبدأ مع أذان الفجر · ${clockText(fajr)}`, `Today's wird starts at Fajr · ${clockText(fajr)}`)}</p>
            ) : null}

            {phase === 'closed' && !allDone ? (
                <p className="deen-wird-closed">{t2(`خلص وقت الورد مع المغرب · ${clockText(maghrib)}`, `The wird window closed at Maghrib · ${clockText(maghrib)}`)}</p>
            ) : null}

            {compact && phase === 'open' ? null : (
                <p className="deen-wird-window">
                    {phase === 'open'
                        ? t2('الورد من الفجر للمغرب، وبيتغيّر مع فجر بكرة.', 'The wird runs from Fajr to Maghrib, then turns over at the next Fajr.')
                        : t2('الورد من الفجر للمغرب.', 'The wird runs from Fajr to Maghrib.')}
                </p>
            )}

            <p className="deen-wird-line">{t(line.text)}</p>
            <p className="deen-wird-line-src">{t(line.source)}</p>

            {compact ? (
                <Link to="/wird" className="deen-wird-more">
                    {t('كل الأوراد والورد كامل')}
                </Link>
            ) : null}
        </Card>
    );
}
