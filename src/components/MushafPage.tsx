import React, { useLayoutEffect, useRef } from 'react';

/**
 * صفحة مصحف مرسومة صفوف، مش نص متدفق.
 *
 * كل صف في الصفحة = صف واحد بارتفاع ثابت (ارتفاع الصندوق ÷ عدد الصفوف)، وجواه سطر واحد
 * من سطور المطبوعة كما هي في `quranLines` / `quranCodes`. حجم خط السطر بيتحسب من عرضه هو
 * بس: بنقيس عرضه على مقاس مرجعي، ونضربه في (عرض الصندوق ÷ عرض السطر). مفيش أي line-height
 * مكتوب، ولا justify، ولا بحث ثنائي — الصفوف هي اللي بتضبط الشكل.
 */

export type PageRow =
    | { kind: 'line'; words: { code: string; verseKey?: string; isEnd?: boolean; isAllah?: boolean }[] }
    | { kind: 'surah'; surah: number }
    | { kind: 'basmala'; text: string };

type Props = {
    rows: PageRow[];
    /** عائلة خط الصفحة (QCF) */
    fontFamily: string;
    /** يرسم ترويسة السورة. بيتبعت من الشاشة لأنها بتعرف أسماء السور */
    renderSurah: (surah: number) => React.ReactNode;
    /** كلمة القرآن بشكلها (اسم الله بلونه) */
    renderBasmala?: (text: string) => React.ReactNode;
    className?: string;
    /** أقصى نسبة من ارتفاع الصف ياخدها الخط */
    cap?: number;
};

export function MushafPage({ rows, fontFamily, renderSurah, renderBasmala, className, cap = 0.8 }: Props) {
    const box = useRef<HTMLDivElement | null>(null);

    useLayoutEffect(() => {
        const root = box.current;
        if (!root) return undefined;

        const fit = () => {
            const height = root.clientHeight;
            const width = root.clientWidth;
            if (height <= 0 || width <= 0 || !rows.length) return;
            const rowHeight = height / rows.length;
            const capPx = Math.max(6, rowHeight * cap);
            const lines = Array.from(root.querySelectorAll<HTMLElement>('.mp-line-text'));
            /* القياس على مقاس مرجعي كبير، وبعدها نسبة مباشرة: عرض السطر × (المقاس ÷ ١٠٠) */
            for (const line of lines) {
                line.style.fontSize = '100px';
            }
            const widths = lines.map((line) => line.scrollWidth);
            lines.forEach((line, index) => {
                const natural = widths[index];
                const byWidth = natural > 0 ? (width / natural) * 100 : capPx;
                line.style.fontSize = `${Math.max(6, Math.min(byWidth, capPx))}px`;
            });
        };

        fit();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fit());
        observer?.observe(root);
        return () => observer?.disconnect();
    }, [rows, cap]);

    return (
        <div ref={box} className={`mp-page${className ? ` ${className}` : ''}`} style={{ fontFamily }}>
            {rows.map((row, index) => {
                if (row.kind === 'surah') {
                    return (
                        <div className="mp-row mp-row-surah" key={`s-${index}`}>
                            {renderSurah(row.surah)}
                        </div>
                    );
                }
                if (row.kind === 'basmala') {
                    return (
                        <div className="mp-row mp-row-basmala" key={`b-${index}`}>
                            <span className="mp-line-text">{renderBasmala ? renderBasmala(row.text) : row.text}</span>
                        </div>
                    );
                }
                return (
                    <div className="mp-row" key={`l-${index}`}>
                        <span className="mp-line-text">
                            {row.words.map((word, wordIndex) => (
                                <span
                                    key={`w-${index}-${wordIndex}`}
                                    className={`qcf-word${word.isEnd ? ' is-end' : ''}${word.isAllah ? ' is-allah' : ''}`}
                                    data-verse={word.verseKey}
                                >
                                    {word.code}
                                </span>
                            ))}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}
