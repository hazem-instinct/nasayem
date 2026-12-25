const PRAYER_ICON_STROKE = 1.6;

function PrayerIcon({ which }: { which: PrayerKey }) {
    if (which === 'fajr') {
        return (
            <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
                <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" strokeWidth={PRAYER_ICON_STROKE} strokeLinejoin="round" />
                <circle cx="18.6" cy="5.6" r="1" fill="currentColor" />
            </svg>
        );
    }
    if (which === 'dhuhr') {
        return (
            <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
                <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth={PRAYER_ICON_STROKE} />
                <path d="M12 4.6v1.8M12 17.6v1.8M4.6 12h1.8M17.6 12h1.8M6.8 6.8l1.3 1.3M15.9 15.9l1.3 1.3M17.2 6.8l-1.3 1.3M8.1 15.9l-1.3 1.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
        );
    }
    if (which === 'asr') {
        return (
            <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
                <circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
                <path d="M12 2.4v3.2M12 18.4v3.2M2.4 12h3.2M18.4 12h3.2M5.2 5.2l2.3 2.3M16.5 16.5l2.3 2.3M18.8 5.2l-2.3 2.3M7.5 16.5l-2.3 2.3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
        );
    }
    if (which === 'maghrib') {
        return (
            <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
                <path d="M7.6 16.4a4.4 4.4 0 0 1 8.8 0" fill="none" stroke="currentColor" strokeWidth={PRAYER_ICON_STROKE} strokeLinecap="round" />
                <path d="M12 5.4v2.6M6.4 8.2l1.6 1.9M17.6 8.2l-1.6 1.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M2.8 16.4h18.4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
        );
    }
    return (
        <svg viewBox="0 0 24 24" width="18" height="18" focusable="false">
            <circle cx="11.6" cy="12.6" r="6.2" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth={PRAYER_ICON_STROKE} />
            <circle cx="9.4" cy="10.6" r="1.5" fill="currentColor" opacity="0.42" />
            <circle cx="13.2" cy="14.6" r="1" fill="currentColor" opacity="0.32" />
            <path d="M17.6 5.4l.7 1.5 1.5.7-1.5.7-.7 1.5-.7-1.5-1.5-.7 1.5-.7z" fill="currentColor" opacity="0.85" />
        </svg>
    );
}

import React from 'react';
import { Link } from '../shim';
import { Card, CardTitle, Bar } from '../components/ui';
import { ar, clockText, durationText, gregorianText, hijriText, percentText } from '../lib/format';
import { FIVE, METHODS, PRAYER_NAMES, nextPrayer, prayerHours, type PrayerKey } from '../lib/prayer';
import { qiblaBearing } from '../lib/qibla';
import { settingsZone, useSettings } from '../lib/settings';
import { useTemperature } from '../lib/weather';
import { useWird } from '../lib/wird';
import { CITIES } from '../data/cities';
import { useNow } from '../lib/useNow';
import { skyAt } from '../lib/sky';
import { todayKey, useKhatma, useTasbih, TOTAL_PAGES } from '../lib/store';
import { LEVELS } from '../data/quiz';
import { SITUATIONS } from '../data/situations';
import { t, t2 } from '../lib/i18n';
import PrayerAudioCard from '../components/PrayerAudioCard';
import KitProgress from '../components/KitProgress';

/** أيقونة المسجد اللي جوه دايرة العدّاد: قبة ومنارتين، رسمناها هنا. */
function MosqueIcon() {
    return (
        <svg viewBox="0 0 24 24" width="21" height="21" focusable="false" aria-hidden="true">
            <path d="M12 3.2c1.6 1.7 2.5 3 2.5 4.2H9.5c0-1.2.9-2.5 2.5-4.2z" fill="currentColor" opacity="0.85" />
            <path d="M6.5 20.2v-8.5c0-2.5 2.5-4.5 5.5-4.5s5.5 2 5.5 4.5v8.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M3.7 20.2v-6.3c0-1.2.8-2.2 1.9-2.5M20.3 20.2v-6.3c0-1.2-.8-2.2-1.9-2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M10.3 20.2v-3.1a1.7 1.7 0 0 1 3.4 0v3.1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            <path d="M2.6 20.7h18.8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
    );
}

