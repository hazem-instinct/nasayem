/** ورد اليوم محليًا: عدّاد اليوم، وسجل الأيام، وسلسلة الأيام المتتابعة.
 *
 *  يوم الورد من أذان الفجر لأذان المغرب بتوقيت المستخدم نفسه (نفس حساب مواقيت الصلاة
 *  في التطبيق)، مش من نص الليل لنص الليل:
 *  - الورد بيتغيّر مع فجر اليوم.
 *  - العدّ بيقفل مع المغرب، وبعد كده الكارت بيقول إن الوقت خلص.
 *  - العدّاد بيتصفّر مع الفجر.
 *  وكل حاجة بتتحسب من الساعة الحالية والمواقيت، فلو التطبيق كان مقفول وقت الفجر
 *  أو المغرب، أول ما يفتح بيلاقي اليوم والوقت الصح.
 */
import { useCallback } from 'react';
import { useLocalState } from '../shim';
import { wirdFor } from '../data/wirds';
import { prayerHours, zoneDate } from './prayer';
import { settingsZone, useSettings } from './settings';
import { useNow } from './useNow';

export type WirdDay = { id: string; count: number; done: boolean };
type WirdState = { days: Record<string, WirdDay> };
export type WirdPhase = 'waiting' | 'open' | 'closed';

const KEY = 'deen.wird.v1';

const pad = (value: number) => String(value).padStart(2, '0');

/** The local calendar day, so the wird turns over at the phone's midnight. */
export function wirdDayKey(date: Date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** تاريخ اليوم بتوقيت المدينة اللي المواقيت محسوبة عليها */
function zoneDayKey(date: Date, timeZone: string) {
    const { year, month, day } = zoneDate(date, timeZone);
    return `${year}-${pad(month)}-${pad(day)}`;
}

/** الساعة الحالية بتوقيت المدينة (٥.٥ يعني ٥:٣٠)، بالثواني عشان العدّ التنازلي يبقى مظبوط */
function zoneHours(date: Date, timeZone: string) {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(date);
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    return get('hour') + get('minute') / 60 + get('second') / 3600;
}

function shift(key: string, days: number) {
    const [year, month, day] = key.split('-').map(Number);
    return wirdDayKey(new Date(year, month - 1, day + days));
}

export function useWird() {
    const { settings } = useSettings();
    /* كل ثانية: العدّ التنازلي للمغرب على الكارت بيتحدّث لوحده */
    const now = useNow(1000);
    const tz = settingsZone(settings);
    const times = prayerHours(now, settings, settings.method, settings.asr, tz);
    const hours = zoneHours(now, tz);
    const phase: WirdPhase = hours < times.fajr ? 'waiting' : hours >= times.maghrib ? 'closed' : 'open';
    /* فاضل قد إيه على المغرب (صفر لو الوقت خلص أو لسه ما بدأش) */
    const maghribLeftMs = phase === 'open' ? Math.max(0, (times.maghrib - hours) * 3_600_000) : 0;

    const [stored, setStored] = useLocalState<WirdState>(KEY, { days: {} });
    const days = stored?.days ?? {};
    const today = zoneDayKey(now, tz);
    /* ورد النهاردة: بيتحدد لوحده من ترتيب الأيام، ومفيش اختيار بإيد المستخدم */
    const wird = wirdFor(today);
    const entry: WirdDay = days[today] ?? { id: wird.id, count: 0, done: false };
    const count = entry.id === wird.id ? entry.count : 0;
    const done = entry.id === wird.id ? entry.done : false;

    const write = useCallback(
        (next: WirdDay) => {
            setStored({ days: { ...days, [today]: next } });
        },
        [days, setStored, today],
    );

    const add = useCallback(
        (step: number) => {
            /* العدّ شغال من الفجر للمغرب بس */
            if (phase !== 'open') return;
            const next = Math.max(0, Math.min(wird.target * 2, count + step));
            write({ id: wird.id, count: next, done: done || next >= wird.target });
        },
        [count, done, phase, wird.id, wird.target, write],
    );

    const finish = useCallback(() => {
        if (phase !== 'open') return;
        write({ id: wird.id, count: Math.max(count, wird.target), done: true });
    }, [count, phase, wird.target, write]);

    const reset = useCallback(() => {
        if (phase !== 'open') return;
        write({ id: wird.id, count: 0, done: false });
    }, [phase, wird.id, write]);

    /* سلسلة الأيام: بنعدّ ورا من النهاردة (أو من إمبارح لو النهاردة لسه ما خلصش) */
    let streak = 0;
    let cursor = done ? today : shift(today, -1);
    for (let i = 0; i < 400; i += 1) {
        const day = days[cursor];
        if (!day || !day.done) break;
        streak += 1;
        cursor = shift(cursor, -1);
    }

    const history = Array.from({ length: 7 }, (_, index) => {
        const key = shift(today, -index);
        const day = days[key];
        return { key, done: !!day?.done, count: day?.count ?? 0 };
    });

    return {
        wird,
        count,
        done,
        add,
        finish,
        reset,
        streak,
        history,
        dayKey: today,
        phase,
        fajr: times.fajr,
        maghrib: times.maghrib,
        maghribLeftMs,
    };
}
