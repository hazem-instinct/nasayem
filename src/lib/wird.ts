/** أوراد اليوم محليًا: عدّاد كل جزء من كل ورد، وسجل الأيام، وسلسلة الأيام المتتابعة.
 *
 *  يوم الورد من أذان الفجر لأذان المغرب بتوقيت المستخدم نفسه (نفس حساب مواقيت الصلاة
 *  في التطبيق)، مش من نص الليل لنص الليل:
 *  - الأوراد بتتغيّر مع فجر اليوم.
 *  - العدّ بيقفل مع المغرب، وبعد كده الكارت بيقول إن الوقت خلص.
 *  - العدّادات بتتصفّر مع الفجر.
 *
 *  اليوم ممكن يكون فيه أكتر من ورد (زي الجمعة: الكهف والصلاة على النبي مع ورد اليوم)،
 *  وكل ورد بعدّاده وزرار «انتهيت» بتاعه، واليوم بيتعلّم خلص لما كلهم يخلصوا.
 */
import { useCallback } from 'react';
import { useLocalState } from '../shim';
import { wirdsFor, wirdTarget, type Wird } from '../data/wirds';
import { prayerHours, zoneDate } from './prayer';
import { settingsZone, useSettings } from './settings';
import { useNow } from './useNow';

export type WirdProgress = { parts: number[]; done: boolean };
type DayStored = { wirds?: Record<string, WirdProgress>; id?: string; parts?: number[]; count?: number; done?: boolean };
type Stored = { days: Record<string, DayStored> };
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

/** عدّادات ورد واحد من اليوم المحفوظ (وبنقبل الشكل القديم: count واحد) */
function progressFor(day: DayStored | undefined, wird: Wird): WirdProgress {
    const targets = wird.parts.map((part) => part.count);
    const saved = day?.wirds?.[wird.id];
    if (saved && Array.isArray(saved.parts) && saved.parts.length === targets.length) {
        return {
            parts: saved.parts.map((value, index) => Math.max(0, Math.min(targets[index], Number(value) || 0))),
            done: !!saved.done,
        };
    }
    /* الشكل القديم: يوم واحد فيه ورد واحد بعدّاد واحد */
    const parts = targets.map(() => 0);
    if (day && day.id === wird.id && typeof day.count === 'number' && day.count > 0) {
        parts[0] = Math.min(targets[0], day.count);
    }
    return { parts, done: !!(day && day.id === wird.id && day.done) };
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
    /* أوراد النهاردة: ورد اليوم من الترتيب، وأيام خاصة زي الجمعة بيزيد عليها وردها */
    const wirds = wirdsFor(today);
    const progress = wirds.map((wird) => progressFor(days[today], wird));
    const doneCount = progress.filter((item) => item.done).length;
    const allDone = wirds.length > 0 && doneCount === wirds.length;

    const save = useCallback(
        (next: WirdProgress[]) => {
            const map: Record<string, WirdProgress> = {};
            wirds.forEach((wird, index) => {
                map[wird.id] = next[index];
            });
            setStored({ days: { ...days, [today]: { wirds: map, done: next.every((item) => item.done) } } });
        },
        [days, setStored, today, wirds],
    );

    const add = useCallback(
        (index: number, step: number) => {
            /* العدّ شغال من الفجر للمغرب بس */
            if (phase !== 'open') return;
            const wird = wirds[index];
            if (!wird) return;
            const targets = wird.parts.map((part) => part.count);
            const current = progress[index];
            const next = current.parts.slice();
            let left = step;
            for (let i = 0; i < next.length && left > 0; i += 1) {
                const room = targets[i] - next[i];
                if (room <= 0) continue;
                const take = Math.min(room, left);
                next[i] += take;
                left -= take;
            }
            const complete = next.every((value, i) => value >= targets[i]);
            const updated = progress.slice();
            updated[index] = { parts: next, done: current.done || complete };
            save(updated);
        },
        [phase, progress, save, wirds],
    );

    const finish = useCallback(
        (index: number) => {
            if (phase !== 'open') return;
            const wird = wirds[index];
            if (!wird) return;
            const updated = progress.slice();
            updated[index] = { parts: wird.parts.map((part) => part.count), done: true };
            save(updated);
        },
        [phase, progress, save, wirds],
    );

    const reset = useCallback(
        (index: number) => {
            if (phase !== 'open') return;
            const wird = wirds[index];
            if (!wird) return;
            const updated = progress.slice();
            updated[index] = { parts: wird.parts.map(() => 0), done: false };
            save(updated);
        },
        [phase, progress, save, wirds],
    );

    /* سلسلة الأيام: بنعدّ ورا من النهاردة (أو من إمبارح لو النهاردة لسه ما خلصش) */
    let streak = 0;
    let cursor = allDone ? today : shift(today, -1);
    for (let i = 0; i < 400; i += 1) {
        const day = days[cursor];
        if (!day) break;
        const dayDone = typeof day.done === 'boolean' ? day.done : !!(day.wirds && Object.values(day.wirds).every((item) => item.done));
        if (!dayDone) break;
        streak += 1;
        cursor = shift(cursor, -1);
    }

    const history = Array.from({ length: 7 }, (_, index) => {
        const key = shift(today, -index);
        const day = days[key];
        const dayDone = !!day && (typeof day.done === 'boolean' ? day.done : !!(day.wirds && Object.values(day.wirds).every((item) => item.done)));
        const parts = day?.wirds ? Object.values(day.wirds).reduce((sum, item) => sum + item.parts.reduce((a, b) => a + b, 0), 0) : day?.count ?? 0;
        return { key, done: dayDone, count: parts };
    });

    return {
        wirds,
        progress,
        doneCount,
        allDone,
        target: wirds.map((wird) => wirdTarget(wird)),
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
