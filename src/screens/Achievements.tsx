import React from 'react';
import { Card } from '../components/ui';
import { ar, clockText } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { prayerHours, type PrayerKey } from '../lib/prayer';
import { settingsZone, useSettings } from '../lib/settings';
import { useNow } from '../lib/useNow';
import { useLocalState } from '../shim';
import { DEFAULT_DEEDS, deedMinutes, sortDeeds, type Deed } from '../data/deeds';

/** إنجازاتي: أعمال اليوم بترتيب وقتها من مواقيت المستخدم نفسه، كل عمل بمربع علامة،
 *  وتعديل وحذف وإضافة، وإحصائيات وسلسلة وسجل بالأيام. كله على الجهاز وأوفلاين. */

type DeedsState = { items: Deed[] };
type DoneState = { days: Record<string, string[]> };

const DEEDS_KEY = 'deen.deeds.v1';
const DONE_KEY = 'deen.deeds.done.v1';
const pad = (value: number) => String(value).padStart(2, '0');

function dayKeyOf(date: Date) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** التاريخ بالأرقام العربية زي باقي التطبيق: ٢٥ / ١٢ / ٢٠٢٦ */
function arabicDayLabel(key: string) {
    const [year, month, day] = key.split('-').map(Number);
    const toAr = (value: number) => String(value).replace(/[0-9]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);
    return `${toAr(day)} / ${toAr(month)} / ${toAr(year)}`;
}

