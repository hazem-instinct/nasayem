import React from 'react';
import { Card, CardTitle } from '../components/ui';
import { ar } from '../lib/format';
import { t, t2 } from '../lib/i18n';
import { settingsZone, useSettings } from '../lib/settings';
import { prayerHours } from '../lib/prayer';
import { useNow } from '../lib/useNow';
import { useLocalState } from '../shim';
import { DAY_STEPS, PART_LABELS, type DayPart } from '../data/prophetDay';

/** يوم النبي ﷺ: خطوات مرتبة على مواقيت الصلاة، كل خطوة تحتها مصدرها،
 *  والعلامات ✓ بتتحفظ لليوم وبتتصفّر لوحدها بكرة. */
const KEY = 'deen.prophetday.v1';
type State = { days: Record<string, string[]> };

const pad = (value: number) => String(value).padStart(2, '0');
const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export default function ProphetDay() {
    const [stored, setStored] = useLocalState<State>(KEY, { days: {} });
    const days = stored?.days ?? {};
    const today = dayKey();
    const checked = days[today] ?? [];

    const now = useNow();
    const { settings } = useSettings();
    const tz = settingsZone(settings);
    const times = prayerHours(now, settings, settings.method, settings.asr, tz);
    const hour = now.getHours() + now.getMinutes() / 60;

    const partNow: DayPart =
        hour < times.fajr ? 'night' : hour < times.dhuhr ? 'morning' : hour < times.asr ? 'dhuhr' : hour < times.maghrib ? 'asr' : hour < times.isha ? 'maghrib' : hour < times.isha + 1.5 ? 'isha' : 'night';

    /* الدوسة السريعة ورا التانية: بنقرأ آخر قيمة من مرجع، وإلا الدوسة التانية
       بتكتب فوق الأولى وتضيع العلامة */
    const latest = React.useRef<string[]>(checked);
    React.useEffect(() => {
        latest.current = checked;
    }, [checked]);
    const toggle = (id: string) => {
        const base = latest.current;
        const next = base.includes(id) ? base.filter((value) => value !== id) : [...base, id];
        latest.current = next;
        setStored({ days: { ...days, [today]: next } });
    };

    const groups = DAY_STEPS.reduce<Record<string, typeof DAY_STEPS>>((all, step) => {
        (all[step.when] = all[step.when] ?? []).push(step);
        return all;
    }, {});

    return (
        <>
            <Card className="deen-next is-gold">
                <p className="deen-next-label">{t('حياة النبي ﷺ — يوم كامل')}</p>
                <p className="deen-pd-count">
                    {ar(checked.length)} / {ar(DAY_STEPS.length)} {t('خطوة النهاردة')}
                </p>
                <p className="deen-pd-hint">{t('دوس على الدايرة لما تخلص الخطوة. العلامات بتتحفظ لليوم وبترجع صفر بكرة.')}</p>
            </Card>

            {Object.keys(groups).map((key) => {
                const part = key as DayPart;
                const isNow = part === partNow;
                return (
                    <Card key={part} className={isNow ? 'deen-pd-card is-now' : 'deen-pd-card'}>
                        <CardTitle hint={isNow ? t('دلوقتي') : undefined}>{t(PART_LABELS[part])}</CardTitle>
                        <ul className="deen-pd-list">
                            {groups[part].map((step) => {
                                const on = checked.includes(step.id);
                                return (
                                    <li key={step.id} className={on ? 'deen-pd-item is-done' : 'deen-pd-item'}>
                                        <button
                                            type="button"
                                            className="deen-pd-check"
                                            aria-pressed={on}
                                            aria-label={t(step.title)}
                                            onClick={() => toggle(step.id)}
                                        >
                                            {on ? '✓' : ''}
                                        </button>
                                        <div className="deen-pd-body">
                                            <p className="deen-pd-title">{t(step.title)}</p>
                                            <p className="deen-pd-text">{t(step.text)}</p>
                                            <p className="deen-pd-src">{t(step.source)}</p>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </Card>
                );
            })}

            <Card>
                <p className="deen-pd-note">
                    {t2(
                        'كل خطوة مكتوب تحتها أصلها من الكتاب، من غير ترقيم عشان ما ننسبش رقم حديث غلط. واللي ما ثبتش ما حطيناهوش.',
                        'Every step shows its source by book, without hadith numbers, and anything not established was left out.',
                    )}
                </p>
            </Card>
        </>
    );
}
