import React from 'react';
import { Card } from '../components/ui';
import { ar } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { useWird } from '../lib/wird';
import { WIRDS } from '../data/wirds';

/** ورد اليوم: عدّاد، تقدّم، «انتهيت من الورد»، وسلسلة الأيام.
 *  الأرقام والصيغ كلها من data/wirds، وكل ورد معاه مصدره على الشاشة. */
export default function Wird() {
    const { wird, count, done, add, finish, reset, choose, streak, history } = useWird();
    const timer = React.useRef<number | null>(null);
    const longPressed = React.useRef(false);
    const progress = Math.min(1, count / Math.max(1, wird.target));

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
        <>
            <Card className="deen-next is-gold deen-wird">
                <p className="deen-next-label">{t('ورد اليوم')}</p>
                <p className="deen-wird-title">{t(wird.title)}</p>
                <p className="deen-wird-text">{t(wird.text)}</p>

                <div className="deen-wird-bar" role="progressbar" aria-valuemin={0} aria-valuemax={wird.target} aria-valuenow={Math.min(count, wird.target)}>
                    <span style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
                <p className="deen-wird-count">
                    {ar(Math.min(count, wird.target))} / {ar(wird.target)} {t(wird.unit)}
                </p>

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

                <button type="button" className="deen-button deen-wird-finish" disabled={count < wird.target || done} onClick={finish}>
                    {done ? t('خلصت ورد النهاردة ✓') : t('انتهيت من الورد')}
                </button>
                {count > 0 && !done ? (
                    <button type="button" className="deen-wird-reset" onClick={reset}>
                        {t('ابدأ العدّ من الأول')}
                    </button>
                ) : null}

                <p className="deen-wird-source">{t(wird.source)}</p>
                {wird.countNote === 'target' && wird.note ? <p className="deen-wird-note">{t(wird.note)}</p> : null}
            </Card>

            <Card>
                <p className="deen-next-label">{t('غيّر ورد النهاردة')}</p>
                <div className="deen-wird-pick">
                    {WIRDS.map((item) => (
                        <button
                            key={item.id}
                            type="button"
                            className={item.id === wird.id ? 'deen-wird-chip is-on' : 'deen-wird-chip'}
                            onClick={() => choose(item.id)}
                        >
                            {t(item.title)}
                        </button>
                    ))}
                </div>
                <p className="deen-wird-hint">{t('ورد اليوم بيتغيّر لوحده كل يوم، ولو عايز تختار ورد تاني النهاردة اختاره من هنا.')}</p>
            </Card>

            <Card>
                <p className="deen-next-label">{t('السلسلة')}</p>
                <p className="deen-wird-streak">
                    {streak > 0 ? t2(`${ar(streak)} يوم ورا بعض`, `${streak} days in a row`) : t('لسه ما بدأتش')}
                </p>
                <ul className="deen-wird-history">
                    {history.map((day) => (
                        <li key={day.key} className={day.done ? 'is-done' : day.count > 0 ? 'is-part' : ''}>
                            <span>{ar(Number(day.key.slice(-2)))}</span>
                        </li>
                    ))}
                </ul>
                <p className="deen-next-count">{t('آخر ٧ أيام، الأخير على اليمين')}</p>
            </Card>
        </>
    );
}
