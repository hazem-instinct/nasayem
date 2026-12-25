import React, { useState } from 'react';
import { Card, CardTitle, Note, RouteTabs } from '../components/ui';
import { ar, countText } from '../lib/format';
import { ayahText, surahByNumber, surahLabel } from '../data';
import { RUQYAH_AYAT, RUQYAH_DUAS } from '../data/ruqyah';
import { t } from '../lib/i18n';

type Block = { key: string; label: string; lines: string[]; source: string; repeat: number };

/* الآيات والأدعية في قايمة واحدة بالترتيب اللي بتتقرأ بيه، عشان زرار «اقرأ الرقية
   كاملة» يمشي عليها من غير ما القارئ يقف بين الأقسام. */
const BLOCKS: Block[] = [
    ...RUQYAH_AYAT.map((entry) => {
        const lines: string[] = [];
        for (let ayah = entry.from; ayah <= entry.to; ayah += 1) lines.push(ayahText(entry.surah, ayah));
        const surah = surahByNumber(entry.surah);
        return {
            key: `s${entry.surah}-${entry.from}`,
            label: entry.label,
            lines,
            source: `سورة ${surahLabel(surah.name)}، ${ar(entry.from)}${entry.to !== entry.from ? `–${ar(entry.to)}` : ''}`,
            repeat: entry.times,
        };
    }),
    ...RUQYAH_DUAS.map((dua, index) => ({
        key: `d${index}`,
        label: dua.source.split('،')[0],
        lines: [dua.text],
        source: `${dua.source} · ${dua.reference}`,
        repeat: dua.repeat,
    })),
];

export default function Ruqyah() {
    const [whole, setWhole] = useState(false);

    const verses = BLOCKS.filter((block) => block.key.startsWith('s'));
    const duas = BLOCKS.filter((block) => block.key.startsWith('d'));

    const blockView = (block: Block, index: number) => (
        <li key={block.key}>
            <p className="deen-dua-intro">
                {ar(index + 1)}. {block.label}
            </p>
            {block.lines.map((line, position) => (
                <p key={position} className="deen-dua-text">
                    {line}
                </p>
            ))}
            {block.repeat > 1 ? (
                <p className="deen-dua-source">
                    {t('تُقال')} {countText(block.repeat, 'مرة')}
                </p>
            ) : null}
            <p className="deen-dua-ref">{block.source}</p>
        </li>
    );

    return (
        <>
            <RouteTabs
                items={[
                    { to: '/adhkar', label: t('الصباح والمساء'), end: true },
                    { to: '/adhkar/situations', label: t('المواقف') },
                    { to: '/adhkar/ruqyah', label: t('الرقية') },
                    { to: '/adhkar/duas', label: t('الأدعية') },
                ]}
            />

            <Card>
                <CardTitle hint={`${ar(BLOCKS.length)} ${t('نصًا')}`}>{t('الرقية الشرعية')}</CardTitle>
                <p className="deen-next-count">
                    {t('آيات من المصحف وأدعية من الصحيحين وحصن المسلم، بلفظها وبمصدرها. اقرأها على نفسك أو على غيرك.')}
                </p>
                <button type="button" className="deen-button" onClick={() => setWhole((value) => !value)}>
                    {whole ? t('رجوع للتقسيم') : t('اقرأ الرقية كاملة')}
                </button>
            </Card>

            {whole ? (
                <Card>
                    <CardTitle hint={`${ar(BLOCKS.length)} ${t('نصًا')}`}>{t('الرقية كاملة')}</CardTitle>
                    <ul className="deen-dua-list">{BLOCKS.map((block, index) => blockView(block, index))}</ul>
                </Card>
            ) : (
                <>
                    <CardTitle hint={`${ar(verses.length)} ${t('آيات')}`}>{t('الآيات')}</CardTitle>
                    <ul className="deen-dua-list">{verses.map((block, index) => blockView(block, index))}</ul>

                    <CardTitle hint={`${ar(duas.length)} ${t('أدعية')}`}>{t('الأدعية الصحيحة')}</CardTitle>
                    <ul className="deen-dua-list">{duas.map((block, index) => blockView(block, index))}</ul>
                </>
            )}

            <Note>
                {t('الرقية سبب، والشفاء من الله وحده. وما تمنع مراجعة الطبيب. وكل نص هنا بمرجعه: يا آية من المصحف، يا حديث في الصحيحين أو في حصن المسلم.')}
            </Note>
        </>
    );
}
