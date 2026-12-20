/** The Android wrapper around the app reads the prayer times from here, so its home-screen
 *  widget can count down to tomorrow's fajr while the app is closed. Seven days go in one call.
 *  A plain browser has no bridge, and nothing in the page may fail because of that. */
import { clockMinutes, prayerHours, zoneDate } from './prayer';
import { ar } from './format';
import { settingsZone, type Settings } from './settings';

type Hijri = { day: number; month: number; year: number; monthName: string; text: string };
type Day = { date: string; hijriDate: string; hijri: Hijri; fajr: string; sunrise: string; dhuhr: string; asr: string; maghrib: string; isha: string };
type Bridge = { savePrayerTimes?: (json: string) => void };

const DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

const two = (value: number) => String(value).padStart(2, '0');

/* أم القرى هو التقويم اللي التطبيق بيعرض بيه التاريخ، فالودجت بياخده من هنا بدل ما يحسبه لوحده */
const HIJRI_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];

const hijriFormat = (timeZone: string) =>
    new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone });

/** The Hijri date of the city's own calendar day, the same day the times belong to. */
function hijriOf(day: Date, timeZone: string): Hijri {
    const parts = hijriFormat(timeZone).formatToParts(day);
    const pick = (type: string) => Number((parts.find((part) => part.type === type)?.value ?? '0').replace(/[^0-9]/g, ''));
    const d = pick('day');
    const m = pick('month');
    const y = pick('year');
    const monthName = HIJRI_MONTHS[Math.min(11, Math.max(0, m - 1))] ?? '';
    const text = `${ar(d)} ${monthName} ${ar(y)} هـ`;
    return { day: d, month: m, year: y, monthName, text };
}

/** 24-hour HH:MM in the city's own zone, which is how the wrapper stores it. */
function clock(hours: number): string {
    const total = clockMinutes(hours);
    const hour = Math.floor(total / 60) % 24;
    const minute = total % 60;
    return `${two(hour)}:${two(minute)}`;
}

let lastSent = '';

export function publishTodayTimes(now: Date, settings: Settings) {
    try {
        const bridge = (window as unknown as { AndroidBridge?: Bridge }).AndroidBridge;
        if (!bridge || typeof bridge.savePrayerTimes !== 'function') return;
        const tz = settingsZone(settings);
        const days: Day[] = [];
        for (let index = 0; index < DAYS; index += 1) {
            const day = new Date(now.getTime() + index * DAY_MS);
            const times = prayerHours(day, settings, settings.method, settings.asr, tz);
            const stamp = zoneDate(day, tz);
            days.push({
                date: `${stamp.year}-${two(stamp.month)}-${two(stamp.day)}`,
                ...(() => { const h = hijriOf(day, tz); return { hijriDate: h.text, hijri: h }; })(),
                fajr: clock(times.fajr),
                sunrise: clock(times.sunrise),
                dhuhr: clock(times.dhuhr),
                asr: clock(times.asr),
                maghrib: clock(times.maghrib),
                isha: clock(times.isha),
            });
        }
        const json = JSON.stringify({ city: settings.label, tz, days });
        /* the clock ticks every minute; the wrapper only needs a new file when a day rolls over
           or the city or the calculation changes */
        if (json === lastSent) return;
        lastSent = json;
        bridge.savePrayerTimes(json);
    } catch {
        /* the wrapper failing must never take the page with it */
    }
}
