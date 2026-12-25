import React, { useMemo, useState } from 'react';
import { Card, CardTitle, Note, RouteTabs } from '../components/ui';
import { ar, countText } from '../lib/format';
import { DUAS } from '../data';
import { SITUATIONS } from '../data/situations';
import { t } from '../lib/i18n';

type Chapter = (typeof DUAS.chapters)[number];

const CHAPTERS = new Map<number, Chapter>(DUAS.chapters.map((chapter) => [chapter.id, chapter]));

/* البحث بالعربي: التشكيل والألف والياء والتاء المربوطة بيتكتبوا بأكتر من شكل،
   والقارئ بيكتب باللي اتعود عليه، فبنوحّدهم قبل المقارنة. */
function norm(value: string) {
    return value
        .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .replace(/ؤ/g, 'و')
        .replace(/ئ/g, 'ي')
        .replace(/\s+/g, ' ')
        .trim();
}

function chapterItems(chapter: Chapter) {
    return (
        <ul className="deen-dua-list">
            {chapter.items.map((item, index) => (
                <li key={index}>
                    {item.intro ? <p className="deen-dua-intro">{item.intro}</p> : null}
                    <p className="deen-dua-text">{item.text}</p>
                    {item.note ? <p className="deen-dua-note">{item.note}</p> : null}
                    {item.repeat > 1 ? (
                        <p className="deen-dua-source">
                            {t('تُقال')} {countText(item.repeat, 'مرة')}
                        </p>
                    ) : null}
                    {item.source ? <p className="deen-dua-ref">{item.source}</p> : null}
                </li>
            ))}
        </ul>
    );
}

export default function Situations() {
    const [query, setQuery] = useState('');
    const [openSituation, setOpenSituation] = useState<string | null>(null);
    const [openChapter, setOpenChapter] = useState<number | null>(null);

    const q = norm(query);

    const situationHits = useMemo(() => {
        if (!q) return SITUATIONS;
        return SITUATIONS.filter((situation) => norm(`${situation.title} ${situation.hint} ${situation.keywords}`).includes(q));
    }, [q]);

    const chapterHits = useMemo(() => {
        if (!q) return [] as Chapter[];
        return DUAS.chapters.filter((chapter) => norm(chapter.title).includes(q));
    }, [q]);

    const situationOfChapter = (id: number) => SITUATIONS.find((situation) => situation.chapters.includes(id)) ?? null;

    const toggleChapter = (id: number) => setOpenChapter((current) => (current === id ? null : id));

    return (
        <>
            <RouteTabs
                items={[
                    { to: '/adhkar', label: t('الصباح والمساء'), end: true },
                    { to: '/adhkar/situations', label: t('المواقف') },
                    { to: '/adhkar/duas', label: t('الأدعية') },
                ]}
            />

            <Card>
                <CardTitle hint={`${ar(SITUATIONS.length)} ${t('موقفًا')}`}>{t('أذكار المواقف')}</CardTitle>
                <p className="deen-next-count">
                    {t('اختار الموقف اللي أنت فيه، وهتلاقي أذكاره بلفظها من حصن المسلم.')}
                </p>
                <div className="deen-search-row">
                    <input
                        className="deen-search"
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder={t('دوّر على موقف أو على اسم باب')}
                        aria-label={t('دوّر على موقف أو على اسم باب')}
                    />
                    {query ? (
                        <button type="button" className="deen-search-clear" onClick={() => setQuery('')} aria-label={t('مسح البحث')}>
                            ×
                        </button>
                    ) : null}
                </div>
            </Card>

            {q && chapterHits.length ? (
                <Card>
                    <CardTitle hint={`${ar(chapterHits.length)} ${t('بابًا')}`}>{t('أبواب بالاسم')}</CardTitle>
                    <div className="deen-chapters">
                        {chapterHits.map((chapter) => {
                            const isOpen = openChapter === chapter.id;
                            const owner = situationOfChapter(chapter.id);
                            return (
                                <div key={chapter.id} className={`deen-chapter ${isOpen ? 'is-open' : ''}`}>
                                    <button type="button" className="deen-chapter-head" aria-expanded={isOpen} onClick={() => toggleChapter(chapter.id)}>
                                        <span>
                                            {chapter.title}
                                            {owner ? <span className="deen-chapter-count"> · {owner.title}</span> : null}
                                        </span>
                                        <span className="deen-chapter-count">{ar(chapter.items.length)}</span>
                                    </button>
                                    {isOpen ? chapterItems(chapter) : null}
                                </div>
                            );
                        })}
                    </div>
                </Card>
            ) : null}

            {q && !chapterHits.length && !situationHits.length ? (
                <Card>
                    <p className="deen-next-count">
                        {t('مفيش موقف ولا باب بالاسم ده. جرّب كلمة تانية زي «النوم» أو «السفر» أو «الأكل».')}
                    </p>
                </Card>
            ) : null}

            {situationHits.map((situation) => {
                const isOpen = openSituation === situation.id;
                return (
                    <div key={situation.id} className="deen-chapter">
                        <button type="button" className="deen-chapter-head" aria-expanded={isOpen} onClick={() => setOpenSituation(isOpen ? null : situation.id)}>
                            <span>
                                {situation.title}
                                <span className="deen-situation-hint"> · {situation.hint}</span>
                            </span>
                            <span className="deen-chapter-count">{ar(situation.chapters.length)}</span>
                        </button>
                        {isOpen ? (
                            <div className="deen-chapters">
                                {situation.chapters.map((id) => {
                                    const chapter = CHAPTERS.get(id);
                                    if (!chapter) return null;
                                    const chapterOpen = openChapter === chapter.id;
                                    return (
                                        <div key={chapter.id} className={`deen-chapter ${chapterOpen ? 'is-open' : ''}`}>
                                            <button type="button" className="deen-chapter-head" aria-expanded={chapterOpen} onClick={() => toggleChapter(chapter.id)}>
                                                <span>{chapter.title}</span>
                                                <span className="deen-chapter-count">{ar(chapter.items.length)}</span>
                                            </button>
                                            {chapterOpen ? chapterItems(chapter) : null}
                                        </div>
                                    );
                                })}
                            </div>
                        ) : null}
                    </div>
                );
            })}

            <Note>
                {t('المصدر:')} {DUAS.source} {t('للشيخ سعيد بن علي بن وهف القحطاني.')} {t('كل باب بلفظه، وتحته رقم الصفحة.')}
            </Note>
        </>
    );
}