export default function Home() {
    const now = useNow();
    const { settings, update } = useSettings();
    const tz = settingsZone(settings);
    const times = prayerHours(now, settings, settings.method, settings.asr, tz);
    const next = nextPrayer(now, settings, settings.method, settings.asr, tz);
    const tasbih = useTasbih();
    const khatma = useKhatma();
    const khatmaPages = Math.min(TOTAL_PAGES, Math.max(0, khatma.value.pages));
    const daily = Math.max(1, khatma.value.daily || 20);
    const todayPages = khatma.value.day === todayKey() ? khatma.value.todayPages : 0;
    const todayLeft = Math.max(0, daily - todayPages);
    const nextPage = Math.min(TOTAL_PAGES, khatmaPages + 1);
    const khatmaStarted = khatmaPages > 0 || todayPages > 0;
    const openTodayPage = () => {
        try {
            window.sessionStorage.setItem('deen-open-page', String(nextPage));
        } catch {
            /* the reader falls back to the last verse it knows */
        }
    };
    const bearing = Math.round(qiblaBearing(settings.lat, settings.lon));

    /* الساعة الرقمية والعدّاد: بيتحدّثوا كل ثانية من useNow */
    const pad2 = (value: number) => String(value).padStart(2, '0');
    const clockSeconds = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
    const leftMs = Math.max(0, next.at.getTime() - now.getTime());
    /* بنقرّب لفوق: الساعة اللي فوق بتقص الثانية الكسرية، فالعدّاد لازم يكمّل لنفس اللحظة بالظبط */
    const leftTotal = Math.ceil(leftMs / 1000);
    const leftHours = Math.floor(leftTotal / 3600);
    const leftMinutes = Math.floor(leftTotal / 60) % 60;
    const leftSeconds = leftTotal % 60;
    const ringText = `${pad2(leftHours)}:${pad2(leftMinutes)}:${pad2(leftSeconds)}`;
    const ringRadius = 44;
    const ringLength = 2 * Math.PI * ringRadius;
    const ringOffset = ringLength * (1 - Math.min(1, Math.max(0, next.progress)));

    /* الثلث الأخير من الليل: من العشاء لحد فجر بكرة */
    const tomorrowHours = prayerHours(new Date(now.getTime() + 86_400_000), settings, settings.method, settings.asr, tz);
    const nightStart = times.isha;
    const nightEnd = 24 + tomorrowHours.fajr;
    const lastThird = nightStart + ((nightEnd - nightStart) * 2) / 3;
    const lastThirdText = clockText(((lastThird % 24) + 24) % 24);

    /* السما اللي فوق الصفحة بتتبع الوقت الحقيقي: فجر، نهار، مغرب، ليل */
    const sky = skyAt(now, settings, settings.method, settings.asr, settings.tz);
    const temperature = useTemperature(settings.lat, settings.lon);
    const wird = useWird();

    return (
        <>
            {/* السما بقت جوه الكارت نفسه: نجوم وقمر بالليل، وشمس بالنهار، والتاريخ والمكان
                والحرارة تحت الساعة، بمحتوى تطبيقنا. */}
            <div className="deen-sky-hero" data-sky={sky}>
                {sky === 'day' || sky === 'sunset' ? (
                    <span className="deen-sky-sun" aria-hidden="true" />
                ) : (
                    <span className="deen-sky-moon" aria-hidden="true" />
                )}
                <div className="deen-hero-body">
                    <h1 className="deen-night-title">{t('نسائم')}</h1>
                    <p className="deen-night-sub">{t('مواقيت الصلاة والقرآن والقبلة')}</p>
                    <div className="deen-night-clock">
                        <span className="deen-night-time">{ar(clockSeconds)}</span>
                    </div>
                    <Link to="/calendar/hijri" className="deen-hero-date">
                        {hijriText(now)} · {gregorianText(now)}
                    </Link>
                    <p className="deen-hero-meta">
                        <span className="deen-hero-place">
                            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
                                <path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 1 0-13 0C5.5 15 12 21 12 21z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                                <circle cx="12" cy="10" r="2.4" fill="currentColor" />
                            </svg>
                            {settings.label}
                        </span>
                        {temperature !== null ? <span className="deen-hero-temp">{ar(Math.round(temperature))}°</span> : null}
                    </p>
                </div>
            </div>
            {/* أول فتح: حالة تنزيل المحتوى وسطر الواي فاي لازم يبانوا على الرئيسية */}
            <KitProgress />
            {/* مدخل الأذكار: حازم طلبه ١:٠٠م — «أذكار لكل حاجة وكل الأدعية» */}
            <Link to="/adhkar/situations" className="deen-listen-entry deen-adhkar-entry">
                <span className="deen-listen-entry-text">
                    <span className="deen-listen-entry-title">{t('أذكار المواقف')}</span>
                    <span className="deen-listen-entry-sub">
                        {t2(`قايم، قاعد، بلبس، قبل النوم، بعد ما أصحى… ${ar(SITUATIONS.length)} موقفًا من حصن المسلم`, `${SITUATIONS.length} situations from Hisn al-Muslim`)}
                    </span>
                </span>
                <span className="deen-listen-entry-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
                        <path d="M12 3.6c-2.2-1.1-4.6-1.5-7.2-1.4v14.6c2.6-.1 5 .3 7.2 1.4 2.2-1.1 4.6-1.5 7.2-1.4V2.2c-2.6-.1-5 .3-7.2 1.4z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                        <path d="M12 3.6v14.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
                    </svg>
                </span>
            </Link>

            <Card className="deen-next is-gold">
                <p className="deen-next-label">{t('الصلاة القادمة')}</p>
                <div className="deen-next-ring-wrap">
                    <div>
                        <p className="deen-next-name">{t(PRAYER_NAMES[next.key])}</p>
                        <p className="deen-next-time">{clockText(times[next.key])}</p>
                    </div>
                    <div className="deen-next-ring">
                        <svg viewBox="0 0 108 108" aria-hidden="true">
                            <circle cx="54" cy="54" r={ringRadius} fill="none" stroke="rgba(217,180,95,0.18)" strokeWidth="6" />
                            <circle
                                cx="54"
                                cy="54"
                                r={ringRadius}
                                fill="none"
                                stroke="url(#deen-ring-gold)"
                                strokeWidth="6"
                                strokeLinecap="round"
                                strokeDasharray={ringLength}
                                strokeDashoffset={ringOffset}
                            />
                            <defs>
                                <linearGradient id="deen-ring-gold" x1="0" y1="0" x2="1" y2="1">
                                    <stop offset="0%" stopColor="#b8913f" />
                                    <stop offset="100%" stopColor="#f0d79a" />
                                </linearGradient>
                            </defs>
                        </svg>
                        <span className="deen-next-ring-inner">
                            <MosqueIcon />
                            <span className="deen-next-ring-text">{ar(ringText)}</span>
                        </span>
                    </div>
                </div>
                <p className="deen-next-count">{t2('بعد', 'in')} {durationText(leftMs)}</p>
                <div className="deen-prayer-row">
                    {FIVE.map((key) => (
                        <div key={key} className={`deen-prayer-cell ${key === next.key ? 'is-next' : ''}`}>
                            <span className="deen-prayer-icon" aria-hidden="true">
                                <PrayerIcon which={key} />
                            </span>
                            <span>{t(PRAYER_NAMES[key])}</span>
                            <span className="deen-prayer-time">{clockText(times[key])}</span>
                        </div>
                    ))}
                </div>
                <p className="deen-last-third">{t('الثلث الأخير من الليل')} · {lastThirdText}</p>
                <p className="deen-next-where">{settings.label} · {settings.cityId === 'current' ? t('بتوقيت جهازك') : t('بتوقيت المدينة')}</p>
            </Card>

            {temperature !== null ? (
                <p className="deen-weather-credit">{t2('حرارة الجو من Open-Meteo', 'Temperature from Open-Meteo')}</p>
            ) : null}

            <Link to="/wird" className="deen-listen-entry deen-wird-entry">
                <span className="deen-listen-entry-text">
                    <span className="deen-listen-entry-title">{t('ورد اليوم')} · {t(wird.wird.title)}</span>
                    <span className="deen-listen-entry-sub">
                        {wird.done
                            ? t('خلصته النهاردة ✓')
                            : t2(`${ar(Math.min(wird.count, wird.wird.target))} من ${ar(wird.wird.target)} ${t(wird.wird.unit)}`, `${Math.min(wird.count, wird.wird.target)} of ${wird.wird.target}`)}
                    </span>
                </span>
                <span className="deen-listen-entry-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
                        <circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
                        <path d="M12 7.6v4.8l3.2 1.9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                    </svg>
                </span>
            </Link>

            <Card className="deen-today">
                <p className="deen-next-label">{t('ورد النهاردة')}</p>
                <p className="deen-today-main">
                    {khatmaStarted
                        ? todayLeft === 0
                            ? t('خلصت ورد النهاردة ✓')
                            : `${ar(todayLeft)} ${t2('صفحة عليك', 'pages left')}`
                        : t('لسه ما بدأتش الختمة')}
                </p>
                <p className="deen-next-count">
                    {khatmaStarted
                        ? t2(`قريت ${ar(todayPages)} من ${ar(daily)} صفحة · تبدأ من صفحة ${ar(nextPage)}`, `Read ${ar(todayPages)} of ${ar(daily)} pages · next is page ${ar(nextPage)}`)
                        : t('اختار وردك وأنا أحسب لك كل يوم')}
                </p>
                <Link
                    to={khatmaStarted ? '/quran/mushaf/read' : '/quran'}
                    className="deen-today-go"
                    onClick={khatmaStarted ? openTodayPage : undefined}
                >
                    {khatmaStarted ? t('افتح صفحة النهاردة') : t('اضبط الورد')}
                </Link>
            </Card>

            <Link to="/quran/listen" className="deen-listen-entry">
                <span className="deen-listen-entry-text">
                    <span className="deen-listen-entry-title">{t('الاستماع للقرآن')}</span>
                    <span className="deen-listen-entry-sub">{t('اختر الشيخ والسورة')}</span>
                </span>
                <span className="deen-listen-entry-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
                        <path d="M8 5.5v13l11-6.5-11-6.5z" fill="currentColor" />
                    </svg>
                </span>
            </Link>

            <Link to="/prophets" className="deen-listen-entry">
                <span className="deen-listen-entry-text">
                    <span className="deen-listen-entry-title">{t('قصص الأنبياء')}</span>
                    <span className="deen-listen-entry-sub">{t('٢٥ نبيًّا · والصوت بينزل على تليفونك')}</span>
                </span>
                <span className="deen-listen-entry-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
                        <path d="M4.5 5.2A2.2 2.2 0 0 1 6.7 3H11v15H6.7a2.2 2.2 0 0 0-2.2 2.2V5.2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                        <path d="M19.5 5.2A2.2 2.2 0 0 0 17.3 3H13v15h4.3a2.2 2.2 0 0 1 2.2 2.2V5.2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                    </svg>
                </span>
            </Link>

            <a href="./download/nasayem.apk" className="deen-listen-entry deen-app-download" download>
                <span className="deen-listen-entry-text">
                    <span className="deen-listen-entry-title">{t('نزّل التطبيق')}</span>
                    <span className="deen-listen-entry-sub">{t('نسائم كتطبيق أندرويد ٢٫٣٫٠: ودجت المواقيت على الشاشة. أول فتح محتاج نت، وبعد كده بيشتغل على المحتوى اللي اتحمّل.')}</span>
                </span>
                <span className="deen-listen-entry-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="20" height="20" focusable="false">
                        <path d="M12 4v10.5M12 14.5 8 10.5M12 14.5l4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M5 18.5h14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                </span>
            </a>

            <Card>
                <CardTitle hint={t('اليوم')}>{t('مواعيد الصلاة')}</CardTitle>
                <ul className="deen-times">
                    {FIVE.map((key) => (
                        <li key={key} className={key === next.key ? 'is-next' : ''}>
                            <span className="deen-time-name">{t(PRAYER_NAMES[key])}</span>
                            <span className="deen-time-value">{clockText(times[key])}</span>
                        </li>
                    ))}
                </ul>
            </Card>


            {/* حازم طلب المدينة والطريقة ووقت العصر والقبلة على الرئيسية، مش مدفونين في الإعدادات:
                نفس الإعدادات المحفوظة، بتتغير من هنا على طول */}
            <Card className="deen-quick">
                <p className="deen-next-label">{t('المكان والحساب')}</p>
                <div className="deen-quick-row">
                    <span className="deen-quick-key">{t('المدينة')}</span>
                    <select
                        className="deen-quick-select"
                        aria-label={t('المدينة')}
                        value={settings.cityId}
                        onChange={(event) => {
                            const city = CITIES.find((item) => item.id === event.target.value);
                            if (city) update({ cityId: city.id, lat: city.lat, lon: city.lon, label: city.name, tz: city.tz });
                        }}
                    >
                        {settings.cityId === 'current' ? <option value="current">{settings.label}</option> : null}
                        {CITIES.map((city) => (
                            <option key={city.id} value={city.id}>
                                {city.name}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="deen-quick-row">
                    <span className="deen-quick-key">{t('طريقة الحساب')}</span>
                    <select
                        className="deen-quick-select"
                        aria-label={t('طريقة الحساب')}
                        value={settings.method}
                        onChange={(event) => update({ method: event.target.value })}
                    >
                        {METHODS.map((method) => (
                            <option key={method.id} value={method.id}>
                                {method.label}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="deen-quick-row">
                    <span className="deen-quick-key">{t('وقت العصر')}</span>
                    <select
                        className="deen-quick-select"
                        aria-label={t('وقت العصر')}
                        value={String(settings.asr)}
                        onChange={(event) => update({ asr: Number(event.target.value) })}
                    >
                        <option value="1">{t('الشافعي: ظل المثل')}</option>
                        <option value="2">{t('الحنفي: ظل المثلين')}</option>
                    </select>
                </div>
                <Link to="/qibla" className="deen-quick-row deen-quick-link">
                    <span className="deen-quick-key">{t('اتجاه القبلة')}</span>
                    <span className="deen-quick-val">{ar(bearing)}° {t2('من الشمال', 'from north')}</span>
                </Link>
            </Card>

            <PrayerAudioCard />
        </>
    );
}
