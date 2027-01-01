/* صور القراء: مابنحطّش صورة من مصدر مش واضح. لحد ما يبقى فيه مصدر متفق عليه،
   القايمة فاضية والتطبيق بيرسم دايرة بحرف من الاسم — مفيش مكان فاضي في أي حال. */
/* كل صورة اتأكدنا إنها للقارئ ده بالظبط: من مقالته على ويكيبيديا (P18 في ويكي‌داتا،
   مصدرها ويكيميديا كومنز)، أو من صفحته على tvquran.com / recitid.ai اللي عنوانها
   باسمه والصورة نفسها مسمّاة باسمه. اللي مش لاقيين له صورة مؤكدة بياخد دايرة بحرفين. */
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
    husary: `${BASE}/husary.jpg`,
    'husary-mujawwad': `${BASE}/husary.jpg`,
    'husary-muallim': `${BASE}/husary.jpg`,
    tablawy: `${BASE}/tablawy.jpg`,
    ayyoub: `${BASE}/ayyoub.jpg`,
    qatami: `${BASE}/qatami.jpg`,
    dussary: `${BASE}/dussary.jpg`,
    muaiqly: `${BASE}/muaiqly.jpg`,
    budair: `${BASE}/budair.jpg`,
    juhany: `${BASE}/juhany.jpg`,
    bukhatir: `${BASE}/bukhatir.jpg`,
    rifai: `${BASE}/rifai.jpg`,
    jibreel: `${BASE}/jibreel.jpg`,
    suesy: `${BASE}/suesy.jpg`,
    alili: `${BASE}/alili.jpg`,
    basfar: `${BASE}/basfar.jpg`,
    matroud: `${BASE}/matroud.jpg`,
    shaatree: `${BASE}/shaatree.jpg`,
    ajamy: `${BASE}/ajamy.jpg`,
    alaqimy: `${BASE}/alaqimy.jpg`,
    jabir: `${BASE}/jabir.jpg`,
    abbad: `${BASE}/faresabbad.jpg`,
    akhdar: `${BASE}/akhdar.jpg`,
    qahtanee: `${BASE}/qahtanee.jpg`,
    abdulkareem: `${BASE}/abdulkareem.jpg`,
    qasim: `${BASE}/qasim.jpg`,
    sahl: `${BASE}/sahl.jpg`,
    salamah: `${BASE}/salamah.jpg`,
    tunaiji: `${BASE}/tunaiji.jpg`,
    banna: `${BASE}/banna.jpg`,
    mansoori: `${BASE}/mansoori.jpg`,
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