export default function Achievements() {
    const now = useNow(30_000);
    const { settings } = useSettings();
    const tz = settingsZone(settings);
    const times = prayerHours(now, settings, settings.method, settings.asr, tz);
    const tomorrow = prayerHours(new Date(now.getTime() + 86_400_000), settings, settings.method, settings.asr, tz);
    const lastThird = times.isha + ((24 + tomorrow.fajr - times.isha) * 2) / 3;

    const [deeds, setDeeds] = useLocalState<DeedsState>(DEEDS_KEY, { items: DEFAULT_DEEDS });
    const [done, setDone] = useLocalState<DoneState>(DONE_KEY, { days: {} });
    const items = deeds?.items?.length ? deeds.items : DEFAULT_DEEDS;
    const today = dayKeyOf(now);
    const [tab, setTab] = React.useState<'today' | 'stats'>('today');
    const [historyDay, setHistoryDay] = React.useState(today);
    const [form, setForm] = React.useState<{ mode: 'add' | 'edit'; id?: string; title: string; time: string } | null>(null);

    const doneToday = done?.days?.[today] ?? [];
    /* مرجع دايم لأحدث قيمة: الدوس السريع على أكتر من مربع ما يضيّعش علامة */
    const daysRef = React.useRef<Record<string, string[]>>(done?.days ?? {});
    daysRef.current = done?.days ?? {};
    const ordered = sortDeeds(items, times, lastThird);
    const doneCount = ordered.filter(({ deed }) => doneToday.includes(deed.id)).length;
    const percent = ordered.length ? Math.round((doneCount / ordered.length) * 100) : 0;

    const toggle = (id: string) => {
        const current = daysRef.current[today] ?? [];
        const list = current.includes(id) ? current.filter((entry) => entry !== id) : [...current, id];
        const nextDays = { ...daysRef.current, [today]: list };
        daysRef.current = nextDays;
        setDone({ days: nextDays });
    };

    const remove = (id: string) => {
        setDeeds({ items: items.filter((deed) => deed.id !== id) });
    };

    const submitForm = () => {
        if (!form) return;
        const title = form.title.trim();
        if (!title) return;
        const [hours, minutes] = form.time.split(':').map(Number);
        const when = { kind: 'fixed' as const, minutes: (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0) };
        if (form.mode === 'add') {
            const id = `custom-${Date.now()}`;
            setDeeds({ items: [...items, { id, title, when, custom: true }] });
        } else if (form.id) {
            setDeeds({ items: items.map((deed) => (deed.id === form.id ? { ...deed, title, when, custom: true } : deed)) });
        }
        setForm(null);
    };

    /* الإحصائيات: سلسلة الأيام الكاملة ورا بعض، وإجمالي الأعمال المعلّمة */
    const days = done?.days ?? {};
    const isDayComplete = (key: string) => {
        const list = days[key] ?? [];
        return items.length > 0 && items.every((deed) => list.includes(deed.id));
    };
    let streak = 0;
    for (let i = 0; i < 400; i += 1) {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
        const key = dayKeyOf(date);
        if (!isDayComplete(key)) {
            if (i === 0) continue;
            break;
        }
        streak += 1;
    }
    const totalMarked = Object.values(days).reduce((sum, list) => sum + list.length, 0);
    const week = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - index);
        const key = dayKeyOf(date);
        const list = days[key] ?? [];
        const count = items.filter((deed) => list.includes(deed.id)).length;
        return { key, count, total: items.length, day: date.getDate() };
    });

    const historyList = days[historyDay] ?? [];

    return (
        <>
            <Card className="deen-next is-gold">
                <p className="deen-next-label">{t('إنجازاتي')}</p>
                <p className="deen-ach-count">
                    {ar(doneCount)} {t('من')} {ar(ordered.length)} {t('النهاردة')}
                </p>
                <div className="deen-wird-bar">
                    <span style={{ width: `${percent}%` }} />
                </div>
                <p className="deen-ach-sub">{t2(`نسبة إنجاز النهاردة ${ar(percent)}٪`, `${percent}% of today`)}</p>
            </Card>

            <div className="deen-ach-tabs">
                <button type="button" className={tab === 'today' ? 'is-on' : ''} onClick={() => setTab('today')}>
                    {t('اليوم')}
                </button>
                <button type="button" className={tab === 'stats' ? 'is-on' : ''} onClick={() => setTab('stats')}>
                    {t('الإحصائيات')}
                </button>
            </div>

            {tab === 'today' ? (
                <Card>
                    <ul className="deen-ach-list">
                        {ordered.map(({ deed, minutes }) => {
                            const checked = doneToday.includes(deed.id);
                            return (
                                <li key={deed.id} className={checked ? 'is-done' : ''}>
                                    <span className="deen-ach-time">{clockText(minutes / 60)}</span>
                                    <span className="deen-ach-body">
                                        <span className="deen-ach-title">{t(deed.title)}</span>
                                        {deed.note ? <span className="deen-ach-note">{t(deed.note)}</span> : null}
                                    </span>
                                    <button
                                        type="button"
                                        className="deen-ach-check"
                                        aria-label={t2('علّم', 'Mark')}
                                        onClick={() => toggle(deed.id)}
                                    >
                                        {checked ? '✓' : ''}
                                    </button>
                                    <span className="deen-ach-actions">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const hours = Math.floor(minutes / 60) % 24;
                                                setForm({ mode: 'edit', id: deed.id, title: deed.title, time: `${pad(hours)}:${pad(minutes % 60)}` });
                                            }}
                                        >
                                            {t('تعديل')}
                                        </button>
                                        <button type="button" onClick={() => remove(deed.id)}>
                                            {t('حذف')}
                                        </button>
                                    </span>
                                </li>
                            );
                        })}
                    </ul>

                    {form ? (
                        <div className="deen-ach-form">
                            <input
                                type="text"
                                value={form.title}
                                placeholder={t('اسم العمل')}
                                onChange={(event) => setForm({ ...form, title: event.target.value })}
                            />
                            <input type="time" value={form.time} onChange={(event) => setForm({ ...form, time: event.target.value })} />
                            <div className="deen-ach-form-actions">
                                <button type="button" className="deen-button" onClick={submitForm}>
                                    {t('احفظ')}
                                </button>
                                <button type="button" className="deen-ach-ghost" onClick={() => setForm(null)}>
                                    {t('إلغاء')}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button type="button" className="deen-ach-add" onClick={() => setForm({ mode: 'add', title: '', time: '12:00' })}>
                            {t('أضف عمل')}
                        </button>
                    )}
                </Card>
            ) : (
                <>
                    <Card>
                        <p className="deen-next-label">{t('الإحصائيات')}</p>
                        <ul className="deen-ach-stats">
                            <li>
                                <span>{t('نسبة النهاردة')}</span>
                                <strong>{ar(percent)}٪</strong>
                            </li>
                            <li>
                                <span>{t('السلسلة')}</span>
                                <strong>{streak > 0 ? t2(`${ar(streak)} يوم`, `${streak} days`) : t('لسه ما بدأتش')}</strong>
                            </li>
                            <li>
                                <span>{t('إجمالي الأعمال المعلّمة')}</span>
                                <strong>{ar(totalMarked)}</strong>
                            </li>
                        </ul>
                        <ul className="deen-wird-history">
                            {week.map((day) => (
                                <li key={day.key} className={day.total && day.count === day.total ? 'is-done' : day.count > 0 ? 'is-part' : ''}>
                                    <span>{ar(day.day)}</span>
                                </li>
                            ))}
                        </ul>
                        <p className="deen-next-count">{t('آخر ٧ أيام، الأخير على اليمين')}</p>
                    </Card>

                    <Card>
                        <p className="deen-next-label">{t('سجل بالأيام')}</p>
                        <div className="deen-ach-daynav">
                            <button
                                type="button"
                                onClick={() => {
                                    const [y, m, d] = historyDay.split('-').map(Number);
                                    setHistoryDay(dayKeyOf(new Date(y, m - 1, d - 1)));
                                }}
                            >
                                {t('اليوم اللي قبله')}
                            </button>
                            <span className="deen-ach-daylabel">{arabicDayLabel(historyDay)}</span>
                            <button
                                type="button"
                                disabled={historyDay >= today}
                                onClick={() => {
                                    const [y, m, d] = historyDay.split('-').map(Number);
                                    setHistoryDay(dayKeyOf(new Date(y, m - 1, d + 1)));
                                }}
                            >
                                {t('اليوم اللي بعده')}
                            </button>
                        </div>
                        <p className="deen-ach-sub">
                            {ar(historyList.length)} {t('من')} {ar(items.length)}
                        </p>
                        <ul className="deen-ach-history">
                            {sortDeeds(items, times, lastThird).map(({ deed }) => (
                                <li key={deed.id} className={historyList.includes(deed.id) ? 'is-done' : ''}>
                                    <span>{t(deed.title)}</span>
                                    <span className="deen-ach-history-mark">{historyList.includes(deed.id) ? '✓' : '—'}</span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                </>
            )}
        </>
    );
}
