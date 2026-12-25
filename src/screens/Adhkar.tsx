import React, { Fragment, useEffect, useState } from 'react';
import { Card, CardTitle, Note, RouteTabs } from '../components/ui';
import { Link } from '../shim';
import { ar } from '../lib/format';
import { ADHKAR } from '../data';
import { t } from '../lib/i18n';
import AdhkarAudioCard from '../components/AdhkarAudioCard';
import { SHEIKH_NAMES, readSheikh, subscribe, type SheikhId } from '../lib/adhkarAudio';

type Part = 'morning' | 'evening';

export default function Adhkar() {
    /* Morning before mid-afternoon, evening after: he opens it once and it is already on the
       list that belongs to the hour. */
    const [part, setPart] = useState<Part>(() => (new Date().getHours() < 15 ? 'morning' : 'evening'));
    /* الترتيب بيتبع الشيخ المختار في بطاقة الصوت، والافتراضي العفاسي */
    const [sheikh, setSheikh] = useState<SheikhId>(readSheikh);
    const [counts, setCounts] = useState<Record<string, number[]>>({});

    useEffect(() => subscribe(() => setSheikh(readSheikh())), []);

    const hour = new Date().getHours();
    const midday = hour >= 10 && hour < 15;
    const lists = sheikh === 'abbad'
        ? { morning: ADHKAR.morningAbbad, evening: ADHKAR.eveningAbbad }
        : { morning: ADHKAR.morning, evening: ADHKAR.evening };
    const items = part === 'morning' ? lists.morning : lists.evening;
    const listKey = `${sheikh}:${part}`;
    const current = counts[listKey] ?? items.map(() => 0);
    const done = items.filter((item, index) => current[index] >= item.repeat).length;

    const tap = (index: number) => {
        const repeat = items[index].repeat;
        setCounts((all) => {
            const base = all[listKey] ?? items.map(() => 0);
            return { ...all, [listKey]: base.map((value, position) => (position === index ? Math.min(repeat, value + 1) : value)) };
        });
    };

    return (
        <>
            <RouteTabs
                items={[
                    { to: '/adhkar', label: t('الصباح والمساء'), end: true },
                    { to: '/adhkar/situations', label: t('أذكار المواقف') },
                    { to: '/adhkar/ruqyah', label: t('الرقية الشرعية') },
                    { to: '/adhkar/duas', label: t('الأدعية') },
                ]}
            />

            {/* ذكر واحد في الشاشة: الشكل اللي حازم بعته، بيتنقل لوحده كل ٦٠ ثانية */}
            <Link to={`/adhkar/focus/${part}`} className="deen-focus-entry">
                <span className="deen-focus-entry-text">
                    <span className="deen-focus-entry-title">{part === 'morning' ? t('أذكار الصباح') : t('أذكار المساء')}</span>
                    <span className="deen-focus-entry-sub">{t('ذكر واحد في الشاشة · بيتنقل لوحده كل ٦٠ ثانية')}</span>
                </span>
                <span className="deen-focus-entry-arrow" aria-hidden="true">
                    ‹
                </span>
            </Link>

            {/* أدعية النهار: بتظهر في نص اليوم بين الصباح والمساء */}
            {midday ? (
                <Link to="/adhkar/focus/dua" className="deen-focus-entry is-dua">
                    <span className="deen-focus-entry-text">
                        <span className="deen-focus-entry-title">{t('أدعية النهار')}</span>
                        <span className="deen-focus-entry-sub">{t('أدعية من حصن المسلم، ذكر واحد في الشاشة')}</span>
                    </span>
                    <span className="deen-focus-entry-arrow" aria-hidden="true">
                        ›
                    </span>
                </Link>
            ) : null}

            <AdhkarAudioCard />

            <Card>
                <CardTitle hint={`${ar(done)} ${t('من')} ${ar(items.length)}`}>
                    {part === 'morning' ? t('أذكار الصباح') : t('أذكار المساء')}
                </CardTitle>
                <div className="deen-chips" role="group" aria-label={t('صباح أم مساء')}>
                    <button type="button" className={`deen-chip ${part === 'morning' ? 'is-on' : ''}`} aria-pressed={part === 'morning'} onClick={() => setPart('morning')}>
                        {t('الصباح')} · {ar(lists.morning.length)}
                    </button>
                    <button type="button" className={`deen-chip ${part === 'evening' ? 'is-on' : ''}`} aria-pressed={part === 'evening'} onClick={() => setPart('evening')}>
                        {t('المساء')} · {ar(lists.evening.length)}
                    </button>
                </div>
                <div className="deen-bar">
                    <span style={{ width: `${(done / items.length) * 100}%` }} />
                </div>
                <Note>
                    {part === 'morning'
                        ? t('أذكار الصباح بلفظها، من بعد الفجر إلى الضحى. اضغط على الذكر بعد كل مرة.')
                        : t('أذكار المساء بلفظها، من بعد العصر إلى المغرب. اضغط على الذكر بعد كل مرة.')}
                </Note>
                <Note>{`${t('الترتيب على ترتيب تسجيل الشيخ المختار')}: ${t(SHEIKH_NAMES[sheikh])}`}</Note>
            </Card>

            <div className="deen-adhkar">
                {items.map((item, index) => {
                    const count = current[index];
                    const finished = count >= item.repeat;
                    const startsExtras = Boolean(item.extra) && !(items[index - 1] && items[index - 1].extra);
                    return (
                        <Fragment key={`${listKey}-${index}`}>
                            {startsExtras ? <div className="deen-adhkar-title">{t('أذكار زيادة مش في التسجيل')}</div> : null}
                            {item.hint ? <div className="deen-adhkar-hint">{t(item.hint)}</div> : null}
                            <button
                                type="button"
                                className={`deen-dhikr ${finished ? 'is-done' : ''}`}
                                onClick={() => tap(index)}
                                aria-label={`${item.text.slice(0, 30)}${t('… اضغط للعدّ')}`}
                            >
                                <span className="deen-dhikr-text">{item.text}</span>
                                <span className="deen-dhikr-count">
                                    {item.repeat > 1 ? `${ar(count)} ${t('من')} ${ar(item.repeat)}` : finished ? t('تم') : t('اضغط للعدّ')}
                                </span>
                            </button>
                        </Fragment>
                    );
                })}
            </div>

            <Card>
                <CardTitle>{t('المصدر')}</CardTitle>
                <Note>{ADHKAR.source}{t('، باب أذكار الصباح والمساء.')} {t(ADHKAR.note)}</Note>
                <div className="deen-row-actions">
                    <button type="button" className="deen-button is-quiet" onClick={() => setCounts((all) => ({ ...all, [listKey]: items.map(() => 0) }))}>
                        {t('ابدأ من جديد')}
                    </button>
                </div>
            </Card>
        </>
    );
}
