/** Hijri dates for the calendar screens, on Umm al-Qura, the same calendar the app's
 *  hijriText() already prints. Everything here works on a "day date": a Date pinned to
 *  12:00 UTC of the Gregorian day, so formatting it in any city's time zone lands on the
 *  same calendar day and the weekday can be read with getUTCDay(). */

export type HijriParts = { day: number; month: number; year: number };
export type YMD = { year: number; month: number; day: number };

export const DAY_MS = 86400000;

export const HIJRI_MONTHS = [
    'محرم',
    'صفر',
    'ربيع الأول',
    'ربيع الآخر',
    'جمادى الأولى',
    'جمادى الآخرة',
    'رجب',
    'شعبان',
    'رمضان',
    'شوال',
    'ذو القعدة',
    'ذو الحجة',
];

export const GREGORIAN_MONTHS = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
];

/** Sunday first, the way the Arabic week is printed. */
export const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const WEEKDAYS_SHORT = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];

/** A date at 12:00 UTC for the given Gregorian day. */
export function dayDate(year: number, month: number, day: number): Date {
    return new Date(Date.UTC(year, month - 1, day, 12));
}

export function addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * DAY_MS);
}

export function dayDiff(from: Date, to: Date): number {
    return Math.round((to.getTime() - from.getTime()) / DAY_MS);
}

/** The Gregorian day a moment falls on, in the given time zone. */
export function zoneYMD(date: Date, timeZone: string): YMD {
    const parts = new Intl.DateTimeFormat('en-US-u-ca-gregory-nu-latn', {
        timeZone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
    }).formatToParts(date);
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    return { year: get('year'), month: get('month'), day: get('day') };
}

/** Today, as a day date in the given time zone. */
export function todayDate(timeZone: string): Date {
    const { year, month, day } = zoneYMD(new Date(), timeZone);
    return dayDate(year, month, day);
}

const hijriFormat = (timeZone: string) =>
    new Intl.DateTimeFormat('en-US-u-ca-islamic-umalqura-nu-latn', {
        timeZone,
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
    });

export function hijriParts(date: Date, timeZone: string): HijriParts {
    const parts = hijriFormat(timeZone).formatToParts(date);
    const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    return { day: get('day'), month: get('month'), year: get('year') };
}

/** A rough Gregorian estimate for the first of a Hijri month, from the arithmetic calendar.
 *  It is only a starting point: the real first day is found by walking to it. */
function hijriSeed(year: number, month: number): number {
    const days = Math.round((year - 1) * 354.367072) + Math.round((month - 1) * 29.530588);
    return Date.UTC(622, 6, 16, 12) + days * DAY_MS;
}

/** The Gregorian day the given Hijri month starts on. */
export function hijriMonthStart(year: number, month: number, timeZone: string): Date {
    let ms = hijriSeed(year, month) - 50 * DAY_MS;
    for (let step = 0; step < 110; step += 1) {
        const date = new Date(ms);
        const parts = hijriParts(date, timeZone);
        if (parts.day === 1 && parts.month === month && parts.year === year) return date;
        ms += DAY_MS;
    }
    return new Date(hijriSeed(year, month));
}

/** 29 or 30, read off the calendar itself rather than assumed. */
export function hijriMonthLength(year: number, month: number, timeZone: string): number {
    const start = hijriMonthStart(year, month, timeZone);
    const first = hijriParts(start, timeZone);
    let length = 1;
    for (let step = 1; step <= 31; step += 1) {
        const parts = hijriParts(addDays(start, step), timeZone);
        if (parts.month !== first.month || parts.year !== first.year) break;
        length = step + 1;
    }
    return length;
}

export function gregorianMonthLength(year: number, month: number): number {
    return new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
}

export function shiftHijriMonth(year: number, month: number, delta: number): { year: number; month: number } {
    const index = (year * 12 + (month - 1)) + delta;
    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function shiftGregorianMonth(year: number, month: number, delta: number): { year: number; month: number } {
    const index = (year * 12 + (month - 1)) + delta;
    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** "١٢ رجب ١٤٤٨ هـ" — the shape the rest of the app prints. */
export function hijriLong(parts: HijriParts, ar: (value: number | string) => string): string {
    return `${ar(parts.day)} ${HIJRI_MONTHS[parts.month - 1]} ${ar(parts.year)} هـ`;
}

/** "٢٠ ديسمبر ٢٠٢٦" */
export function gregorianLong(ymd: YMD, ar: (value: number | string) => string): string {
    return `${ar(ymd.day)} ${GREGORIAN_MONTHS[ymd.month - 1]} ${ar(ymd.year)}`;
}
