import React from 'react';
import { Card } from '../components/ui';
import { ar } from '../lib/format';
import { t } from '../lib/i18n';
import { DIVINE_NAMES, DIVINE_NAMES_NOTE, DIVINE_NAMES_SOURCE, SURAH_NAMES } from '../data/names';

/** أسماء الله الحسنى: التعداد المشهور بمصدره وحكم أهل الحديث عليه، وكل اسم بمعناه
 *  ودليله من القرآن لما يكون واردًا فيه. اللي ملوش ورود صريح بيتكتب «من التعداد المشهور». */
export default function Names() {
    const [query, setQuery] = React.useState('');
    const filtered = React.useMemo(() => {
        const q = query.trim();
        if (!q) return DIVINE_NAMES;
        return DIVINE_NAMES.filter((item) => item.name.includes(q) || item.meaning.includes(q));
    }, [query]);

    return (
        <>
            <Card>
                <p className="deen-next-label">{t('أسماء الله الحسنى')}</p>
                <p className="deen-names-note">{t(DIVINE_NAMES_NOTE)}</p>
                <p className="deen-names-source">{t('المصدر')} · {t(DIVINE_NAMES_SOURCE)}</p>
            </Card>

            <input
                type="search"
                className="deen-names-search"
                value={query}
                placeholder={t('دوّر على اسم')}
                onChange={(event) => setQuery(event.target.value)}
            />

            <ul className="deen-names">
                {filtered.map((item, index) => (
                    <li key={item.name}>
                        <div className="deen-names-head">
                            <span className="deen-names-order">{ar(DIVINE_NAMES.indexOf(item) + 1)}</span>
                            <span className="deen-names-name">{item.name}</span>
                        </div>
                        <p className="deen-names-meaning">{item.meaning}</p>
                        {item.evidence.length ? (
                            <p className="deen-names-ev">
                                {item.evidence.map(([surah, ayah]) => `${SURAH_NAMES[surah - 1] ?? ''}: ${ar(ayah)}`).join('  —  ')}
                            </p>
                        ) : (
                            <p className="deen-names-ev is-none">{t('من التعداد المشهور، من غير ورود صريح بالاسم في القرآن')}</p>
                        )}
                    </li>
                ))}
            </ul>
            {filtered.length === 0 ? <p className="deen-names-empty">{t('مفيش اسم بالبحث ده')}</p> : null}
        </>
    );
}
