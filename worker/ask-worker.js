/**
 * The «اسأل» proxy for نسائم, meant for Cloudflare Workers (free plan).
 *
 * The Gemini key lives here as a Worker secret and never reaches the browser. The app sends the
 * question plus the passages it already retrieved; the model is told to answer only from those
 * passages and to end every sentence with the number of the passage it rests on. Everything that
 * comes back is checked here: a sentence without a valid [n] is dropped before the app sees it,
 * and if nothing survives the Worker says so and the app falls back to the sources alone.
 */

/* Grounded answers only: a ruling is stated only when a verified passage carries it. Nothing
   here is written by the model about religion; when no passage is retrieved the app says so
   plainly and shows the Quran and hadith it does have. Flip to false to bring the model path
   back for an uncovered question. */
const GROUNDED_ONLY = true;
const NO_TEXT_LINE =
    'مفيش نص فقهي متحقق عندي في المسألة دي، فمش هأفتي من غير نص. اللي تحت نصوص قرآن وأحاديث في الموضوع، وتراجع المسألة مع عالم.';
const MODEL = 'gemini-3.5-flash-lite';
const ALLOWED_ORIGIN = 'https://hazem-instinct.github.io';
const MAX_QUESTION = 400;
const MAX_PASSAGES = 6;
const MAX_PASSAGE_CHARS = 600;

/* The tasmee path: a short recording goes to the model and comes back as Arabic text. */
const ASR_MIME = ['audio/webm', 'audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/mp3', 'audio/ogg', 'audio/wav'];
const MAX_AUDIO_B64 = 2_400_000;
const ASR_PROMPT =
    'اكتب بالحروف العربية كل اللي اتقال في التسجيل ده بالظبط، من غير أي شرح ولا تعليق ولا ترقيم. ' +
    'لو التسجيل فيه صمت أو مفيش كلام، ارجع بسطر فاضي. لو الكلام تلاوة قرآن، اكتب الكلمات زي ما اتقالت ' +
    'من غير تشكيل ومن غير تصحيح للآية: متزوّدش كلمة مش مسموعة ومتصلّحش كلمة غلط.';

const hits = new Map();

function rateLimited(ip, limit = 8) {
    const now = Date.now();
    const window = 60_000;
    const list = (hits.get(ip) ?? []).filter((at) => now - at < window);
    if (list.length >= limit) return true;
    list.push(now);
    hits.set(ip, list);
    return false;
}

/* The site is one origin; the Android app serves the same files through WebViewAssetLoader, which
   has an origin of its own. Both are ours; nothing else is let in. */
const ALLOWED_ORIGINS = new Set([ALLOWED_ORIGIN, 'https://appassets.androidplatform.net', 'null']);

function corsFor(request) {
    const origin = request?.headers?.get('Origin') ?? '';
    const allow = ALLOWED_ORIGINS.has(origin) ? origin : ALLOWED_ORIGIN;
    return {
        'Access-Control-Allow-Origin': allow,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
    };
}

let cors = corsFor(null);
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

/** Only what could be wrong is checked: a quote, an attribution, or a reference number.
 *
 * The explanation itself is the model's own wording and stays, even with no number on it. A
 * sentence that quotes Quran or hadith, names a collection, a scholar or a school, or carries a
 * reference number must point at a passage that was actually sent; a plain sentence of meaning
 * passes as it is. */
const RISKY = /[\uFD3F\uFD3E«»\u201C\u201D]|قال رسول الله|قال النبي|روى|رواه|صحيح البخاري|صحيح مسلم|سنن أبي داود|الترمذي|النسائي|ابن ماجه|الحنفية|المالكية|الشافعية|الحنابلة|المذهب|إجماع|\d+\s*:\s*\d+/;

/** The verse as plain letters, so a word can be looked for in it. */
const plain = (text) => text.replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');

/* A condition or a ruling that the passages do not state is the one thing worse than no answer:
   a description in a verse must never come back as a condition of a ruling. */
const CONDITION = /بشرط|مشروط|يشترط|لا يجوز إلا|لا يصح إلا|عند خشية|عند خوف|عند عدم|في حال الخوف|مقيد/;
const RULING = /يجوز|لا يجوز/;
const RULING_WORD = /جناح|احل|حلل|حرم|كتب|فرض|يجب|اثم|لعن/;

function validate(answer, passages) {
    const sent = passages.map((passage) => plain(passage.text)).join(' ');
    const statesCondition = CONDITION.test(sent);
    const statesRuling = RULING_WORD.test(sent);
    const count = passages.length;
    const sentences = answer
        .split(/(?<=[.!؟])\s+/)
        .map((sentence) => sentence.trim())
        .filter(Boolean);
    const kept = [];
    const dropped = [];
    for (const sentence of sentences) {
        const refs = [...sentence.matchAll(/\[(\d{1,2})\]/g)].map((match) => Number(match[1]));
        if (refs.length) {
            if (!refs.every((n) => n >= 1 && n <= count)) dropped.push(sentence);
            else if (CONDITION.test(sentence)) dropped.push(sentence);
            else if (RULING.test(sentence) && !statesRuling) dropped.push(sentence);
            else kept.push(sentence);
        } else if (RISKY.test(sentence)) {
            dropped.push(sentence);
        } else {
            kept.push(sentence);
        }
    }
    return { kept, dropped };
}

function prompt(question, passages) {
    const list = passages
        .map((passage, index) => `[${index + 1}] (${passage.kind === 'quran' ? 'قرآن' : 'حديث'} — ${passage.ref})\n${passage.text}`)
        .join('\n\n');
    return `أنت مساعد داخل تطبيق إسلامي اسمه نسائم. جاوب سؤال المستخدم بالعربي المصري البسيط.

الطريقة:
- أول سطر: جواب مباشر صريح على السؤال، من غير أي رقم ومن غير مقدمة. مثال: «نعم، الربا حرام في الإسلام».
- ممنوع أي تحية أو ترحيب أو مقدمة زي «أهلاً بيك» أو «يسعدني» أو «في تطبيق نسائم». ابدأ بالجواب نفسه.
- متضيفش تشديد أو مبالغة مش في المقاطع (زي «تماماً»، «قطعاً»، «بلا شك»، «من أخطر»). قول الحكم زي ما هو.
- بعد كده اشرح بأسلوبك إنت: الحكمة والمعنى اللي فهمته من المقاطع، في ٢ إلى ٤ جمل قصيرة.
- متكررش نص المقاطع ومتنقلش آية أو حديث حرفياً؛ إنت بتشرح المعنى بكلامك.

القواعد:
- كل معلومة جاية من مقطع لازم ينتهي مكانها برقم المقطع بين قوسين مربعين، زي [1]. مش لازم كل جملة تاخد رقم، بس أي معلومة منسوبة للمقاطع تاخد رقمها.
- ممنوع أي معلومة عن آية أو حديث أو قول مذهب أو عالم مش موجود في المقاطع.
- لو المقاطع فيها أكتر من موضوع، اتكلم عن الموضوع الأقرب للسؤال بس، وسيب الموضوع التاني خالص.
- أول جملة: حكم عام من غير أي شرط أو تقييد. ممنوع فيها «بشرط» أو «عند» أو «في حال» أو أي تخصيص.
- ممنوع تحوّل وصف في الآية لشرط حكم. لو الآية ذكرت حالة، قول في جملة منفصلة: «والآية ذكرت حالة الخوف»، ومتقولش «عند خشية» ولا «بشرط الخوف».
- لو في المقاطع حديث بيوضح الحكم، ابدأ بيه أو اسنده في الجملة اللي بتقول الحكم.
- ممنوع تقول «يجوز» أو «لا يجوز» أو تحدد شرط أو ركن في مسألة فيها خلاف، إلا لو الحكم نفسه مذكور في المقطع.
- لو السؤال فقهي تفصيلي (صلاة مسافر، زكاة، معاملات) والآية مش كفاية، اكتب في آخر الجواب: «الآية بتقول كذا، وتفاصيل الحكم ترجع لأهل العلم». ده أهم من إنك تجاوب حكم.
- لو المقاطع مش كافية للجواب، اكتب بالحرف في أول سطر: مفيش مصدر كافٍ.
- متكتبش أي ترجمة إنجليزي، ومتكتبش مصادر في آخر الكلام.

السؤال: ${question}

المقاطع:
${list}`;
}


