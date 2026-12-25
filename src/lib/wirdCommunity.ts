/** عدّاد «كام واحد خلّص الورد» على مستوى كل الناس.
 *
 *  الرقم مجهول تمامًا: مفتاح الجهاز عشوائي بيتولد على التليفون، مفيش رقم تليفون ولا حساب
 *  ولا تخزين لعنوان IP، والسيرفر بيمنع نفس الجهاز يزوّد العدّاد أكتر من مرة في اليوم.
 *
 *  ENDPOINT فاضي لحد ما الـWorker يتنشر (محتاج صلاحية D1 على حساب كلاودفلير).
 *  طول ما هو فاضي: مفيش أي نداء شبكة، والشاشة ما بتعرضش رقم جماعي خالص.
 */
export type WirdCommunity = { day: string; finished: number } | null;

const ENDPOINT = '';
const DEVICE_KEY = 'deen.wird.device.v1';

/** معرّف عشوائي للجهاز، بيتولد مرة واحدة وبيفضل محلي. مش مربوط بأي حاجة عن صاحبه. */
function deviceId(): string {
    try {
        const saved = window.localStorage.getItem(DEVICE_KEY);
        if (saved && /^[0-9a-z-]{8,40}$/i.test(saved)) return saved;
        const fresh = Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');
        window.localStorage.setItem(DEVICE_KEY, fresh);
        return fresh;
    } catch {
        return '';
    }
}

export async function readCommunityWird(day: string, wird: string): Promise<WirdCommunity> {
    if (!ENDPOINT) return null;
    try {
        const response = await fetch(`${ENDPOINT}/wird?day=${encodeURIComponent(day)}&wird=${encodeURIComponent(wird)}`, { headers: { accept: 'application/json' } });
        if (!response.ok) return null;
        const body = (await response.json()) as { finished?: number };
        if (typeof body.finished !== 'number' || !Number.isFinite(body.finished)) return null;
        return { day, finished: body.finished };
    } catch {
        return null;
    }
}

export async function finishCommunityWird(day: string, wird: string): Promise<WirdCommunity> {
    if (!ENDPOINT) return null;
    const device = deviceId();
    if (!device) return null;
    try {
        const response = await fetch(`${ENDPOINT}/wird?day=${encodeURIComponent(day)}&wird=${encodeURIComponent(wird)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ device }),
        });
        if (!response.ok) return null;
        const body = (await response.json()) as { finished?: number };
        if (typeof body.finished !== 'number' || !Number.isFinite(body.finished)) return null;
        return { day, finished: body.finished };
    } catch {
        return null;
    }
}
