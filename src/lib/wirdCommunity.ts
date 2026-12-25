/** عدّاد «كام واحد خلّص الورد» على مستوى كل الناس.
 *
 *  ده محتاج تخزين على السيرفر (KV أو D1 على الـWorker)، وهو **مش موصّل** دلوقتي بقرار من
 *  المنسّق لحد ما حازم يقول عايز عدّاد جماعي ولا شخصي. عشان كده الدالة بترجّع null دايمًا
 *  والشاشة ما بتعرضش رقم جماعي أصلًا، ومفيش أي رقم مخترع بيتعرض للمستخدم.
 *
 *  لما يتقرر: بدّل الجسم بنداء `fetch(`${WORKER}/wird/today`)` وبعدها اعرض الرقم في شاشة
 *  الورد. الواجهة تحت جاهزة ومفصولة عن الباقي.
 */
export type WirdCommunity = { day: string; finished: number } | null;

const ENDPOINT = ''; // فاضي عن قصد: مفيش سيرفر متوصّل

export async function readCommunityWird(_dayKey: string): Promise<WirdCommunity> {
    if (!ENDPOINT) return null;
    try {
        const response = await fetch(`${ENDPOINT}/wird/today`, { headers: { accept: 'application/json' } });
        if (!response.ok) return null;
        const body = (await response.json()) as { day?: string; finished?: number };
        if (typeof body.finished !== 'number' || !Number.isFinite(body.finished)) return null;
        return { day: String(body.day ?? ''), finished: body.finished };
    } catch {
        return null;
    }
}
