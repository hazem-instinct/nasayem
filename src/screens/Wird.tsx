import React from 'react';
import { Card } from '../components/ui';
import { ar, countText } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { useWird } from '../lib/wird';
import { WIRDS, wirdTarget } from '../data/wirds';
import WirdCard from '../components/WirdCard';

/** صفحة الأوراد: كارت أوراد النهاردة (الأساسي + أوراد اليوم الخاص زي الجمعة)،
 *  والورد كامل بأجزائه، وقائمة الأوراد الأساسية، والسلسلة.
 *  الورد بيتحدد لوحده من ترتيب الأيام، ومفيش اختيار بإيد المستخدم. */
export default function Wird() {
    const wird = useWird();
    const { wirds, progress, streak, history } = wird;
    const multi = wirds.filter((item) => item.parts.length > 1);

    return (
        <>
            <WirdCard wird={wird} />

            {multi.map((item) => {
                const index = wirds.findIndex((entry) => entry.id === item.id);
                const parts = progress[index]?.parts ?? [];
                const firstOpen = parts.findIndex((value, partIndex) => value < item.parts[partIndex].count);
                const currentIndex = firstOpen === -1 ? item.parts.length - 1 : firstOpen;
                return (
                    <Card key={`full-${item.id}`}>
                        <p className="deen-next-label">{t('الورد كامل')} · {t(item.title)}</p>
                        <ul className="deen-wird-parts">
                            {item.parts.map((part, partIndex) => {
                                const got = Math.min(parts[partIndex] ?? 0, part.count);
                                const state = got >= part.count ? 'is-done' : partIndex === currentIndex ? 'is-now' : '';
                                return (
                                    <li key={partIndex} className={state}>
                                        <p className="deen-wird-part-text">{t(part.text)}</p>
                                        <p className="deen-wird-part-meta">
                                            {ar(got)} / {countText(part.count, item.unit)}
                                        </p>
                                    </li>
                                );
                            })}
                        </ul>
                        {item.countNote === 'target' && item.note ? <p className="deen-wird-full-note">{t(item.note)}</p> : null}
                    </Card>
                );
            })}

            <Card>
                <p className="deen-next-label">{t('كل الأوراد')}</p>
                <ul className="deen-wird-list">
                    {WIRDS.map((item) => {
                        const today = wirds.some((entry) => entry.id === item.id);
                        return (
                            <li key={item.id} className={today ? 'is-today' : ''}>
                                <span className="deen-wird-list-title">{t(item.title)}</span>
                                <span className="deen-wird-list-meta">
                                    {countText(wirdTarget(item), item.unit)}
                                    {today ? ` · ${t('النهاردة')}` : ''}
                                </span>
                            </li>
                        );
                    })}
                </ul>
                <p className="deen-wird-hint">{t('ورد النهاردة بيتغيّر لوحده كل يوم بالترتيب، عشان ميتكررش ورد ورا ورد.')}</p>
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
