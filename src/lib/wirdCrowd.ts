/* العدّاد الجماعي لورد النهاردة.
   خدمة عدّ مجانية من غير حساب ولا توكن، والتطبيق بيكلمها على طول من المتصفح.
   لو الخدمة وقعت أو بطّلت، الدوال دي بترجّع null والرقم بيختفي من غير أي رسالة خطأ. */

const NS = 'nasayem-wird';
const BASE = 'https://abacus.jasoncameron.dev';

/** مفتاح اليوم بتوقيت القاهرة، بالشكل YYYY-MM-DD. */
export function crowdDayKey(now: Date = new Date()): string {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Africa/Cairo',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(now);
    } catch {
        return now.toISOString().slice(0, 10);
    }
}

function flagKey(day: string) {
    return `deen.wird.crowd.${day}`;
}

function readValue(json: unknown): number | null {
    const value = (json as { value?: unknown } | null)?.value;
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

/** بيسجّل «خلصت النهاردة» مرة واحدة بس من كل جهاز، وبيرجّع عدد اللي خلّصوا. */
export async function crowdFinish(day: string): Promise<number | null> {
    try {
        const counted = localStorage.getItem(flagKey(day)) === '1';
        const res = await fetch(`${BASE}/${counted ? 'get' : 'hit'}/${NS}/${day}`, { cache: 'no-store' });
        if (!res.ok) return null;
        const value = readValue(await res.json());
        if (value !== null && !counted) localStorage.setItem(flagKey(day), '1');
        return value;
    } catch {
        return null;
    }
}
