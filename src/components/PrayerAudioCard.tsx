import React from 'react';
import { Card, CardTitle, Note } from '../components/ui';
import { ar } from '../lib/format';
import { FIVE, PRAYER_NAMES, nextPrayer } from '../lib/prayer';
import { t, t2 } from '../lib/i18n';
import { settingsZone, useSettings } from '../lib/settings';
import { useNow } from '../lib/useNow';
import { ADHANS, DUA_SRC, OFFLINE_ADHAN, REMINDERS, adhanById, askNotificationPermission, readPrayerAudio, useAudioPreview, writePrayerAudio } from '../lib/prayerAudio';

/** صوت الصلاة: the muezzin, the volume and the per-prayer switches.
 *  Lives on Home now; the choices are the same stored ones the alerts use. */
export default function PrayerAudioCard() {
    const now = useNow();
    const { settings } = useSettings();
    const upcoming = nextPrayer(now, settings, settings.method, settings.asr, settingsZone(settings)).key;
    const [audio, setAudio] = React.useState(() => readPrayerAudio());

    const preview = useAudioPreview();
    const save = (next: typeof audio) => {
        setAudio(next);
        writePrayerAudio(next);
    };

    return (
        <Card>
            <CardTitle hint={t('لكل صلاة')}>{t('صوت الصلاة')}</CardTitle>
            <div className="deen-muezzin" role="group" aria-label={t('اختيار المؤذن')}>
                {ADHANS.map((item) => (
                    <button
                        key={item.id}
                        type="button"
                        className={`deen-muezzin-item${audio.muezzin === item.id ? ' is-current' : ''}`}
                        aria-pressed={audio.muezzin === item.id}
                        onClick={() => save({ ...audio, muezzin: item.id })}
                    >
                        <span className="deen-muezzin-name">{item.name}</span>
                        <span className="deen-muezzin-note">{item.note}</span>
                    </button>
                ))}
            </div>
            <p className="deen-audio-src">
                {t2(
                    'الأصوات محفوظة جوه التطبيق وبتشتغل من غير نت: أربعة شيوخ من أرشيف الإنترنت (archive.org)، ودعاء الشيخ الشعراوي بعد الأذان.',
                    'The voices ship with the app and play with no connection: four muezzins from archive.org, and the dua of Sheikh al-Sharawi after the adhan.',
                )}
            </p>
            <div className="deen-audio-head">
                <span>{t('الصوت')}</span>
                <input
                    className="deen-audio-volume"
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={Math.round(audio.volume * 100)}
                    onChange={(event) => save({ ...audio, volume: Number(event.target.value) / 100 })}
                    aria-label={t('مستوى الصوت')}
                />
                <span className="deen-audio-pct">{`${ar(Math.round(audio.volume * 100))}%`}</span>
            </div>
            <div className="deen-audio-table" role="group" aria-label={t('أصوات الصلوات')}>
                <span className="deen-audio-col" />
                <span className="deen-audio-col">{t('تذكير')}</span>
                <span className="deen-audio-col">{t('أذان')}</span>
                <span className="deen-audio-col">{t('دعاء')}</span>
                {FIVE.map((key) => (
                    <React.Fragment key={key}>
                        <span className="deen-audio-name">{PRAYER_NAMES[key]}</span>
                        {(['remind', 'adhan', 'dua'] as const).map((kind) => (
                            <button
                                key={kind}
                                type="button"
                                className={`deen-audio-toggle${audio[kind][key] ? ' is-on' : ''}`}
                                aria-pressed={Boolean(audio[kind][key])}
                                aria-label={`${kind === 'remind' ? t('تذكير') : kind === 'adhan' ? t('أذان') : t('دعاء')} ${t(PRAYER_NAMES[key])}`}
                                onClick={() => save({ ...audio, [kind]: { ...audio[kind], [key]: !audio[kind][key] } })}
                            >
                                {audio[kind][key] ? '✓' : '—'}
                            </button>
                        ))}
                    </React.Fragment>
                ))}
            </div>
            <div className="deen-audio-actions">
                <button type="button" className="deen-audio-btn" onClick={askNotificationPermission}>
                    {t('تفعيل الإشعارات')}
                </button>
            </div>
            <div className="deen-audio-actions is-tests" role="group" aria-label={t('تجربة الأصوات')}>
                <button
                    type="button"
                    className={`deen-audio-btn is-quiet${preview.playing === REMINDERS[upcoming] ? ' is-playing' : ''}`}
                    onClick={() => preview.toggle(REMINDERS[upcoming], audio.volume)}
                >
                    {preview.playing === REMINDERS[upcoming] ? t('إيقاف') : t('تجربة التذكير')}
                </button>
                <button
                    type="button"
                    className={`deen-audio-btn is-quiet${preview.playing === adhanById(audio.muezzin).url ? ' is-playing' : ''}`}
                    onClick={() => preview.toggle(adhanById(audio.muezzin).url, audio.volume, OFFLINE_ADHAN)}
                >
                    {preview.playing === adhanById(audio.muezzin).url ? t('إيقاف') : t('تجربة الأذان')}
                </button>
                <button
                    type="button"
                    className={`deen-audio-btn is-quiet${preview.playing === DUA_SRC ? ' is-playing' : ''}`}
                    onClick={() => preview.toggle(DUA_SRC, audio.volume)}
                >
                    {preview.playing === DUA_SRC ? t('إيقاف') : t('تجربة الدعاء')}
                </button>
            </div>
            <p className="deen-audio-src">
                {t2(
                    'التجربة بتشتغل من الملفات المحفوظة جوه التطبيق، فبتسمع نفس اللي هيشتغل بالظبط من غير نت.',
                    'The test plays the files stored inside the app, so you hear exactly what runs with no connection.',
                )}
            </p>
            <Note>
                {t('التذكير قبل الأذان بربع ساعة بصوت مسجّل، والأذان ثم دعاء الشيخ الشعراوي بعد الأذان. الصوت بيتشغّل والتطبيق مفتوح قدامك؛ ولو قفلت الشاشة أو قفلت التطبيق، المتصفح ممكن يوقف الصوت — الإشعار بيفضل ييجي لو الإشعارات مفعّلة.')}
            </Note>
        </Card>
    );
}
