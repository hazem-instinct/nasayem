/** ورد اليوم محليًا: عدّاد اليوم، وسجل الأيام، وسلسلة الأيام المتتابعة. */
import { useCallback } from 'react';
import { useLocalState } from '../shim';
import { WIRDS, wirdFor } from '../data/wirds';

export type WirdDay = { id: string; count: number; done: boolean };
type WirdState = { days: Record<string, WirdDay>; chosen?: Record<string, string> };

const KEY = 'deen.wird.v1';
const DAY_MS = 86400000;

const pad = (value: number) => String(value).padStart(2, '0');

/** The local calendar day, so the wird turns over at the phone's midnight. */
export function wirdDayKey(date: Date = new Date()) {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function shift(key: string, days: number) {
    const [year, month, day] = key.split('-').map(Number);
    return wirdDayKey(new Date(year, month - 1, day + days));
}

export function useWird() {
    const [stored, setStored] = useLocalState<WirdState>(KEY, { days: {} });
    const days = stored?.days ?? {};
    const today = wirdDayKey();
    /* ورد النهاردة: اللي هو اختاره بإيده، وإلا ورد اليوم من الترتيب */
    const chosenId = stored?.chosen?.[today];
    const wird = (chosenId && WIRDS.find((item) => item.id === chosenId)) || wirdFor(today);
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
            const next = Math.max(0, Math.min(wird.target * 2, count + step));
            write({ id: wird.id, count: next, done: done || next >= wird.target });
        },
        [count, done, wird.id, wird.target, write],
    );

    const choose = useCallback(
        (id: string) => {
            setStored({ days, chosen: { ...(stored?.chosen ?? {}), [today]: id } });
        },
        [days, setStored, stored, today],
    );

    const finish = useCallback(() => {
        write({ id: wird.id, count: Math.max(count, wird.target), done: true });
    }, [count, wird.target, write]);

    const reset = useCallback(() => {
        write({ id: wird.id, count: 0, done: false });
    }, [wird.id, write]);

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

    return { wird, count, done, add, finish, reset, choose, streak, history, dayKey: today };
}
