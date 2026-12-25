import React from 'react';
import { Card } from '../components/ui';
import { ar, countText } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { useWird } from '../lib/wird';
import { WIRDS, wirdTarget } from '../data/wirds';
import WirdCard from '../components/WirdCard';

/** صفحة الأوراد: كارت ورد النهاردة، وقائمة الأوراد كلها للمتابعة.
 *  الورد بيتحدد لوحده من ترتيب الأيام، ومفيش اختيار بإيد المستخدم.
 *  الأرقام والصيغ كلها من data/wirds، وكل ورد معاه مصدره على الشاشة. */
export default function Wird() {
    const wird = useWird();
    const { streak, history } = wird;

    return (
        <>
            <WirdCard wird={wird} />

            <Card>
                <p className="deen-next-label">{t('الورد كامل')}</p>
                <ul className="deen-wird-parts">
                    {wird.wird.parts.map((part, index) => {
                        const got = Math.min(wird.parts[index] ?? 0, part.count);
                        const state = got >= part.count ? 'is-done' : index === wird.partIndex ? 'is-now' : '';
                        return (
                            <li key={index} className={state}>
                                <p className="deen-wird-part-text">{t(part.text)}</p>
                                <p className="deen-wird-part-meta">
                                    {ar(got)} / {countText(part.count, wird.wird.unit)}
                                </p>
                            </li>
                        );
                    })}
                </ul>
                {wird.wird.countNote === 'target' && wird.wird.note ? <p className="deen-wird-target-note">{t(wird.wird.note)}</p> : null}
            </Card>

            <Card>
                <p className="deen-next-label">{t('كل الأوراد')}</p>
                <ul className="deen-wird-list">
                    {WIRDS.map((item) => (
                        <li key={item.id} className={item.id === wird.wird.id ? 'is-today' : ''}>
                            <span className="deen-wird-list-title">{t(item.title)}</span>
                            <span className="deen-wird-list-meta">
                                {countText(wirdTarget(item), item.unit)}
                                {item.id === wird.wird.id ? ` · ${t('النهاردة')}` : ''}
                            </span>
                        </li>
                    ))}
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
