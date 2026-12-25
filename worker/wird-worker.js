/** عدّاد «كام واحد خلّص الورد» — رقم مجهول تمامًا.
 *
 *  - المفتاح (اليوم، الورد، معرّف الجهاز) بيمنع نفس الجهاز يزوّد العدّاد أكتر من مرة في اليوم.
 *  - مفيش أي بيانات شخصية: لا رقم تليفون، لا حساب، ولا تخزين لعنوان IP.
 *  - CORS مقفول على hazem-instinct.github.io زي باقي الـWorkers بتاعتنا.
 *
 *  التخزين: D1 (مش KV). KV في الخطة المجانية حدّه ١٠٠٠ كتابة في اليوم، والعدّاد ده بيوصلها
 *  بسرعة. D1 المجاني أوسع في الكتابة.
 *
 *  الجدول المطلوب (يتشغّل مرة واحدة):
 *    CREATE TABLE IF NOT EXISTS finishes (
 *      day TEXT NOT NULL, wird TEXT NOT NULL, device TEXT NOT NULL,
 *      at INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY (day, wird, device)
 *    );
 */
const ORIGIN = 'https://hazem-instinct.github.io';
const cors = {
    'access-control-allow-origin': ORIGIN,
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'Origin',
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...cors } });
const clean = (value, max) => String(value || '').replace(/[^0-9A-Za-z_-]/g, '').slice(0, max);

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
        if (url.pathname !== '/wird') return json({ error: 'not found' }, 404);
        const day = clean(url.searchParams.get('day'), 10);
        const wird = clean(url.searchParams.get('wird'), 24);
        if (!day || !wird) return json({ error: 'bad request' }, 400);
        const db = env.WIRD_DB;
        if (!db) return json({ error: 'no storage' }, 500);
        if (request.method === 'POST') {
            let body = {};
            try {
                body = await request.json();
            } catch {
                body = {};
            }
            const device = clean(body.device, 32);
            if (!device) return json({ error: 'bad request' }, 400);
            await db.prepare('INSERT OR IGNORE INTO finishes (day, wird, device) VALUES (?, ?, ?)').bind(day, wird, device).run();
        }
        const row = await db.prepare('SELECT COUNT(*) AS finished FROM finishes WHERE day = ? AND wird = ?').bind(day, wird).first();
        return json({ day, wird, finished: Number(row?.finished || 0) });
    },
};
