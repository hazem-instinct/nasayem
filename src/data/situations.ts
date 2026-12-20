// أذكار المواقف: كل موقف من مواقف اليوم مربوط بأبواب حصن المسلم اللي بتخصه.
//
// الأبواب بأرقامها في الكتاب زي ما هي في duas.json، وما فيش باب بيتكرر في أكتر من
// موقف إلا لو الموقفين فعلًا نفس اللحظة (الاستيقاظ، والنوم، والليل).

export type Situation = {
    id: string;
    title: string;
    hint: string;
    keywords: string;
    chapters: number[];
};

export const SITUATIONS: Situation[] = [
    {
        id: 'wake',
        title: 'لما أصحى',
        hint: 'أول ما تفتح عينك',
        keywords: 'الصحيان الاستيقاظ النوم الفجر قايم',
        chapters: [1],
    },
    {
        id: 'sleep',
        title: 'قبل ما أنام',
        hint: 'وعلى السرير ولو تقلبت بالليل',
        keywords: 'النوم السرير الرؤيا الحلم الفزع الليل',
        chapters: [28, 29, 30, 31],
    },
    {
        id: 'clothes',
        title: 'وأنا بلبس',
        hint: 'ثوب جديد أو عادي، ووضع الثوب',
        keywords: 'اللبس الثوب الهدوم الجديد',
        chapters: [2, 3, 4, 5],
    },
    {
        id: 'toilet',
        title: 'داخل الحمام',
        hint: 'دخول وخروج',
        keywords: 'الخلاء الحمام التواليت',
        chapters: [6, 7],
    },
    {
        id: 'wudu',
        title: 'عند الوضوء',
        hint: 'قبل ما تبدأ وبعد ما تخلص',
        keywords: 'الوضوء الطهارة',
        chapters: [8, 9],
    },
    {
        id: 'door',
        title: 'خارج البيت وداخله',
        hint: 'وقت الخروج والرجوع',
        keywords: 'البيت المنزل الخروج الدخول',
        chapters: [10, 11],
    },
    {
        id: 'mosque',
        title: 'رايح المسجد',
        hint: 'في الطريق وعند الدخول والخروج',
        keywords: 'المسجد الجامع الطريق',
        chapters: [12, 13, 14],
    },
    {
        id: 'adhan',
        title: 'وقت الأذان',
        hint: 'اللي تقوله مع المؤذن وبعده',
        keywords: 'الأذان الإقامة المؤذن',
        chapters: [15],
    },
    {
        id: 'salah',
        title: 'جوه الصلاة',
        hint: 'من التكبير للسلام',
        keywords: 'الصلاة الركوع السجود التشهد القنوت الوتر الاستخارة',
        chapters: [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 32, 33],
    },
    {
        id: 'morning-evening',
        title: 'الصباح والمساء',
        hint: 'أذكار اليوم كله',
        keywords: 'الصباح المساء الأذكار',
        chapters: [27],
    },
    {
        id: 'sad',
        title: 'لما أبقى زعلان أو خايف',
        hint: 'الهم والحزن والكرب والخوف',
        keywords: 'الهم الحزن الكرب الضيق الخوف العدو الظلم الوسوسة الذنب العين الفزع الشيطان',
        chapters: [34, 35, 36, 37, 38, 39, 40, 42, 43, 44, 45, 46, 125, 126, 128],
    },
    {
        id: 'debt',
        title: 'الدين والفلوس',
        hint: 'قضاء الدين والقرض',
        keywords: 'الدين القرض الفلوس',
        chapters: [41, 91],
    },
    {
        id: 'newborn',
        title: 'مولود جديد',
        hint: 'التهنئة والتعويذ',
        keywords: 'المولود الطفل الوليد العقيقة',
        chapters: [47, 48],
    },
    {
        id: 'sick',
        title: 'مريض أو بزور مريض',
        hint: 'عيادة ووجع في الجسم',
        keywords: 'المرض المريض العيادة الوجع الشفاء',
        chapters: [49, 50, 51, 124],
    },
    {
        id: 'death',
        title: 'ميت أو عزاء',
        hint: 'من الاحتضار للدفن والتعزية',
        keywords: 'الميت الجنازة العزاء القبر المقابر المصيبة',
        chapters: [52, 53, 54, 55, 56, 57, 58, 59, 60],
    },
    {
        id: 'weather',
        title: 'مطر وريح ورعد',
        hint: 'والهلال والاستسقاء',
        keywords: 'المطر الريح الرعد البرق الهلال الاستسقاء',
        chapters: [61, 62, 63, 64, 65, 66, 67],
    },
    {
        id: 'food',
        title: 'وقت الأكل',
        hint: 'قبل الطعام وبعده والصيام',
        keywords: 'الأكل الطعام الإفطار السحور الصيام الضيف الذبح النحر الأضحية',
        chapters: [68, 69, 70, 71, 72, 73, 74, 75, 76, 127],
    },
    {
        id: 'sneeze',
        title: 'لما أعطس',
        hint: 'واللي يرد عليك',
        keywords: 'العطاس العطسة',
        chapters: [77, 78],
    },
    {
        id: 'marriage',
        title: 'جواز وحياة زوجية',
        hint: 'التهنئة وأول ليلة',
        keywords: 'الجواز الزواج العرس الزوجة',
        chapters: [79, 80, 81],
    },
    {
        id: 'anger',
        title: 'لما أتضايق من حد',
        hint: 'الغضب واللي يمدحك أو يزعلك',
        keywords: 'الغضب الزعل المدح التزكية السب',
        chapters: [82, 83, 112, 113, 114],
    },
    {
        id: 'gathering',
        title: 'في أي مجلس',
        hint: 'وأنا قاعد مع الناس',
        keywords: 'المجلس القعدة الناس الصحاب قاعد',
        chapters: [84, 85, 86, 87, 88, 89, 90, 92, 93, 94],
    },
    {
        id: 'travel',
        title: 'مسافر',
        hint: 'من الركوب للسفر والرجوع',
        keywords: 'السفر الركوب العربية الطيارة البلدة السوق المسافر',
        chapters: [95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105],
    },
    {
        id: 'joy',
        title: 'لما يفرحني حاجة',
        hint: 'والحاجة اللي تكرهها',
        keywords: 'الفرح السرور الخبر',
        chapters: [106, 122, 123],
    },
    {
        id: 'salawat',
        title: 'الصلاة على النبي',
        hint: 'فضلها والذكر بعدها',
        keywords: 'الصلاة على النبي محمد',
        chapters: [107],
    },
    {
        id: 'salam',
        title: 'السلام',
        hint: 'إفشاؤه والرد',
        keywords: 'السلام التحية',
        chapters: [108, 109],
    },
    {
        id: 'night-sounds',
        title: 'أصوات بالليل',
        hint: 'الديك والكلاب',
        keywords: 'الديك الكلاب الليل',
        chapters: [110, 111],
    },
    {
        id: 'hajj',
        title: 'حج وعمرة',
        hint: 'من الإحرام لرمي الجمار',
        keywords: 'الحج العمرة الإحرام الصفا المروة عرفة الجمار',
        chapters: [115, 116, 117, 118, 119, 120, 121],
    },
    {
        id: 'istighfar',
        title: 'استغفار وتوبة',
        hint: 'والذكر والتسبيح',
        keywords: 'الاستغفار التوبة التسبيح التحميد التهليل التكبير',
        chapters: [129, 130, 131, 132],
    },
];

const BY_ID = new Map(SITUATIONS.map((situation) => [situation.id, situation]));

export function situationById(id: string) {
    return BY_ID.get(id) ?? null;
}

/* كل باب لازم يكون مربوط بموقف واحد على الأقل، وإلا يبقى المحتوى موجود ومش موصول.
   الفحص ده بيتنادى من شاشة المواقف نفسها عشان ما يعديش باب سايبه. */
export function uncoveredChapters(chapterIds: number[]) {
    const covered = new Set<number>();
    SITUATIONS.forEach((situation) => situation.chapters.forEach((id) => covered.add(id)));
    return chapterIds.filter((id) => !covered.has(id));
}