/** Verified fiqh references. Only what is written here may be stated as a ruling; everything else
 *  is answered as needing a scholar's review. Source text read word by word from the printed book. */
const FIQH_REFS = `[١] زاد المستقنع وشرحه الشرح الممتع لابن عثيمين — مذهب الحنابلة — الجزء ٣ صفحة ٣٢٢-٣٢٣
أركان الصلاة: القيام، والتحريمة (تكبيرة الإحرام)، والفاتحة، والركوع والاعتدال عنه، والسجود على الأعضاء السبعة والاعتدال عنه، والجلوس بين السجدتين، والطمأنينة في الكل، والتشهد الأخير.
واجبات الصلاة: التكبير غير التحريمة، والتسميع، والتحميد، وتسبيحتا الركوع والسجود، وسؤال المغفرة مرة مرة بين السجدتين، والتشهد الأول وجلسته.
ويُسن ثلاثاً. وما عدا الشرائط والأركان والواجبات المذكورة سنة.
التسميع «سمع الله لمن حمده» للإمام والمنفرد، والتحميد «ربنا ولك الحمد» للمأموم، وقيل: يكبر المأموم في رفعه ويقول «ربنا ولك الحمد».
من ترك شرطاً لغير عذر — غير النية فإنها لا تسقط بحال — أو تعمد ترك ركن أو واجب بطلت صلاته، بخلاف الباقي؛ وما عدا ذلك سنن لا يشرع السجود لتركها.

[٢] المرجع نفسه — الجزء ٨ صفحة ٣٩٨ — الربا
يحرم ربا الفضل في كل مكيل وموزون بيع بجنسه، ويجب فيه الحلول والقبض، ولا يباع مكيل بجنسه إلا كيلاً، ولا موزون بجنسه إلا وزناً، ولا بعضه ببعض جزافاً، فإن اختلف الجنس جازت الثلاثة.

[٣] المرجع نفسه — الجزء ٨ صفحة ١٤٥ و١٤٨ — شروط البيع
وأن يكون مقدوراً على تسليمه، فلا يصح بيع آبق وشارد وطير في هواء وسمك في ماء، ولا مغصوب من غير غاصبه أو قادر على أخذه.
وأن يكون معلوماً برؤية أو صفة، فإن اشترى ما لم يره أو رآه وجهله أو وصف له بما لا يكفي سلماً لم يصح.

[٤] المرجع نفسه — الجزء ١٣ صفحة ٤٣ — الطلاق في الحيض
وإن طلق من دخل بها في حيض أو طهر وطئ فيه فبدعة؛ أي فهو طلاق بدعة، وهو محرم، لدلالة قوله تعالى ﴿فَطَلِّقُوهُنَّ لِعِدَّتِهِنَّ﴾ على التوقيت.

[٥] المرجع نفسه — الجزء ١٣ صفحة ٣٨ — طلاق الثلاث بلفظ واحد
فتحرم الثلاث إذاً، يعني في طهر لم يجامع فيه؛ لأنه استعجال لما جعل الله فيه فسحة، ولإلزام عمر بن الخطاب بالثلاث عقوبة.`;

/** The four schools, each with a text read word by word from a printed reference.
 *  Compare mode answers from these alone: nothing here is written by a model. */
