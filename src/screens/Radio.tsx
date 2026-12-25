import React from 'react';
import { Card } from '../components/ui';
import { t, t2 } from '../lib/i18n';
import { radioPlay, radioSetVolume, radioStatus, radioStop, subscribeRadio } from '../lib/radio';

/** إذاعة القرآن الكريم: بث مباشر، زرار تشغيل ووقف، ومستوى الصوت. */
export default function Radio() {
    const [status, setStatus] = React.useState(radioStatus);
    const [online, setOnline] = React.useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

    React.useEffect(() => subscribeRadio(() => setStatus(radioStatus())), []);
    React.useEffect(() => {
        const on = () => setOnline(true);
        const off = () => setOnline(false);
        window.addEventListener('online', on);
        window.addEventListener('offline', off);
        return () => {
            window.removeEventListener('online', on);
            window.removeEventListener('offline', off);
        };
    }, []);

    return (
        <>
            <Card className="deen-next is-gold deen-radio">
                <p className="deen-next-label">{t('إذاعة القرآن الكريم من القاهرة')}</p>
                <p className="deen-radio-live">
                    <span className="deen-radio-dot" aria-hidden="true" /> {t('بث مباشر')}
                </p>
                <p className="deen-radio-state">
                    {status.playing ? t('شغّالة دلوقتي') : status.failed ? t('البث مش شغال دلوقتي') : t('متوقفة')}
                </p>

                {online ? null : <p className="deen-radio-offline">{t('لا يوجد اتصال إنترنت')}</p>}

                <div className="deen-radio-actions">
                    <button type="button" className="deen-button deen-radio-play" onClick={() => (status.playing ? radioStop() : radioPlay())}>
                        {status.playing ? t('وقف') : t('تشغيل')}
                    </button>
                </div>

                <label className="deen-radio-volume">
                    <span>{t('مستوى الصوت')}</span>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(status.volume * 100)}
                        onChange={(event) => radioSetVolume(Number(event.target.value) / 100)}
                    />
                </label>

                <p className="deen-radio-note">{t2('البث بيشتغل ويقف من هنا، ولو خرجت من الشاشة ورجعت بيفضل زي ما هو.', 'The stream keeps playing while you move around the app.')}</p>
            </Card>
        </>
    );
}
