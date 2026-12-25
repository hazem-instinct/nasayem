/** أوراد اليوم: كل ورد بأجزائه وصيغته الشرعية وعدده ومصدره.
 *
 *  قاعدة ثابتة عندنا: مفيش صيغة ومفيش رقم من غير مصدر، ومفيش رقم حديث.
 *  - countNote: 'sunnah' يعني العدد نفسه في الحديث (مية مرة، ٣٣ و٣٣ و٣٤).
 *  - countNote: 'target' يعني الصيغة ثابتة في الحديث، والعدد هدف يومي احنا اللي حاطينه،
 *    وده مكتوب على الكارت نفسه عشان ما يبقاش عدّاد منسوب للسنة وهو مش منها.
 *
 *  الورد بقى أجزاء متتابعة، كل جزء بنصه وعدده، عشان المستخدم يقرا ويعدّ من الكارت نفسه.
 */
import adhkarRaw from './adhkar.json';

export type WirdPart = { text: string; count: number };

export type Wird = {
    id: string;
    title: string;
    parts: WirdPart[];
    unit: string;
    source: string;
    countNote: 'sunnah' | 'target';
    note?: string;
};

type DhikrRow = { text: string; repeat: number };

/** أذكار الصباح والمساء: النصوص والأعداد زي ما هي في حصن المسلم، من غير أي تغيير */
const ADHKAR_PARTS: WirdPart[] = [
    ...((adhkarRaw as { morning: DhikrRow[] }).morning ?? []).map((row) => ({ text: row.text, count: row.repeat || 1 })),
    ...((adhkarRaw as { evening: DhikrRow[] }).evening ?? []).map((row) => ({ text: row.text, count: row.repeat || 1 })),
];

export const WIRDS: Wird[] = [
    {
        id: 'istighfar',
        title: 'استغفار',
        parts: [{ text: 'أستغفر الله', count: 5000 }],
        unit: 'مرة',
        source: 'صحيح مسلم: «يا أيها الناس توبوا إلى الله، فإني أستغفر الله في اليوم مئة مرة»',
        countNote: 'target',
        note: 'الـ٥٠٠٠ هدف يومي احنا حاطينه، والحديث بيقول مئة مرة في اليوم.',
    },
    {
        id: 'tasbih',
        title: 'سبحان الله وبحمده',
        parts: [{ text: 'سبحان الله وبحمده', count: 5000 }],
        unit: 'مرة',
        source: 'صحيح مسلم: «من قال سبحان الله وبحمده في يوم مئة مرة حُطّت خطاياه وإن كانت مثل زبد البحر»',
        countNote: 'target',
        note: 'الـ٥٠٠٠ هدف يومي احنا حاطينه، والحديث بيقول مئة مرة في اليوم.',
    },
    {
        id: 'tahlil',
        title: 'التهليل',
        parts: [{ text: 'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد، وهو على كل شيء قدير', count: 1000 }],
        unit: 'مرة',
        source: 'صحيح البخاري وصحيح مسلم: «مئة مرة، كانت له عدل عشر رقاب»',
        countNote: 'target',
        note: 'الـ١٠٠٠ هدف يومي احنا حاطينه، والحديث بيقول مئة مرة في اليوم.',
    },
    {
        id: 'salah-nabi',
        title: 'الصلاة على النبي ﷺ',
        parts: [{ text: 'اللهم صلِّ على محمد وعلى آل محمد، كما صليت على إبراهيم وعلى آل إبراهيم، إنك حميد مجيد', count: 1000 }],
        unit: 'مرة',
        source: 'صحيح البخاري: «قولوا: اللهم صل على محمد وعلى آل محمد…»، وصحيح مسلم: «من صلى عليّ صلاة صلى الله عليه بها عشرًا»',
        countNote: 'target',
        note: 'الـ١٠٠٠ هدف يومي احنا حاطينه، والحديث مذكرش عددًا.',
    },
    {
        id: 'tasbih-after',
        title: 'تسبيح بعد الصلاة',
        parts: [{ text: 'سبحان الله، والحمد لله، والله أكبر', count: 5000 }],
        unit: 'تسبيحة',
        source: 'صحيح مسلم: «ثلاثًا وثلاثين تسبيحة، وثلاثًا وثلاثين تحميدة، وأربعًا وثلاثين تكبيرة»',
        countNote: 'target',
        note: 'الـ٥٠٠٠ هدف يومي احنا حاطينه، والحديث بيقول ٣٣ و٣٣ و٣٤ بعد كل صلاة.',
    },
    {
        id: 'quran-page',
        title: 'قراءة صفحتين من المصحف',
        parts: [{ text: 'اقرأ صفحتين من المصحف', count: 2 }],
        unit: 'صفحة',
        source: 'صحيح مسلم: «اقرأوا القرآن فإنه يأتي يوم القيامة شفيعًا لأصحابه»',
        countNote: 'target',
        note: 'عدد الصفحات هدف يومي، والفضل ثابت في الحديث.',
    },
    {
        id: 'baqarah',
        title: 'سورة البقرة',
        parts: [{ text: 'اقرأ سورة البقرة', count: 1 }],
        unit: 'سورة',
        source: 'صحيح مسلم: «لا تجعلوا بيوتكم مقابر، إن الشيطان ينفر من البيت الذي تُقرأ فيه سورة البقرة»',
        countNote: 'target',
        note: 'الهدف سورة واحدة في اليوم، والفضل ثابت في الحديث.',
    },
    {
        id: 'adhkar',
        title: 'أذكار الصباح والمساء',
        parts: ADHKAR_PARTS,
        unit: 'مرة',
        source: 'حصن المسلم — باب أذكار الصباح والمساء',
        countNote: 'sunnah',
        note: 'النصوص والأعداد من حصن المسلم نفسه، وجمع الصباح والمساء في ورد واحد اختيارنا.',
    },
];