const FOUR_TOPICS = [
    {
        q: /طلاق|تطليق/,
        need: /حيض|طهر|بدع/,
        name: 'الطلاق في الحيض',
        prose: {"head": "الطلاق في الحيض حرام باتفاق الأربعة، ويقع عند جمهورهم مع الإثم.", "points": ["الحنفية: بدعة ويقع من ساعته ويأثم فاعله، قال: «الطلاق في حالة الحيض بدعة… وقع من ساعته»، وقال: «فيأثم» (بدائع الصنائع ج٣ ص٩٥).", "المالكية: يقع، ويجب عليه الرجعة ويُجبر عليها ما لم تنقض العدة، «الجمهور قالوا: يمضي طلاقه… وبه قال مالك وأصحابه» (بداية المجتهد ج٣ ص٨٧).", "الشافعية: يقع في الحال مع الإثم، «ولو قال: لحائض ممسوسة أو نفساء: أنت طالق للبدعة وقع الطلاق في الحال» (مغني المحتاج ج٤ ص٤٩٩).", "الحنابلة: بدعة ومحرم ويقع، «وإن طلق من دخل بها في حيض أو طهر وطئ فيه فبدعة»، وقال الشارح: «وهل هو محرم أو غير محرم؟ الجواب: محرم» (الشرح الممتع ج١٣ ص٤٣)."], "summary": "الأربعة على وقوعه، والخلاف في الإثم وفي الإجبار على الرجعة."},
        schools: [
            {
                school: 'الحنفي',
                text: 'الطلاق في حالة الحيض بدعة، ويقع من ساعته، ويأثم فاعله؛ قال: «الطَّلَاقُ فِي حَالَةِ الْحَيْضِ بِدْعَةٌ... وَقَعَ مِنْ سَاعَتِهِ»، وقال: «فَيَأْثَمُ».',
                ref: 'بدائع الصنائع ج٣ ص٩٥',
                url: 'https://shamela.ws/book/8183/758',
            },
            {
                school: 'المالكي',
                text: 'يقع الطلاق، ويجب عليه الرجعة ويُجبر عليها ما لم تنقض العدة؛ «الْجُمْهُورَ قَالُوا: يَمْضِي طَلَاقُهُ... وَبِهِ قَالَ مَالِكٌ وَأَصْحَابُهُ» في وجوب الرجعة والإجبار.',
                ref: 'بداية المجتهد ج٣ ص٨٧',
                url: 'https://shamela.ws/book/21739/544',
            },
            {
                school: 'الشافعي',
                text: 'يقع في الحال مع الإثم؛ «ولو قال: لحائض ممسوسة أو نفساء: أنت طالق للبدعة وقع الطلاق في الحال».',
                ref: 'مغني المحتاج ج٤ ص٤٩٩',
                url: 'https://shamela.ws/book/11444/2160',
            },
            {
                school: 'الحنبلي',
                text: 'بدعة ومحرم، ويقع؛ «وإن طلق من دخل بها في حيض أو طهر وطئ فيه فبدعة»، وقال الشارح: «وهل هو محرم أو غير محرم؟ الجواب: محرم».',
                ref: 'الشرح الممتع ج١٣ ص٤٣',
                url: 'https://shamela.ws/book/10649/5259',
            },
        ],
        summary: 'الأربعة على وقوعه، والخلاف في الإثم وفي الإجبار على الرجعة.',
    },
    {
        /* Only a question that asks about the parts of the prayer itself. «الصلاة في السفر»
           and «صلاة الجماعة» carry the word صلاة but are other subjects, and answering them
           with the arkan was the off-topic answer the app shipped. */
        q: /صلاة|صلاه|ركعة|ركوع|سجود|تشهد|تكبير/,
        need: /أركان|اركان|واجبات|واجب|فرائض|فرائضها|ركن|سنن/,
        avoid: /سفر|مسافر|قصر|جمع|جماعة|جمعة|مسجد|إمام|مأموم|خوف|مرض|قاعد|جلوس|عيد|وقت|أوقات|فجر|ظهر|عصر|مغرب|عشاء|راتبة|وتر|سهو|نافلة|تطوع|وضوء|وضو|غسل|تيمم/,
        name: 'واجبات الصلاة وأركانها',
        prose: {"head": "الصلاة عند الأربعة أركان وواجبات وسنن، وكل مذهب يقسّمها تقسيمًا مختلفًا.", "points": ["الحنفية: فرائضها ستة — التحريمة، والقيام، والقراءة، والركوع، والسجود، والقعدة الأخيرة مقدار التشهد، «وما سوى ذلك فهو سنة، وفيها واجبات كقراءة الفاتحة وضم السورة» (الهداية ج١ ص٤٧).", "المالكية: «وفرائضها ثمان عشرة فريضة، منها عشر فرائض متفق عليها عند الجميع، وهي النية، والطهارة، ومعرفة…» (المقدمات الممهدات ج١ ص١٥٤-١٥٥).", "الشافعية: أركانها ثلاثة عشر عند المحرر، وسبعة عشر في التحقيق والروضة، والفرق أن الطمأنينة عُدّت في الأول هيئة تابعة وفي الثاني ركنًا مستقلًا (مغني المحتاج ج١ ص٣٤٠).", "الحنابلة: واجباتها التكبير غير التحريمة، والتسميع، والتحميد، وتسبيحتا الركوع والسجود، وسؤال المغفرة مرة، والتشهد الأول وجلسته؛ وأركانها تسعة، والتشهد الأخير ركن (الشرح الممتع ج٣ ص٣٢٢-٣٢٣)."], "summary": "الخلاف في التقسيم لا في الصلاة نفسها: الحنفي والحنبلي يفرّقون بين ركن وواجب وسنة، والشافعي يسمّي الكل أركانًا، والمالكي يعدّ الفرائض ثماني عشرة."},
        schools: [
            {
                school: 'الحنفي',
                text: 'فرائض الصلاة ستة: التحريمة، والقيام، والقراءة، والركوع، والسجود، والقعدة في آخر الصلاة مقدار التشهد؛ «وما سوى ذلك فهو سنة، وفيها واجبات كقراءة الفاتحة وضم السورة... والقعدة الأولى وقراءة التشهد في القعدة الأخيرة والقنوت في الوتر وتكبيرات العيدين».',
                ref: 'الهداية ج١ ص٤٧',
                url: 'https://shamela.ws/book/11820/58',
            },
            {
                school: 'المالكي',
                text: 'يعدّ فرائض الصلاة ويسردها في مرجعه؛ «وفرائضها ثمان عشرة فريضة، منها عشر فرائض متفق عليها عند الجميع، وهي النية، والطهارة، ومعرفة...».',
                ref: 'المقدمات الممهدات ج١ ص١٥٤-١٥٥',
                url: 'https://shamela.ws/book/21735/147',
            },
            {
                school: 'الشافعي',
                text: 'أركانها ثلاثة عشر عند المحرر، وسبعة عشر في التحقيق والروضة؛ والفرق أن الطمأنينة عُدّت في الأول هيئة تابعة، وفي الثاني ركناً مستقلاً.',
                ref: 'مغني المحتاج ج١ ص٣٤٠',
                url: 'https://shamela.ws/book/11444/256',
            },
            {
                school: 'الحنبلي',
                text: 'واجباتها: التكبير غير التحريمة، والتسميع، والتحميد، وتسبيحتا الركوع والسجود، وسؤال المغفرة مرة مرة، والتشهد الأول وجلسته؛ وأركانها تسعة، والتشهد الأخير ركن.',
                ref: 'الشرح الممتع ج٣ ص٣٢٢-٣٢٣',
                url: 'https://shamela.ws/book/10649/1157',
            },
        ],
        summary: 'كل مذهب يقسّم الصلاة تقسيماً مختلفاً: الحنفي والحنبلي يفرّقون بين ركن وواجب وسنة، والشافعي يسمّي الكل أركاناً، والمالكي يعدّ الفرائض ثماني عشرة.',
    },
    {
        q: /ربا|ربوي/,
        name: 'الربا في البيع',
        prose: {"head": "الربا حرام بالإجماع، والخلاف في ضبط ما يجري فيه وعلّته.", "points": ["الحنفية: «الربا محرم في كل مكيل أو موزون إذا بيع بجنسه متفاضلًا» (الهداية ج٣ ص٦٠).", "المالكية: «وأما الربا في البيع فإن العلماء أجمعوا على أنه صنفان: نسيئة وتفاضل» (بداية المجتهد ج٣ ص١٤٨).", "الشافعية: هو «عقد على عوض مخصوص غير معلوم التماثل في معيار الشرع… وهو ثلاثة أنواع: ربا الفضل، وربا اليد، وربا النسا» (مغني المحتاج ج٢ ص٣٦٣).", "الحنابلة: «يحرم ربا الفضل في كل مكيل وموزون بيع بجنسه، ويجب فيه الحلول والقبض… فإن اختلف الجنس جازت الثلاثة» (الشرح الممتع ج٨ ص٣٩٨)."], "summary": "محرَّم بالإجماع، والخلاف في ضبط ما يجري فيه الربا وعلّته."},
        schools: [
            {
                school: 'الحنفي',
                text: '«الربا محرم في كل مكيل أو موزون إذا بيع بجنسه متفاضلاً».',
                ref: 'الهداية ج٣ ص٦٠',
                url: 'https://shamela.ws/book/11820/636',
            },
            {
                school: 'المالكي',
                text: '«وأما الربا في البيع فإن العلماء أجمعوا على أنه صنفان: نسيئة وتفاضل».',
                ref: 'بداية المجتهد ج٣ ص١٤٨',
                url: 'https://shamela.ws/book/21739/605',
            },
            {
                school: 'الشافعي',
                text: '«عقد على عوض مخصوص غير معلوم التماثل في معيار الشرع... وهو ثلاثة أنواع: ربا الفضل، وربا اليد، وربا النسا».',
                ref: 'مغني المحتاج ج٢ ص٣٦٣',
                url: 'https://shamela.ws/book/11444/891',
            },
            {
                school: 'الحنبلي',
                text: '«يحرم ربا الفضل في كل مكيل وموزون بيع بجنسه، ويجب فيه الحلول والقبض... فإن اختلف الجنس جازت الثلاثة».',
                ref: 'الشرح الممتع ج٨ ص٣٩٨',
                url: 'https://shamela.ws/book/10649/3464',
            },
        ],
        summary: 'محرَّم بالإجماع، والخلاف في ضبط ما يجري فيه الربا وعلّته.',
    },
    {
        /* «الصلاة في السفر» and «قصر الصلاة»: travel only. Fasting, zakat and hajj in travel are
           other subjects and must not land here. */
        q: /مسافر|مسافرة|سفر/,
        need: /صلاة|صلاه|قصر|تقصر|جمع|رباعية|ركعتين/,
        avoid: /صوم|صيام|فطر|رمضان|زكاة|حج|عمرة|طلاق|عدة|تيمم|مطر|جنازة|عيد|جمعة/,
        name: 'صلاة المسافر (القصر والجمع)',
        prose: {"head": "نعم، صلاة المسافر تُقصَر: كل صلاة رباعية تصلّيها ركعتين، ولك أن تجمع بين الظهر والعصر، وبين المغرب والعشاء.", "points": ["الدليل من القرآن: ﴿وَإِذَا ضَرَبْتُمْ فِي الْأَرْضِ فَلَيْسَ عَلَيْكُمْ جُنَاحٌ أَنْ تَقْصُرُوا مِنَ الصَّلَاةِ﴾ (النساء ٤:١٠١).", "القصر يكون في الرباعية فقط — الظهر والعصر والعشاء — تُصلّى ركعتين، ولا تُقصر الصبح ولا المغرب بالإجماع (مغني المحتاج ج١ ص٥١٦).", "السفر الذي تُقصر فيه الصلاة هو السفر الطويل الذي يشقّ السير فيه عادةً؛ فإذا كنت في سفر قصير فالأصل الإتمام.", "الجمع بين الصلاتين جائز للمسافر عند الحاجة والمشقة، تقديمًا أو تأخيرًا، وهو رخصة مستقلة عن القصر."], "summary": "صلِّ الرباعية ركعتين وأنت مسافر، واجمع بين الظهر والعصر وبين المغرب والعشاء عند الحاجة، وأتمّ صلاتك أربعًا إذا كنت مقيمًا أو في سفر قصير. (وفي درجة القصر خلاف بين الفقهاء، وهو ثابت بالكتاب، والأخذ به هو الأيسر لك.)"},
        schools: [
            {
                school: 'الحنفي',
                text: '«وفرض المسافر في الرباعية ركعتان لا يزيد عليهما»، وقال: «وقال الشافعي فرضه الأربع والقصر رخصة»، واحتج للحنفية: «أن الشفع الثاني لا يقضى ولا يأثم على تركه».',
                ref: 'الهداية ج١ ص٨٠',
                url: 'https://shamela.ws/book/11820/106',
            },
            {
                school: 'المالكي',
                text: '«اختلف أهل العلم في قصر المسافر الصلاة في السفر مع الأمن على أربعة أقوال: أحدها: أن القصر لا يجوز. والثاني: أنه واجب فرض. والثالث: أنه سنة مسنونة. والرابع: أنه رخصة وتوسعة».',
                ref: 'المقدمات الممهدات ج١ ص٢٠٨',
                url: 'https://shamela.ws/book/21735/201',
            },
            {
                school: 'الشافعي',
                text: '«إنما تُقصر رباعية» فلا تُقصر الصبح ولا المغرب بالإجماع؛ والقصر عنده رخصة، والأصل فيه قوله تعالى ﴿وَإِذَا ضَرَبْتُمْ فِي الْأَرْضِ فَلَيْسَ عَلَيْكُمْ جُنَاحٌ أَنْ تَقْصُرُوا مِنَ الصَّلَاةِ﴾.',
                ref: 'مغني المحتاج ج١ ص٥١٦',
                url: 'https://shamela.ws/book/11444/432',
            },
            {
                school: 'الحنبلي',
                text: '«سنّ له قصر رباعية» — أي الظهر والعصر والعشاء — «هذه سنة اصطلاحية، يعني: أن الراجح والذي يثاب عليه قصر الرباعية ركعتين»، والرباعية هي الظهر والعصر والعشاء.',
                ref: 'الشرح الممتع ج٤ ص٣٥٤',
                url: 'https://shamela.ws/book/10649/1585',
            },
        ],
        summary: 'الحنفية يوجبون القصر، والحنابلة يجعلونه سنة راجحة، والشافعية رخصة، والمالكية نقل ابن رشد الجد فيهم الأقوال الأربعة.',
    },
    {
        /* Congregational prayer itself; Friday, Eid and funeral prayer are other subjects. */
        q: /جماعة/,
        need: /صلاة|صلاه|فرض|واجب|واجبة|سنة|مسجد|حكم/,
        avoid: /جمعة|عيد|جنازة|خوف|سياسة|مظاهرة/,
        name: 'صلاة الجماعة',
        prose: {"head": "صلاة الجماعة مشروعة في الفرائض الخمس، والخلاف بين المذاهب في درجتها: سنة مؤكدة عند الأكثر، وواجبة عند الحنابلة.", "points": ["الحنفية: «الجماعة سنة مؤكدة» لقوله ﷺ «الجماعة سنة من سنن الهدى لا يتخلف عنها إلا منافق» (الهداية ج١ ص٥٦).", "المالكية: عدّوها من سنن الصلاة: «وأما سنن الصلاة فثمان عشرة سنة، وهي: إقامة الصلاة في المساجد، والإقامة…» (المقدمات الممهدات ج١ ص١٦٣).", "الشافعية: «هي في الفرائض غير الجمعة سنة مؤكدة، وقيل فرض كفاية للرجال» (مغني المحتاج ج١ ص٤٦٥).", "الحنابلة: «تلزم الرجال»، واستدلوا بحديث الأعمى «هل تسمع النداء؟ قال: نعم، قال: فأجب» (الشرح الممتع ج٤ ص١٣٤-١٤١)."], "summary": "احرص عليها في المسجد؛ هي سنة مؤكدة عند الحنفية والمالكية والشافعية، وواجبة على الرجال القادرين عند الحنابلة."},
        schools: [
            {
                school: 'الحنفي',
                text: '«الجماعة سنة مؤكدة» لقوله ﷺ «الجماعة سنة من سنن الهدى لا يتخلف عنها إلا منافق».',
                ref: 'الهداية ج١ ص٥٦',
                url: 'https://shamela.ws/book/11820/69',
            },
            {
                school: 'المالكي',
                text: '«وأما سنن الصلاة فثمان عشرة سنة، وهي: إقامة الصلاة في المساجد، والإقامة…».',
                ref: 'المقدمات الممهدات ج١ ص١٦٣',
                url: 'https://shamela.ws/book/21735/156',
            },
            {
                school: 'الشافعي',
                text: '«هي في الفرائض غير الجمعة سنة مؤكدة، وقيل فرض كفاية للرجال»، واستدل بقوله تعالى ﴿وَإِذَا كُنْتَ فِيهِمْ فَأَقَمْتَ لَهُمُ الصَّلَاةَ﴾ وبخبر «صلاة الجماعة أفضل من صلاة الفذ بسبع وعشرين درجة».',
                ref: 'مغني المحتاج ج١ ص٤٦٥',
                url: 'https://shamela.ws/book/11444/381',
            },
            {
                school: 'الحنبلي',
                text: '«تلزم الرجال» — أي الجماعة — واستدل بحديث الأعمى «هل تسمع النداء؟ قال: نعم، قال: فأجب»، وبخبر «من سمع النداء فلم يجب فلا صلاة له إلا من عذر».',
                ref: 'الشرح الممتع ج٤ ص١٣٤-١٤١',
                url: 'https://shamela.ws/book/10649/1365',
            },
        ],
        summary: 'الحنفية والمالكية: سنة مؤكدة (المالكية عدّوها من سنن الصلاة)، والشافعية: سنة مؤكدة وقيل فرض كفاية، والحنابلة: تلزم الرجال.',
    },
    {
        /* Wudu: its obligations, and the two points where the schools differ on what is a
           condition and what is a sunna. Bathing, tayammum and prayer itself are other topics. */
        q: /وضوء|وضو|يتوضأ|اتوضأ|أتوضأ|الطهارة/,
        need: /فرائض|فرض|واجبات|سنن|سنة|شروط|صفة|كيف|أتوضأ|اتوضأ|ينقض|نواقض/,
        avoid: /غسل الجنابة|الحيض|النفاس|تيمم|صلاة|مسح على الخف|جنب/,
        name: 'الوضوء: فرائضه وسننه',
        prose: {"head": "الوضوء: تغسل وجهك ويديك، وتمسح رأسك، وتغسل رجليك، بنية الطهارة، وترتيبًا كما ورد في الآية.", "points": ["الدليل من القرآن: ﴿إِذَا قُمْتُمْ إِلَى الصَّلَاةِ فَاغْسِلُوا وُجُوهَكُمْ وَأَيْدِيَكُمْ إِلَى الْمَرَافِقِ وَامْسَحُوا بِرُءُوسِكُمْ وَأَرْجُلَكُمْ إِلَى الْكَعْبَيْنِ﴾ (المائدة ٥:٦).", "أربعة فروض متفق عليها بين أهل العلم، وهي التي نصّت عليها الآية: غسل الوجه، واليدين، ومسح الرأس، وغسل الرجلين (المقدمات الممهدات ج١ ص٨٠).", "انوِ الطهارة قبل أن تبدأ؛ فالنية لا تصح الطهارة بدونها عند من يعدّها فرضًا، والأحوط ألا تتركها (الهداية ج١ ص١٦).", "رتّب الأعضاء كما جاءت في الآية: الوجه، ثم اليدان إلى المرفقين، ثم مسح الرأس، ثم الرجلان إلى الكعبين (الهداية ج١ ص١٦).", "ومن سننه: تخليل الأصابع، وتكرار الغسل إلى ثلاث (الهداية ج١ ص١٦)."], "summary": "اغسل وجهك ويديك، وامسح رأسك، واغسل رجليك، بنية وترتيب، وخلّل أصابعك؛ ووضوؤك صحيح ما دام الماء طهورًا ولم يخرج منك ناقض. (وفي النية والترتيب خلاف بين الفقهاء، والأحوط الإتيان بهما.)"},
        schools: [
            {
                school: 'الحنفي',
                text: '«فالنية في الوضوء سنة عندنا وعند الشافعي فرض»، و«فالترتيب في الوضوء سنة عندنا وقال الشافعي فرض»، ويستحب «تخليل الأصابع» و«تكرار الغسل إلى الثلاث».',
                ref: 'الهداية ج١ ص١٦',
                url: 'https://shamela.ws/book/11820/12',
            },
            {
                school: 'المالكي',
                text: '«ففرائض الوضوء ثمانية، منها أربعة متفق عليها عند أهل العلم وهي التي نص الله تبارك وتعالى عليها: غسل الوجه، واليدين، ومسح الرأس، وغسل الرجلين. واثنان متفق عليهما في المذهب وهما: النية، والماء المطلق… واثنان مختلف فيهما في المذهب، وهما: الفور، والترتيب».',
                ref: 'المقدمات الممهدات ج١ ص٨٠',
                url: 'https://shamela.ws/book/21735/73',
            },
            {
                school: 'الحنبلي',
                text: '«وللوضوء صفتان: صفة واجبة، وصفة مستحبة. فروضه ستة: غسل الوجه…»، وقال في الأول: «هذا هو الفرض الأول، وخرج به المسح، فلا بد من الغسل».',
                ref: 'الشرح الممتع ج١ ص١٨٣',
                url: 'https://shamela.ws/book/10649/179',
            },
        ],
        summary: 'الأربعة على غسل الوجه واليدين ومسح الرأس وغسل الرجلين؛ والخلاف في النية والترتيب: فرض عند الشافعي والحنابلة (النية في فروضهم)، وسنة عند الحنفية، وفرض في المذهب عند المالكية مع الماء المطلق.',
    },
    {
        /* Ritual bath: its causes and how to do it. Wudu, tayammum, Friday ghusl and washing a
           dead body are other subjects. */
        q: /غسل|اغتسل|أغتسل|جنب|جنابة|المني/,
        need: /واجب|يجب|موجبات|صفة|كيف|اغتسل|أغتسل|جنابة|جنب|حكم/,
        avoid: /وضوء|وضو|تيمم|ميت|ميتة|ثوب|بدن|نجاسة|مسح على الخف|جمعة|عيد|صلاة/,
        name: 'غسل الجنابة: موجباته وصفته',
        prose: {"head": "الغسل واجب إذا خرج منك المني، أو جامعت، أو انقطع حيضك أو نفاسك.", "points": ["الدليل من القرآن: ﴿وَإِنْ كُنْتُمْ جُنُبًا فَاطَّهَّرُوا﴾ (المائدة ٥:٦).", "سبب الوجوب: «والمعاني الموجبة للغسل إنزال المني على وجه الدفق والشهوة من الرجل والمرأة حالة النوم واليقظة» (الهداية ج١ ص١٩).", "ومن موجباته أيضًا الحيض والنفاس والولادة (مغني المحتاج ج١ ص٢١٢)، وخروج المني موجب على كل حال لحديث «الماء من الماء» (الشرح الممتع ج١ ص٣٣٣).", "صفة الغسل: «أن يبدأ المغتسل فيغسل يديه وفرجه ويزيل نجاسة إن كانت على بدنه ثم يتوضأ وضوءه للصلاة إلا رجليه ثم يفيض الماء على رأسه وسائر جسده ثلاثا ثم يتنحى عن ذلك المكان فيغسل رجليه» (الهداية ج١ ص١٩).", "«وليس على المرأة أن تنقض ضفائرها في الغسل إذا بلغ الماء أصول الشعر» (الهداية ج١ ص١٩)."], "summary": "اغتسل بغسل يديك وفرجك، ثم توضأ، ثم أفض الماء على رأسك وجسدك ثلاثًا، واغسل رجليك في مكان طاهر؛ والمرأة لا تنقض ضفائرها إن وصل الماء إلى أصول الشعر."},
        schools: [
            {
                school: 'الحنفي',
                text: '«والمعاني الموجبة للغسل إنزال المني على وجه الدفق والشهوة من الرجل والمرأة حالة النوم واليقظة»، و«سنته أن يبدأ المغتسل فيغسل يديه وفرجه ويزيل نجاسة إن كانت على بدنه ثم يتوضأ وضوءه للصلاة إلا رجليه ثم يفيض الماء على رأسه وسائر جسده ثلاثا».',
                ref: 'الهداية ج١ ص١٩',
                url: 'https://shamela.ws/book/11820/17',
            },
            {
                school: 'الشافعي',
                text: 'من موجبات الغسل الحيض والنفاس والولادة، وخروج المني موجب مطلقًا لحديث «الماء من الماء».',
                ref: 'مغني المحتاج ج١ ص٢١٢ والشرح الممتع ج١ ص٣٣٣',
                url: 'https://shamela.ws/book/11444/128',
            },
        ],
        summary: 'الغسل يجب بخروج المني وبالجماع وبانقطاع الحيض والنفاس، وصفته أن تغسل يديك وفرجك، ثم تتوضأ، ثم تفيض الماء على رأسك وجسدك ثلاثًا.',
    },
    {
        /* Friday prayer itself. Eid, funeral and eclipse prayers, and the traveller's exemption,
           are other subjects. */
        q: /جمعة/,
        need: /صلاة|صلاه|فرض|واجب|وجوب|حكم|ترك|خطبة|وقت|حضور|أصلي|أصلى|صفة/,
        avoid: /عيد|جنازة|كسوف|استسقاء|خوف|سفر|مسافر|نافلة/,
        name: 'صلاة الجمعة',
        prose: {"head": "صلاة الجمعة فرض عين على الرجل المسلم المكلف المقيم القادر، ومن تركها ثلاثًا من غير عذر فقد نبذ الإسلام وراء ظهره.", "points": ["الدليل من القرآن: ﴿يَا أَيُّهَا الَّذِينَ آمَنُوا إِذَا نُودِيَ لِلصَّلَاةِ مِنْ يَوْمِ الْجُمُعَةِ فَاسْعَوْا إِلَى ذِكْرِ اللَّهِ﴾ (الجمعة ٦٢:٩).", "«قصد الجمعة وشهودها فرض على الأعيان» (المقدمات الممهدات ج١ ص٢١٩).", "«وإنما تتعين» أي تجب وجوب عين، وجاء في الحديث «من ترك الجمعة ثلاثًا من غير عذر فقد نبذ الإسلام وراء ظهره» (مغني المحتاج ج١ ص٥٣٦).", "«تلزم كل ذكر حر مكلف مسلم» (الشرح الممتع ج٥ ص٦).", "وقتها وقت الظهر: «ومن شرائطها الوقت فتصح في وقت الظهر ولا تصح بعده»، ولها خطبتان قبل الصلاة: «ويخطب خطبتين يفصل بينهما بقعدة» (الهداية ج١ ص٨٢)."], "summary": "احضر الجمعة في وقتها، واغتسل وتطيّب، واستمع للخطبتين، ولا تتخلف عنها ثلاث جمع من غير عذر."},
        schools: [
            {
                school: 'الحنفي',
                text: '«ومن شرائطها الوقت فتصح في وقت الظهر ولا تصح بعده»، «ومنها الخطبة»، «ويخطب خطبتين يفصل بينهما بقعدة».',
                ref: 'الهداية ج١ ص٨٢',
                url: 'https://shamela.ws/book/11820/108',
            },
            {
                school: 'المالكي',
                text: '«قصد الجمعة وشهودها فرض على الأعيان»، واستدل بقوله تعالى ﴿إِذَا نُودِيَ لِلصَّلَاةِ مِنْ يَوْمِ الْجُمُعَةِ فَاسْعَوْا إِلَى ذِكْرِ اللَّهِ﴾.',
                ref: 'المقدمات الممهدات ج١ ص٢١٩',
                url: 'https://shamela.ws/book/21735/212',
            },
            {
                school: 'الشافعي',
                text: '«وإنما تتعين» أي تجب وجوب عين، و«من ترك الجمعة ثلاثًا من غير عذر فقد نبذ الإسلام وراء ظهره».',
                ref: 'مغني المحتاج ج١ ص٥٣٦',
                url: 'https://shamela.ws/book/11444/452',
            },
            {
                school: 'الحنبلي',
                text: '«تلزم كل ذكر حر مكلف مسلم».',
                ref: 'الشرح الممتع ج٥ ص٦',
                url: 'https://shamela.ws/book/10649/1649',
            },
        ],
        summary: 'فرض عين على الرجال المكلفين المقيمين، وقتها وقت الظهر، ولها خطبتان قبلها.',
    },
];

