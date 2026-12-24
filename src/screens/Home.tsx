import React from 'react';
import { Link } from '../shim';
import { Card, CardTitle, Bar } from '../components/ui';
import { ar, clockText, durationText, percentText } from '../lib/format';
import { FIVE, METHODS, PRAYER_NAMES, nextPrayer, prayerHours } from '../lib/prayer';
import { qiblaBearing } from '../lib/qibla';
import { settingsZone, useSettings } from '../lib/settings';
import { CITIES } from '../data/cities';
import { useNow } from '../lib/useNow';
import { todayKey, useKhatma, useTasbih, TOTAL_PAGES } from '../lib/store';
import { LEVELS } from '../data/quiz';
import { SITUATIONS } from '../data/situations';
import { t, t2 } from '../lib/i18n';
import PrayerAudioCard from '../components/PrayerAudioCard';
import KitProgress from '../components/KitProgress';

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

    return (
        <>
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

            {/* اسمه تحت كارت الأذكار وفوق كارت الصلاة، زي ما طلب. الاسم محفوظ في الإعدادات
                تحت المفتاح ownerName، وقيمته الافتراضية اسمه، فبيبان من أول فتح */}
            <p className="deen-credit">{settings.ownerName}</p>

            <Card className="deen-next">
                <p className="deen-next-label">{t('الصلاة القادمة')}</p>
                <div className="deen-next-row">
                    <p className="deen-next-name">{t(PRAYER_NAMES[next.key])}</p>
                    <p className="deen-next-time">{clockText(times[next.key])}</p>
                </div>
                <p className="deen-next-count">{t2('بعد', 'in')} {durationText(next.at.getTime() - now.getTime())}</p>
                <Bar value={next.progress} label={t('ما مضى من الوقت بين الصلاتين')} />
                <p className="deen-next-where">{settings.label} · {settings.cityId === 'current' ? t('بتوقيت جهازك') : t('بتوقيت المدينة')}</p>
            </Card>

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
                    <span className="deen-listen-entry-sub">{t('نسائم كتطبيق أندرويد ٢٫٢٫٠: ودجت المواقيت على الشاشة. أول فتح محتاج نت، وبعد كده بيشتغل على المحتوى اللي اتحمّل.')}</span>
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