/** مجموع الورد كله */
export function wirdTarget(wird: Wird) {
    return wird.parts.reduce((sum, part) => sum + part.count, 0);
}

/* ورد اليوم: بيتغيّر كل يوم بالتاريخ، وكل الناس عليهم نفس الورد في نفس اليوم.
   الترتيب يوم بيوم على قائمة الأوراد، مش عشوائي، عشان يتنوّع بانتظام. */
export function wirdFor(dayKey: string): Wird {
    const [year, month, day] = dayKey.split('-').map(Number);
    const epoch = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
    return WIRDS[((epoch % WIRDS.length) + WIRDS.length) % WIRDS.length];
}

/** سطر تحفيزي بيتغيّر كل يوم تحت كارت الورد، وكل سطر بنصه ومصدره.
 *  النصوص دي كلها موجودة عندنا في التطبيق ومصادرها معروفة، ومفيش نص من غير مصدر. */
export const WIRD_LINES: { text: string; source: string }[] = [
    { text: '«اقرأوا القرآن فإنه يأتي يوم القيامة شفيعًا لأصحابه»', source: 'صحيح مسلم' },
    {
        text: '«كلمتان خفيفتان على اللسان، ثقيلتان في الميزان، حبيبتان إلى الرحمن: سبحان الله وبحمده، سبحان الله العظيم»',
        source: 'صحيح البخاري وصحيح مسلم',
    },
    { text: '«من قال سبحان الله وبحمده في يوم مئة مرة حُطّت خطاياه وإن كانت مثل زبد البحر»', source: 'صحيح مسلم' },
    { text: '﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾', source: 'القرآن — سورة الرعد، الآية ٢٨' },
];

/** سطر اليوم: بيتغيّر مع اليوم، ومش عشوائي عشان يفضل ثابت طول اليوم */
export function wirdLineFor(dayKey: string) {
    const [year, month, day] = dayKey.split('-').map(Number);
    const epoch = Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
    return WIRD_LINES[((epoch % WIRD_LINES.length) + WIRD_LINES.length) % WIRD_LINES.length];
}

/* أوراد الأيام الخاصة: الجمعة ليها وردها فوق ورد اليوم العادي.
   كل واحد بمصدره من غير رقم حديث، وزي ما اتفقنا: مفيش يوم بنضيفه من غير حديث ثابت. */
export const FRIDAY_WIRDS: Wird[] = [
    {
        id: 'kahf',
        title: 'سورة الكهف',
        parts: [{ text: 'اقرأ سورة الكهف', count: 1 }],
        unit: 'سورة',
        source: 'رواه الحاكم والبيهقي، وحسّنه الألباني: «من قرأ سورة الكهف يوم الجمعة أضاء له من النور ما بين الجمعتين»',
        countNote: 'target',
        note: 'سورة واحدة في يومها، والفضل ثابت في الحديث.',
    },
    {
        id: 'salah-nabi-friday',
        title: 'الصلاة على النبي ﷺ — الجمعة',
        parts: [{ text: 'اللهم صلِّ على محمد وعلى آل محمد، كما صليت على إبراهيم وعلى آل إبراهيم، إنك حميد مجيد', count: 1000 }],
        unit: 'مرة',
        source: 'رواه أبو داود، وصححه الألباني: «إن من أفضل أيامكم يوم الجمعة، فأكثروا عليّ من الصلاة فيه»',
        countNote: 'target',
        note: 'الـ١٠٠٠ هدف يومي احنا حاطينه، والحديث بيقول أكثروا من الصلاة فيه.',
    },
];

/** أوراد اليوم: ورد اليوم الأساسي + أوراد اليوم الخاص (الجمعة مثلًا) */
export function wirdsFor(dayKey: string): Wird[] {
    const [year, month, day] = dayKey.split('-').map(Number);
    const weekday = new Date(year, month - 1, day).getDay();
    const base = [wirdFor(dayKey)];
    return weekday === 5 ? [...base, ...FRIDAY_WIRDS] : base;
}