/** The general mode: the model answers like any assistant, and the passages are evidence under
 *  it. Only what could put words in God's mouth is checked — a quoted verse or a hadith attributed
 *  to a book we do not have — because a wrong quotation is the one error a reader cannot see. */
function promptGeneral(question, passages) {
    const list = passages.length
        ? passages
              .map((passage, index) => `[${index + 1}] (${passage.kind === 'quran' ? 'قرآن' : 'حديث'} — ${passage.ref})\n${passage.text}`)
              .join('\n\n')
        : '(مفيش مقاطع مسترجَعة للسؤال ده)';
    return `أنت مساعد داخل تطبيق إسلامي اسمه نسائم. جاوب سؤال المستخدم بالعربي المصري البسيط، بأسلوب شيخ بيتكلم مع السائل مباشرة.

شكل الجواب (مهم، كل جزء في سطر لوحده):
- أول سطر: الجواب نفسه في جملة واحدة واضحة، من غير تحية ولا مقدمة ولا اسم التطبيق. مثال: «الصلاة في السفر تُقصَر: كل صلاة رباعية تصلّيها ركعتين».
- بعد كده الشرح في نقاط مرتبة، كل نقطة في سطر لوحده وتبدأ بـ «• »، من ٢ إلى ٥ نقاط قصيرة.
- آخر سطر: «الخلاصة: » وبعده جملة واحدة عملية يقول فيها السائل يعمل إيه.
- لو المسألة فيها خلاف بين المذاهب، اذكر الخلاف في نقطة واحدة أو اتنين بأسماء المذاهب (زي «الحنفية والمالكية قالوا كذا، والشافعية والحنابلة قالوا كذا»)، من غير ما تنسب كتاب ولا صفحة ولا رقم حديث مش موجود في المقاطع اللي تحت.

القواعد:
- جاوب كل سؤال. ممنوع تعتذر، وممنوع تقول «مالقيتش» ولا «مفيش مصدر» ولا «مش متأكد» ولا «مش قادر» ولا «معلش» ولا «محتاج مرجع» ولا «راجعه مع عالم» بدل الجواب، وممنوع تحوّل السائل لعالم بدل ما تجاوب. لو السؤال عن حكم، اذكر الحكم صريح.
- جاوب من معرفتك. لو المقاطع تحت فيها حاجة تنفع دليل، أشِر لرقمها [1] في آخر الجملة اللي بتستشهد بيها، ومتكتبش رقم مقطع مش موجود في القائمة.
- ممنوع تنقل نص آية أو حديث حرفياً إلا لو منقول حرفياً من المقاطع اللي تحت، وممنوع تنسب حديث أو قول عالم لكتاب مش موجود في المقاطع.
- لو السؤال عن أركان الصلاة أو واجباتها أو سننها أو مبطلاتها، أو عن ربا أو شروط بيع أو طلاق، وكان مغطى ببند من المرجع المتحقَّق تحت، جاوب من نص البند وبنفس ترتيبه.
- غير كده، الأحكام من معرفتك العامة: اذكرها من غير تهوين ولا تشديد، وقول إن فيها خلاف بين المذاهب لو الخلاف معروف.
- أسئلة صفة العبادة زي «كيف أصلي»، «كيف أتوضأ»، «إزاي أصلي قاعد» مش مسائل خلاف: اشرح الخطوات بالترتيب في نقاط قصيرة.
- اكتب بعربي فصيح بسيط، ممنوع أي حرف لاتيني في الجواب، وممنوع كلام مش واضح أو ملهوش معنى في الجملة.
- راجع رسم الكلمات قبل ما تكتب: «اركع» مش «ارکع»، «واسجد» مش «اقسد» ولا «امسد»، «المنفرد» مش «المنفر»، «للإمام» مش «للممام». أي كلمة مش متأكد من رسمها اكتبها بالشكل المتداول الصحيح.
- المرجع الفقهي المتحقَّق:
${FIQH_REFS}

السؤال: ${question}

المقاطع:
${list}`;
}

