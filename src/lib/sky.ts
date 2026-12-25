/** The sky over the app follows the day he actually has: fajr before sunrise, day until
 *  maghrib, sunset until isha, and night after that. It is read from our own calculated
 *  prayer times, never from a fixed clock, so it moves when the times move. */
import { prayerHours, type PrayerKey } from './prayer';

export type Sky = 'fajr' | 'day' | 'sunset' | 'night';

export const SKY_NAMES: Record<Sky, string> = {
    fajr: 'الفجر',
    day: 'النهار',
    sunset: 'المغرب',
    night: 'الليل',
};

/** The city's own wall-clock hour, as decimal hours, for the instant `date`. */
function wallHours(date: Date, timeZone: string): number {
    try {
        const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(date);
        const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
        return (get('hour') % 24) + get('minute') / 60;
    } catch {
        return date.getHours() + date.getMinutes() / 60;
    }
}

/** Which sky belongs to this instant, from the prayer times of its own day. */
export function skyAt(date: Date, coords: { lat: number; lon: number }, methodId: string, asrFactor: number, timeZone: string): Sky {
    let hours: Record<PrayerKey, number>;
    try {
        hours = prayerHours(date, coords, methodId, asrFactor, timeZone);
    } catch {
        return 'night';
    }
    const now = wallHours(date, timeZone);
    const fajr = hours.fajr;
    const sunrise = hours.sunrise;
    const maghrib = hours.maghrib;
    const isha = hours.isha;
    if (![fajr, sunrise, maghrib, isha].every((value) => Number.isFinite(value))) return 'night';
    if (now >= isha || now < fajr) return 'night';
    if (now < sunrise) return 'fajr';
    if (now < maghrib) return 'day';
    return 'sunset';
}
