/* عدّاد «عدد الناس» اللي فتحوا التطبيق.
   خدمة عدّ مجانية من غير حساب ولا توكن (نفس اللي بيعدّ الوِرد)، والتطبيق بيكلمها
   مرة واحدة بس من كل جهاز: أول فتح بيتولّد معرّف عشوائي محلي، وبعد كده مفيش أي طلب تاني.
   مفيش أي بيانات شخصية: لا اسم ولا رقم ولا موقع — المعرّف العشوائي بيقعد على الجهاز بس.
   لو الخدمة وقعت أو بطّلت، الدوال دي بترجّع null وخلاص: مفيش رسالة خطأ ولا تعطيل. */

const BASE = 'https://abacus.jasoncameron.dev';
const NS = 'nasayem-installs';
const KEY = 'total';
const ID_KEY = 'deen.install.id';
const DONE_KEY = 'deen.install.counted';

/** معرّف عشوائي للجهاز، بيتولّد مرة واحدة وبيفضل على الجهاز. */
function deviceId(): string {
    try {
        /* مخزّن كـJSON: التطبيق بيمسح أي مفتاح deen.* مش JSON سليم وقت الإصلاح */
        const existing = localStorage.getItem(ID_KEY);
        if (existing) {
            try {
                const parsed = JSON.parse(existing);
                if (typeof parsed === 'string' && parsed) return parsed;
            } catch {
                /* قيمة قديمة بايظة: بنولّد واحدة جديدة */
            }
        }
        const bytes = new Uint8Array(12);
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            crypto.getRandomValues(bytes);
        } else {
            for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
        }
        const id = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
        localStorage.setItem(ID_KEY, JSON.stringify(id));
        return id;
    } catch {
        return '';
    }
}

function readValue(json: unknown): number | null {
    const value = (json as { value?: unknown } | null)?.value;
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}

/** بيسجّل أول فتح على الجهاز مرة واحدة بس، وبيرجّع العدد الكلي أو null. */
export async function countInstall(): Promise<number | null> {
    try {
        if (localStorage.getItem(DONE_KEY) === '1') return null;
        const id = deviceId();
        if (!id) return null;
        const res = await fetch(`${BASE}/hit/${NS}/${KEY}`, { cache: 'no-store' });
        if (!res.ok) return null;
        const value = readValue(await res.json());
        if (value !== null) localStorage.setItem(DONE_KEY, '1');
        return value;
    } catch {
        return null;
    }
}

/** قراءة العدد الكلي من غير ما نسجّل فتح جديد. */
export async function readInstalls(): Promise<number | null> {
    try {
        const res = await fetch(`${BASE}/get/${NS}/${KEY}`, { cache: 'no-store' });
        if (!res.ok) return null;
        return readValue(await res.json());
    } catch {
        return null;
    }
}