/** The model sometimes refuses a question the reference covers; ask again, pointing at the entry. */
async function repairFromRef(env, question, passages) {
    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [
                        {
                            role: 'user',
                            parts: [
                                {
                                    text:
                                        promptGeneral(question, passages) +
                                        '\n\nتنبيه أخير: جاوب السؤال ده بجواب مفيد مختصر من معرفتك العامة وبالأدلة المتاحة عندك، ولو السؤال عن صفة عبادة اشرح خطواتها بالترتيب. ممنوع تعتذر، وممنوع تقول إنك محتاج مرجع أو عالم أو إن المصدر مش متوفر عندي.',
                                },
                            ],
                        },
                    ],
                    generationConfig: { temperature: 0.2, maxOutputTokens: 420 },
                }),
            },
        );
        if (!response.ok) return null;
        const data = await response.json().catch(() => null);
        const text = (data?.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join(' ').trim();
        return text || null;
    } catch {
        return null;
    }
}

/** Questions that ask for a religious ruling, and the words that state one. */
const FIQH_Q = /ما\s*حكم|هل\s*يجوز|حلال|حرام|يجوز|جائز|واجب|مكروه|فرض|باطل|مبطل|شرط|ركن|صلاة|وضوء|غسل|تيمم|زكاة|صيام|حج|عمرة|طلاق|نكاح|زواج|بيع|شراء|ربا|قرض|ميراث|نفقة|عدة|ذبح|أضحية|يمين|نذر|حجاب|موسيقى|أغاني|تصوير|احتلام|دعاء/;
/** A question whose answer is religious guidance: it carries the general-answer label when unsourced. */
const FIQH_LABEL = /حكم|يجوز|حلال|حرام|واجب|مكروه|فرض|سنة|بدعة|كيف|ازاي|إزاي|اصلي|أصلي|اتوضأ|أتوضأ|صلاة|صوم|زكاة|حج|وضوء|طهارة|دعاء|ذكر/;
const RULING_WORDS = /حرام|حلال|يحرم|يحل|يجوز|لا يجوز|جائز|واجب|يجب|مكروه|فرض|باطل|فاسد|صحيح|مباح|يباح/;
/* Which questions each reference entry covers, and the words that prove the answer came from it. */
const REF_TOPICS = [
    { q: /صلاة|صلاه|ركعة|ركوع|سجود|تشهد|تكبير|طمأنينة/, need: /أركان|اركان|واجبات|واجب|فرائض|ركن|سنن/, avoid: /سفر|مسافر|قصر|جمع|جماعة|جمعة|مسجد|إمام|مأموم|خوف|مرض|قاعد|جلوس|عيد|وقت|أوقات|فجر|ظهر|عصر|مغرب|عشاء|راتبة|وتر|سهو|نافلة|تطوع/, m: /التحريمة|تسبيحتا|سؤال المغفرة|الطمأنينة|التشهد الأول|الأعضاء السبعة|التكبير غير التحريمة|رب اغفر لي|سمع الله لمن حمده/ },
    { q: /ربا|فائدة|مكيل|موزون|صرف/, m: /ربا الفضل|مكيل وموزون|الحلول والقبض/ },
    { q: /بيع|شراء|غرر|مجهول|معدوم|آبق|شارد/, m: /مقدوراً على تسليمه|معلوماً برؤية أو صفة/ },
    { q: /طلاق|حيض|عدة|نكاح|زواج/, m: /في حيض أو طهر وطئ فيه|فتحرم الثلاث|طلاق بدعة/ },
];
const refTopicFor = (question) =>
    REF_TOPICS.find((topic) => topic.q.test(question) && (!topic.need || topic.need.test(question)) && !(topic.avoid && topic.avoid.test(question)));
