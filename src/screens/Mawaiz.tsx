import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, CardTitle, Note } from '../components/ui';
import { ar, countText, durationText } from '../lib/format';
import { t } from '../lib/i18n';
import { MAWAIZ_NOTE, SERMONS, mawaizSeconds, sermonById, sermonSize } from '../lib/mawaiz';
import { Cover, NarrationPlayer } from './Sahaba';

export default function MawaizList() {
    const total = mawaizSeconds();
    return (
        <>
            <Card>
                <CardTitle hint={countText(SERMONS.length, 'موعظة')}>{t('المواعظ')}</CardTitle>
                <Note>
                    {t('كل موعظة بنصها الكامل ومصادرها، وصوت راوي عادي بيقراها. الصوت بيتسمع من هنا أو يتنزّل على تليفونك.')}
                </Note>
                {total > 0 ? <Note>{`${t('إجمالي الصوت')} · ${durationText(total * 1000)}`}</Note> : null}
            </Card>

            <ul className="deen-sahaba">
                {SERMONS.map((sermon) => (
                    <li key={sermon.id}>
                        <Link className="deen-sahaba-card" to={`/mawaiz/${sermon.id}`}>
                            <Cover palette={sermon.palette} />
                            <span className="deen-sahaba-body">
                                <span className="deen-sahaba-name">{t(sermon.title)}</span>
                                <span className="deen-sahaba-role">{t(sermon.subtitle)}</span>
                                <span className="deen-sahaba-meta">
                                    {countText(sermonSize(sermon).chapters, 'فصل')}
                                    {sermon.narration ? ` · ${durationText(sermon.narration.seconds * 1000)}` : ''}
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </>
    );
}

export function MawaizRead() {
    const { id } = useParams();
    const sermon = sermonById(id);

    if (!sermon) {
        return (
            <Card>
                <CardTitle>{t('الموعظة مش موجودة')}</CardTitle>
                <Note>{t('ارجع لصفحة المواعظ واختار من القائمة.')}</Note>
            </Card>
        );
    }

    return (
        <>
            <div className="deen-sahaba-hero">
                <Cover palette={sermon.palette} tall />
                <div className="deen-sahaba-hero-text">
                    <h1 className="deen-sahaba-hero-name">{t(sermon.title)}</h1>
                    <p className="deen-sahaba-hero-role">{t(sermon.subtitle)}</p>
                    <p className="deen-sahaba-hero-full">{sermon.sources.slice(0, 2).join(' · ')}</p>
                </div>
            </div>

            <Card>
                <Note>{t(sermon.summary)}</Note>
            </Card>
            {sermon.narration ? (
                <NarrationPlayer url={sermon.narration.url} seconds={Math.round(sermon.narration.seconds)} mb={sermon.narration.mb} />
            ) : null}

            {sermon.sections.map((section, index) => (
                <Card key={section.title}>
                    <CardTitle hint={`${ar(index + 1)} / ${ar(sermon.sections.length)}`}>{t(section.title)}</CardTitle>
                    {section.paras.map((para, position) => (
                        <div className="deen-sahaba-para" key={position}>
                            <p className="deen-sahaba-text">{para.text}</p>
                            {para.sources.length ? (
                                <ul className="deen-sahaba-src">
                                    {para.sources.map((source) => (
                                        <li key={source}>{source}</li>
                                    ))}
                                </ul>
                            ) : null}
                        </div>
                    ))}
                </Card>
            ))}

            <Card>
                <CardTitle>{t('عن المصادر')}</CardTitle>
                <Note>{MAWAIZ_NOTE}</Note>
                <ul className="deen-sahaba-src">
                    {sermon.sources.map((source) => (
                        <li key={source}>{source}</li>
                    ))}
                </ul>
            </Card>

            <p className="deen-sahaba-back">
                <Link to="/mawaiz">{t('ارجع لكل المواعظ')}</Link>
            </p>
        </>
    );
}
