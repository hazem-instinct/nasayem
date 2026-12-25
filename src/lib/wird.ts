/** ورد اليوم محليًا: عدّاد كل جزء، وسجل الأيام، وسلسلة الأيام المتتابعة.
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
import { wirdFor, wirdTarget } from '../data/wirds';
import { prayerHours, zoneDate } from './prayer';
import { settingsZone, useSettings } from './settings';
import { useNow } from './useNow';

/** كل جزء عدده متسجل لوحده، عشان الكارت يعرض تقدّم كل جزء على حدة */
export type WirdDay = { id: string; parts: number[]; done: boolean };
type Stored = { days: Record<string, WirdDay | { id: string; count: number; done: boolean }> };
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

    const [stored, setStored] = useLocalState<Stored>(KEY, { days: {} });
    const days = stored?.days ?? {};
    const today = zoneDayKey(now, tz);
    /* ورد النهاردة: بيتحدد لوحده من ترتيب الأيام، ومفيش اختيار بإيد المستخدم */
    const wird = wirdFor(today);
    const targets = wird.parts.map((part) => part.count);
    const target = wirdTarget(wird);

    /* العدّادات المحفوظة: بنقبل الشكل القديم (count واحد) ونحوّله لأجزاء */
    const saved = days[today];
    const savedParts = saved && saved.id === wird.id ? (saved as WirdDay).parts : undefined;
    const savedCount = saved && saved.id === wird.id ? (saved as { count?: number }).count : undefined;
    let counts: number[];
    if (Array.isArray(savedParts) && savedParts.length === targets.length) {
        counts = savedParts.map((value, index) => Math.max(0, Math.min(targets[index], Number(value) || 0)));
    } else {
        counts = targets.map(() => 0);
        if (typeof savedCount === 'number' && savedCount > 0) counts[0] = Math.min(targets[0], savedCount);
    }
    const done = !!(saved && saved.id === wird.id && saved.done);
    const count = counts.reduce((sum, value) => sum + value, 0);
    const firstOpen = counts.findIndex((value, index) => value < targets[index]);
    const partIndex = firstOpen === -1 ? targets.length - 1 : firstOpen;

    const write = useCallback(
        (parts: number[], nextDone: boolean) => {
            setStored({ days: { ...days, [today]: { id: wird.id, parts, done: nextDone } } });
        },
        [days, setStored, today, wird.id],
    );

    const add = useCallback(
        (step: number) => {
            /* العدّ شغال من الفجر للمغرب بس */
            if (phase !== 'open') return;
            const next = counts.slice();
            let left = step;
            for (let i = 0; i < next.length && left > 0; i += 1) {
                const room = targets[i] - next[i];
                if (room <= 0) continue;
                const take = Math.min(room, left);
                next[i] += take;
                left -= take;
            }
            const complete = next.every((value, index) => value >= targets[index]);
            write(next, done || complete);
        },
        [counts, done, phase, targets, write],
    );

    const finish = useCallback(() => {
        if (phase !== 'open') return;
        write(targets.slice(), true);
    }, [phase, targets, write]);

    const reset = useCallback(() => {
        if (phase !== 'open') return;
        write(targets.map(() => 0), false);
    }, [phase, targets, write]);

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
        const dayCount = day && Array.isArray((day as WirdDay).parts) ? (day as WirdDay).parts.reduce((a, b) => a + b, 0) : (day as { count?: number } | undefined)?.count ?? 0;
        return { key, done: !!day?.done, count: dayCount };
    });

    return {
        wird,
        parts: counts,
        targets,
        partIndex,
        count,
        target,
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