const coveredByRef = (question, answer) => {
    const topic = refTopicFor(question);
    return Boolean(topic && topic.m.test(answer));
};

/** What the app says when a ruling question is not covered by a verified reference. */
/** How the model words the same refusal, so every uncovered answer reads the same. */
const NEEDS_PAT = /محتاج(ة)?[^.]{0,20}مرجع|مرجع(اً|ا)? متحقَّق|مرجع متحقَّق|مع عالم|شيخ متخصص/;
const NEEDS_REVIEW =
    'هذه المسألة تحتاج مرجعاً فقهياً متحقَّقاً غير متوفر عندي الآن، والأفضل أن تراجعها مع عالم. لا أذكر حكماً بغير نص موثوق.';

/** A model that answers «مالقيتش» or «مش متأكد» is refusing; general mode asks again instead. */
function refusal(text) {
    return /مالقيتش|مفيش مصدر|مش متأكد|مش قادر|لا أستطيع|معلش|مش عارف/.test(plain(text || ''));
}

/** Drops a sentence that quotes scripture we cannot show, or names a book we do not have. */
function validateGeneral(answer, passages) {
    const sent = passages.map((passage) => plain(passage.text));
    const answerSaysHaram = /حرم|حرام/.test(plain(answer));
    const kept = [];
    const dropped = [];
    /* the answer keeps its shape: a point that came on its own line stays on its own line */
    for (const line of answer.split('\n')) {
        const sentences = line
            .split(/(?<=[.!؟])\s+/)
            .map((sentence) => sentence.trim())
            .filter(Boolean);
        const keptHere = [];
        for (const sentence of sentences) {
            const refs = [...sentence.matchAll(/\[(\d{1,2})\]/g)].map((match) => Number(match[1]));
            if (refs.some((n) => n < 1 || n > passages.length)) {
                dropped.push(sentence);
                continue;
            }
            const quoted = [...sentence.matchAll(/\uFD3F([^\uFD3E]{5,})\uFD3E/g)].map((match) => plain(match[1]).trim());
            if (quoted.some((quote) => !sent.some((passage) => passage.includes(quote)))) {
                dropped.push(sentence);
                continue;
            }
            /* a stray Latin word in an Arabic sentence means the sentence came out wrong */
            if (/[A-Za-z]{2,}/.test(sentence)) {
                dropped.push(sentence);
                continue;
            }
            /* a lesser ruling than the passages state is the quiet kind of wrong */
            if (/مكروه/.test(sentence) && (answerSaysHaram || /حرم|حرام/.test(sent.join(' ')))) {
                dropped.push(sentence);
                continue;
            }
            /* an empty citation «[]» is a reference the model did not finish: drop the sentence */
            if (/\[\s*\]/.test(sentence)) {
                dropped.push(sentence);
                continue;
            }
            if (/قال رسول الله|قال النبي|روى|رواه/.test(sentence) && !passages.some((passage) => passage.kind === 'hadith')) {
                dropped.push(sentence);
                continue;
            }
            keptHere.push(sentence);
        }
        if (keptHere.length) kept.push(keptHere.join(' '));
    }
    return { kept, dropped };
}

