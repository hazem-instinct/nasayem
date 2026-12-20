import React from 'react';
import { t, t2 } from '../lib/i18n';
import { allowMobileData, useKit } from '../lib/autoOffline';

/** One quiet card for the download the app does by itself: the percentage while it runs, a
 *  plain line when the connection dropped, and nothing at all once it is done. No button. */
export default function KitProgress() {
    const kit = useKit();
    if (kit.phase === 'done' || kit.phase === 'idle') return null;
    if (kit.phase === 'wifi') {
        return (
            <section className="deen-kit is-waiting" role="status">
                <p className="deen-kit-title">{t('بينزّل باقي المحتوى لما تدخل على واي فاي')}</p>
                <p className="deen-kit-sub">
                    {t2(
                        'التفسير والميسر نزلوا خلاص وشغالين من غير نت. فاضل كتب الحديث (حوالي ٧٦ ميجا) ومش بناخد من بياناتك من غير إذنك.',
                        'The tafsir is here and reads offline. The hadith books (about 76 MB) wait for Wi-Fi so they do not use your data.',
                    )}
                </p>
                <button type="button" className="deen-kit-now" onClick={() => allowMobileData()}>
                    {t('نزّل على البيانات')}
                </button>
            </section>
        );
    }
    if (kit.phase === 'waiting') {
        return (
            <section className="deen-kit is-waiting" role="status">
                <p className="deen-kit-title">{t('التنزيل هيكمل أول ما يرجع النت')}</p>
                <p className="deen-kit-sub">
                    {t2(
                        'التفسير والكتب كلها بتنزل مرة واحدة، وبعدها بتقرا من غير نت. اللي نزل خلاص محفوظ.',
                        'The tafsir and the main hadith books download once, then read with no connection. What is already here stays.',
                    )}
                </p>
            </section>
        );
    }
    return (
        <section className="deen-kit" role="status" aria-live="polite">
            <div className="deen-kit-head">
                <p className="deen-kit-title">{`${t('بينزّل')} ${t(kit.label || 'التفسير')}`}</p>
                <span className="deen-kit-pct">{`${kit.percent}٪`}</span>
            </div>
            <div className="deen-kit-bar" aria-hidden="true">
                <span style={{ width: `${kit.percent}%` }} />
            </div>
            <p className="deen-kit-sub">
                {t2(
                    'مرة واحدة بس: حوالي ٨٥ ميجا (التفسير و١٧ كتاب). يفضّل يكون على واي فاي، ولو النت قطع بيكمّل من مكانه.',
                    'Once only: about 85 MB (the tafsir and 17 books), best on Wi-Fi. If the connection drops it carries on from where it stopped.',
                )}
            </p>
        </section>
    );
}
