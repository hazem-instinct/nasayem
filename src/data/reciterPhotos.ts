/* صور القراء: مابنحطّش صورة من مصدر مش واضح. لحد ما يبقى فيه مصدر متفق عليه،
   القايمة فاضية والتطبيق بيرسم دايرة بحرف من الاسم — مفيش مكان فاضي في أي حال. */
/* كل صورة اتأكدنا إنها للقارئ ده بالظبط: جاية من صورة المقالة بتاعته على ويكيبيديا
   (خاصية P18 في ويكي‌داتا)، يعني المصدر نفسه بيسمّيه. اللي مالوش صورة بياخد دايرة بحرف.
   المصدر: Wikimedia Commons. */
const BASE = './photos/reciters';
export const RECITER_PHOTOS: Record<string, string> = {
    alafasy: `${BASE}/alafasy.jpg`,
    'basit-murattal': `${BASE}/basit.jpg`,
    'basit-mujawwad': `${BASE}/basit.jpg`,
    sudais: `${BASE}/sudais.jpg`,
    shuraym: `${BASE}/shuraim.jpg`,
    ghamdi: `${BASE}/ghamdi.jpg`,
    hudhaify: `${BASE}/hudhaify.jpg`,
    minshawy: `${BASE}/minshawy.jpg`,
    'minshawy-mujawwad': `${BASE}/minshawy.jpg`,
    'minshawy-teacher': `${BASE}/minshawy.jpg`,
    neana: `${BASE}/neana.jpg`,
    sowaid: `${BASE}/sowaid.jpg`,
};

export function reciterPhoto(id: string): string | undefined {
    return RECITER_PHOTOS[id];
}

/** الحرفان اللي في الدايرة: أول حرفين من اسم القارئ زي ما هو مكتوب.
    حرف واحد (زي «م») كان بيتقرا زي علامة استفهام، فبقوا اتنين. */
export function reciterInitial(name: string): string {
    const clean = (name || '').replace(/[()«»\[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
    return clean ? Array.from(clean).slice(0, 2).join('') : '•';
}