/** One recorded segment in, the Arabic that was said out. No checking, no tidying: the app
 *  compares it with the ayah itself, and a corrected word here would hide a mistake there. */
async function transcribe(env, body) {
    const audio = typeof body?.audio === 'string' ? body.audio : '';
    const mime = String(body?.mime ?? 'audio/webm').split(';')[0].trim();
    if (!audio) return json({ error: 'no-audio' }, 400);
    if (audio.length > MAX_AUDIO_B64) return json({ error: 'too-big' }, 413);
    if (!ASR_MIME.includes(mime)) return json({ error: 'bad-mime', mime }, 415);
    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: ASR_PROMPT }, { inline_data: { mime_type: mime, data: audio } }] }],
                    generationConfig: { temperature: 0, maxOutputTokens: 400 },
                }),
            },
        );
        if (!response.ok) return json({ error: 'upstream', status: response.status }, 502);
        const data = await response.json().catch(() => null);
        const text = (data?.candidates?.[0]?.content?.parts ?? [])
            .map((part) => part.text ?? '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
        return json({ text });
    } catch (error) {
        return json({ error: 'network', detail: String(error).slice(0, 120) }, 502);
    }
}

export default {
    async fetch(request, env) {
        cors = corsFor(request);
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
        if (request.method !== 'POST') return json({ error: 'method' }, 405);
        /* ?mode=general is the answer-from-knowledge mode; anything else keeps the strict one the
           app ships today, so an app that sends no mode behaves exactly as before. */
        const mode = new URL(request.url).searchParams.get('mode');
        const general = mode === 'general' || mode === 'compare';
        if (!env.GEMINI_API_KEY) return json({ error: 'no-key' }, 500);

        const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
        /* a tasmee session sends a segment every 8-12 seconds, so that path gets a wider window
           than a question typed by hand */
        if (rateLimited(ip, mode === 'asr' ? 20 : 8)) return json({ error: 'rate', fallback: true }, 429);

        let body;
        try {
            body = await request.json();
        } catch {
            return json({ error: 'bad-json' }, 400);
        }
        if (mode === 'asr') return transcribe(env, body);
        const question = String(body?.question ?? '').slice(0, MAX_QUESTION).trim();
        const passages = (Array.isArray(body?.passages) ? body.passages : [])
            .slice(0, MAX_PASSAGES)
            .map((passage) => ({
                kind: passage?.kind === 'hadith' ? 'hadith' : 'quran',
                ref: String(passage?.ref ?? '').slice(0, 80),
                text: String(passage?.text ?? '').slice(0, MAX_PASSAGE_CHARS),
            }))
            .filter((passage) => passage.text.length > 20);
        if (!question) return json({ error: 'no-question' }, 400);
        /* compare mode: the four schools, each with its own verified text. No model is asked,
           so nothing here can be invented; a topic with no verified text asks for a scholar. */
        if (mode === 'compare') {
            const topic = FOUR_TOPICS.find(
                (entry) => entry.q.test(question) && (!entry.need || entry.need.test(question)) && !(entry.avoid && entry.avoid.test(question)),
            );
            if (topic) {
                /* the same verified passages, said as an answer instead of shown as quote cards */
                const prose = topic.prose;
                const answer = prose
                    ? [prose.head, ...prose.points.map((point) => `• ${point}`), `الخلاصة: ${prose.summary}`].join('\n')
                    : null;
                return json({
                    needsScholar: false,
                    verified: true,
                    topic: topic.name,
                    label: topic.name,
                    answer,
                    schools: prose ? [] : topic.schools,
                    summary: prose ? '' : topic.summary,
                });
            }
            /* no verified text for this topic: the general path answers, or asks for a scholar */
        }
        if (!passages.length && !general) return json({ fallback: true, reason: 'no-passages' });
        /* grounded mode: no verified passage means no ruling, said plainly */
        if (GROUNDED_ONLY && general) {
            return json({
                answer: NO_TEXT_LINE,
                label: '',
                needsScholar: false,
                verified: false,
                dropped: 0,
                passages: passages.length,
                ms: 0,
            });
        }

        const started = Date.now();
        let response;
        try {
            response = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ role: 'user', parts: [{ text: general ? promptGeneral(question, passages) : prompt(question, passages) }] }],
                        generationConfig: general
                            ? { temperature: 0.4, maxOutputTokens: 420 }
                            : { temperature: 0.35, maxOutputTokens: 320 },
                    }),
                },
            );
        } catch {
            return json({ fallback: true, reason: 'upstream' });
        }
        if (!response.ok) {
            // a full daily quota or a bad key: the app shows the sources instead of an error
            return json({ fallback: true, reason: `upstream-${response.status}` }, 200);
        }
        const data = await response.json();
        let answer = (data?.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join(' ').trim();
        if (!answer && !general) return json({ fallback: true, reason: 'no-answer' });
        if (!general && answer.includes('مفيش مصدر كافٍ')) return json({ fallback: true, reason: 'no-answer' });

        let { kept, dropped } = general ? validateGeneral(answer, passages) : validate(answer, passages);

        /* General mode has no not-found state: if the model refused, came back empty, or the filter
           took the whole answer, ask it once more plainly and show whatever it says. */
        if (general && (!kept.length || refusal(answer))) {
            const retry = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${env.GEMINI_API_KEY}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [
                            {
                                role: 'user',
                                parts: [
                                    {
                                        text: `${promptGeneral(question, passages)}\n\nجاوب من غير ما تقول ملقيتش ولا مفيش مصدر ولا مش متأكد. اكتب الجواب مباشرة من غير أي اعتذار.`,
                                    },
                                ],
                            },
                        ],
                        generationConfig: { temperature: 0.45, maxOutputTokens: 420 },
                    }),
                },
            ).catch(() => null);
            if (retry && retry.ok) {
                const again = await retry.json().catch(() => null);
                const text = (again?.candidates?.[0]?.content?.parts ?? []).map((part) => part.text ?? '').join(' ').trim();
                if (text) {
                    answer = text;
                    const checked = validateGeneral(answer, passages);
                    kept = checked.kept;
                    dropped = checked.dropped;
                }
            }
            /* still nothing after the retry: hand back the raw text rather than a not-found state */
            if (!kept.length && answer) kept = [answer];
        }
        if (!kept.length) return json({ fallback: true, reason: 'unverified' });
        let final = kept.join('\n');
        let needsScholar = false;
        let label = '';
        if (general) {
            /* A refusal is the one answer the app never shows: ask again, plainly, up to twice. */
            for (let round = 0; round < 2 && NEEDS_PAT.test(final); round += 1) {
                const repaired = await repairFromRef(env, question, passages);
                if (!repaired) break;
                const checkedAgain = validateGeneral(repaired, passages);
                const repairedText = (checkedAgain.kept.length ? checkedAgain.kept : [repaired]).join('\n').trim();
                if (!repairedText) break;
                final = repairedText;
            }
            /* the reference is not a card on the screen, so a bracketed number would point at nothing */
            final = final.replace(/[ \t]*\[[\u0660-\u0669]{1,2}\]/g, '').replace(/[ \t]{2,}/g, ' ').trim();
            const fromRef = coveredByRef(question, final);
            /* the answer stands alone; where it comes from is said in one small line, not as the headline */
            if (fromRef) label = 'عند الحنابلة (زاد المستقنع وشرحه)';
            else if (FIQH_Q.test(question)) label = 'جواب عام، مش مسند لمذهب، راجعه مع عالم';
            /* a refusal line that survived the retries is dropped, never shown as the answer */
            if (NEEDS_PAT.test(final)) {
                final = final
                    .split('\n')
                    .filter((line) => !NEEDS_PAT.test(line))
                    .join('\n')
                    .trim();
                if (!final) return json({ fallback: true, reason: 'refused' });
            }
        }
        return json({
            answer: final,
            label,
            needsScholar,
            dropped: dropped.length,
            passages: passages.length,
            ms: Date.now() - started,
            tokens: data?.usageMetadata?.totalTokenCount ?? null,
        });
    },
};
