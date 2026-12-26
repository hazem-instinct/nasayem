import React, { Suspense, lazy, useEffect } from 'react';
import { countInstall } from './lib/installCount';
import { FileCard, Link, NavLink, Route, Routes } from './shim';
import { useLocation } from 'react-router-dom';
import { SettingsProvider, useSettings } from './lib/settings';
import { gregorianText, hijriText } from './lib/format';
import { setLang, t, isEnglish } from './lib/i18n';
import { useNow } from './lib/useNow';
import { skyAt } from './lib/sky';
import { APP_VERSION, useAppUpdate } from './lib/updates';
import { repairStorage } from './lib/repair';
import Home from './screens/Home';

/* The home screen is the only screen that has to be in the first download. Everything
   else arrives the moment he opens it, so opening the app does not carry the mushaf,
   the recitation player or the adhan engine. */
const Prayer = lazy(() => import('./screens/Prayer'));
const Wird = lazy(() => import('./screens/Wird'));
const ProphetDay = lazy(() => import('./screens/ProphetDay'));
const Qada = lazy(() => import('./screens/Qada'));
const Achievements = lazy(() => import('./screens/Achievements'));
const Radio = lazy(() => import('./screens/Radio'));
const Names = lazy(() => import('./screens/Names'));
const SahabaList = lazy(() => import('./screens/Sahaba'));
const SahabaRead = lazy(() => import('./screens/Sahaba').then((mod) => ({ default: mod.SahabaRead })));
const MawaizList = lazy(() => import('./screens/Mawaiz'));
const MawaizRead = lazy(() => import('./screens/Mawaiz').then((mod) => ({ default: mod.MawaizRead })));
const Qibla = lazy(() => import('./screens/Qibla'));
const Tasbih = lazy(() => import('./screens/Tasbih'));
const KhatmaReader = lazy(() => import('./screens/Mushaf').then((mod) => ({ default: mod.KhatmaReader })));
const Memorise = lazy(() => import('./screens/Memorise'));
const Quiz = lazy(() => import('./screens/Quiz'));
const MushafList = lazy(() => import('./screens/Mushaf').then((mod) => ({ default: mod.MushafList })));
const MushafRead = lazy(() => import('./screens/Mushaf').then((mod) => ({ default: mod.MushafRead })));
const Listen = lazy(() => import('./screens/Listen'));
const Adhkar = lazy(() => import('./screens/Adhkar'));
const DhikrFocus = lazy(() => import('./screens/DhikrFocus'));
const Duas = lazy(() => import('./screens/Duas'));
const Situations = lazy(() => import('./screens/Situations'));
const Ruqyah = lazy(() => import('./screens/Ruqyah'));
const Ask = lazy(() => import('./screens/Ask'));
const HadithList = lazy(() => import('./screens/Hadith').then((mod) => ({ default: mod.HadithList })));
const HadithRead = lazy(() => import('./screens/Hadith').then((mod) => ({ default: mod.HadithRead })));
const ProphetsList = lazy(() => import('./screens/Prophets').then((mod) => ({ default: mod.ProphetsList })));
const ProphetsSeries = lazy(() => import('./screens/Prophets').then((mod) => ({ default: mod.ProphetsSeries })));
const ProphetRead = lazy(() => import('./screens/Prophets').then((mod) => ({ default: mod.ProphetRead })));
const LibraryList = lazy(() => import('./screens/Library').then((mod) => ({ default: mod.LibraryList })));
const LibraryBook = lazy(() => import('./screens/Library').then((mod) => ({ default: mod.LibraryBook })));
const LibraryRead = lazy(() => import('./screens/Library').then((mod) => ({ default: mod.LibraryRead })));
const Categories = lazy(() => import('./screens/Categories'));
const HijriCalendar = lazy(() => import('./screens/Calendar').then((mod) => ({ default: mod.HijriCalendar })));
const GregorianCalendar = lazy(() => import('./screens/Calendar').then((mod) => ({ default: mod.GregorianCalendar })));
const SettingsScreen = lazy(() => import('./screens/Settings'));
import Onboarding from './screens/Onboarding';
import { prefetchMuyassar } from './lib/prefetch';
import { publishTodayTimes } from './lib/androidBridge';
import { startAutoOffline, watchConnection } from './lib/autoOffline';


/** The five places he asked for: home, the Quran, the ask chat, everything else as squares, and settings. */
const TABS = [
    { to: '/', label: 'الرئيسية', end: true, icon: 'home' },
    { to: '/quran', label: 'قرآن', icon: 'book' },
    { to: '/ask', label: 'اسأل', icon: 'ask' },
    { to: '/categories', label: 'تصنيفات', icon: 'grid' },
    { to: '/settings', label: 'إعدادات', icon: 'gear' },
];

/** The strip above the app, changing on its own. */
const DHIKR = ['لا إله إلا الله', 'اللهم صلّ على محمد', 'سبحان الله وبحمده', 'أستغفر الله وأتوب إليه', 'لا حول ولا قوة إلا بالله'];

/** A screen whose own code fails to arrive leaves an empty page: the shell and the footer with
 *  nothing between them, and the tabs look dead because every screen they open is missing too.
 *  This says what happened and offers a reload that skips the service worker's copy. */
/** A screen whose code is still on its way shows «بحمّل…». If it never arrives the page used to
 *  sit there for ever; now it reloads itself once (a fresh load asks the new service worker for
 *  the file), and after that offers a button instead of looping. */
function LoadGuard() {
    const [stuck, setStuck] = React.useState(false);
    React.useEffect(() => {
        const timer = window.setTimeout(() => setStuck(true), 8000);
        return () => window.clearTimeout(timer);
    }, []);
    React.useEffect(() => {
        if (!stuck) return;
        try {
            const last = Number(window.sessionStorage.getItem('nasayem-lazy-retry') || '0');
            if (Date.now() - last > 30000) {
                window.sessionStorage.setItem('nasayem-lazy-retry', String(Date.now()));
                window.location.reload();
            }
        } catch {
            /* no storage: the button below is the way out */
        }
    }, [stuck]);
    return (
        <div className="deen-loading is-stuck" role="status">
            <p className="deen-loading-text">{t('بحمّل…')}</p>
            {stuck && (
                <button type="button" className="deen-button" onClick={() => window.location.reload()}>
                    {t('حاول تاني')}
                </button>
            )}
        </div>
    );
}

class ScreenBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean; reason: string }> {
    state = { failed: false, reason: '' };
    static getDerivedStateFromError(error: unknown) {
        return { failed: true, reason: String((error as Error)?.message ?? error).slice(0, 160) };
    }
    componentDidCatch(error: unknown) {
        /* what actually broke, so a report from a phone can name it instead of guessing */
        try {
            console.error('nasayem screen failed', error);
        } catch {
            /* nothing to log to */
        }
    }
    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <div className="deen-screen-fail" role="alert">
                <p className="deen-screen-fail-title">{t('القسم ده ما فتحش')}</p>
                <p className="deen-screen-fail-sub">
                    {t('غالبًا النت قطع وهو بينزل. جرّب تاني، ولو فضل كده اقفل التطبيق وافتحه من جديد.')}
                </p>
                <p className="deen-screen-fail-sub" dir="ltr" style={{ opacity: 0.6, fontSize: 12 }}>
                    {`${APP_VERSION} · ${this.state.reason || 'unknown'}`}
                </p>
                <button
                    type="button"
                    className="deen-button"
                    onClick={() => {
                        window.location.replace(`${window.location.pathname}?fresh=${Date.now()}${window.location.hash}`);
                    }}
                >
                    {t('حاول تاني')}
                </button>
            </div>
        );
    }
}

function TabIcon({ name }: { name: string }) {
    if (name === 'home') {
        return (
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
                <path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
        );
    }
    if (name === 'ask') {
        return (
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
                <path d="M12 4.5a6 6 0 0 0-4.2 10.3L6 20l4-1.4a6 6 0 1 0 2-14.1z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="M10.1 10.2a1.9 1.9 0 1 1 2.5 1.8c-.5.2-.8.6-.8 1.1v.3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                <path d="M11.75 15.5h.02" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
        );
    }
    if (name === 'book') {
        return (
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
                <path d="M5 4.5h6.2c1 0 1.8.8 1.8 1.8V20H6.8A1.8 1.8 0 0 1 5 18.2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                <path d="M19 4.5h-6.2c-1 0-1.8.8-1.8 1.8V20h6.2A1.8 1.8 0 0 0 19 18.2z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
        );
    }
    if (name === 'grid') {
        return (
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
                <rect x="4" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <rect x="13" y="4" width="7" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <rect x="4" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
                <rect x="13" y="13" width="7" height="7" rx="2" fill="none" stroke="currentColor" strokeWidth="1.7" />
            </svg>
        );
    }
    return (
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
            <path
                d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
            />
        </svg>
    );
}

/** The adhan engine is not needed to draw the first screen, so it loads after it. */
const PrayerAudioEngine = lazy(async () => {
    const mod = await import('./lib/prayerAudio');
    return {
        default: function Engine() {
            mod.usePrayerAudioEngine();
            return null;
        },
    };
});

function Shell() {
    const now = useNow(60000);
    const location = useLocation();
    const update = useAppUpdate();
    const { settings } = useSettings();
    const [onboarded, setOnboarded] = React.useState<boolean>(() => {
        try {
            return window.localStorage.getItem('deen.onboarded.v1') === 'true';
        } catch {
            return true;
        }
    });
    const [dhikrIndex, setDhikrIndex] = React.useState(0);
    React.useEffect(() => {
        /* the first download runs by itself, and carries on where it stopped on the next open */
        startAutoOffline();
        window.addEventListener('online', startAutoOffline);
        /* the big books wait for Wi-Fi: pick the download back up the moment it arrives */
        watchConnection(startAutoOffline);
        prefetchMuyassar();
        return () => window.removeEventListener('online', startAutoOffline);
    }, []);

    /* every open, and every time the city or the calculation changes: hand the day's times to the
       Android wrapper so its widget can draw them */
    React.useEffect(() => {
        publishTodayTimes(now, settings);
    }, [now, settings]);

    React.useEffect(() => {
        const timer = window.setInterval(() => setDhikrIndex((value) => (value + 1) % DHIKR.length), 9000);
        return () => window.clearInterval(timer);
    }, []);
    const lang = settings.lang;
    const dir = lang === 'ar' ? 'rtl' : 'ltr';

    // the whole tree reads the language from here, so every t() call in this render is
    // already in the chosen language
    setLang(lang);

    /* السما بتتغير مع الوقت الحقيقي: فجر، نهار، مغرب، ليل — من مواقيتنا المحسوبة.
       now بيتحدّث كل دقيقة، فالحالة بتتقلب لوحدها أول ما يدخل وقت صلاة. */
    const sky = skyAt(now, settings, settings.method, settings.asr, settings.tz);

    /* عدّاد «عدد الناس»: مرة واحدة من كل جهاز، بعد ما الشاشة تظهر، وفي الخلفية.
       لو الخدمة وقعت مفيش أي أثر على المستخدم. */
    useEffect(() => {
        const timer = window.setTimeout(() => {
            void countInstall();
        }, 2500);
        return () => window.clearTimeout(timer);
    }, []);

    useEffect(() => {
        document.documentElement.lang = lang;
        document.documentElement.dir = dir;
        document.documentElement.setAttribute('data-theme', settings.theme);
        document.documentElement.setAttribute('data-sky', sky);
        const theme = document.querySelector('meta[name="theme-color"]');
        if (theme) theme.setAttribute('content', settings.theme === 'light' ? '#2f6b5e' : settings.theme === 'night' ? '#070d1b' : '#0f1412');
    }, [lang, dir, settings.theme, sky]);

    if (!onboarded) {
        return (
            <FileCard lang={lang} dir={dir}>
                <div className={`deen-shell is-${settings.theme}${location.pathname === '/' ? ' is-home' : ''}`} data-theme={settings.theme}>
                    <Onboarding onDone={() => setOnboarded(true)} />
                </div>
            </FileCard>
        );
    }

    return (
        <FileCard lang={lang} dir={dir}>
            <div className={`deen-shell is-${settings.theme}${location.pathname === '/' ? ' is-home' : ''}`} data-theme={settings.theme}>
                <p className="deen-dhikr-strip" aria-live="off">
                    {t(DHIKR[dhikrIndex])}
                </p>
                <header className="deen-head">
                    <div className="deen-brand">
                        <span className="deen-mark" aria-hidden="true">
                            <svg viewBox="0 0 100 100" width="21" height="21" focusable="false">
                                <path
                                    d="M29 79 L29 53 C29 39 39 30 50 22 C61 30 71 39 71 53 L71 79 Z"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeOpacity="0.62"
                                    strokeWidth="4.6"
                                    strokeLinejoin="round"
                                />
                                <path d="M38 51 C43 47 48 47 53 51" fill="none" stroke="currentColor" strokeWidth="6.4" strokeLinecap="round" />
                                <path d="M38 63 C44 58 50 58 56 63" fill="none" stroke="currentColor" strokeWidth="6.4" strokeLinecap="round" />
                            </svg>
                        </span>
                        <p className="deen-name">نسائم</p>
                    </div>
                    <Link to="/calendar/hijri" className="deen-date deen-date-link">{hijriText(now)}</Link>
                    <Link to="/calendar/gregorian" className="deen-date deen-date-2 deen-date-link">{gregorianText(now)}</Link>
                </header>

                <main className="deen-main">
                    <Suspense fallback={null}>
                        <PrayerAudioEngine />
                    </Suspense>
                    <ScreenBoundary key={location.pathname}>
                    <Suspense fallback={<LoadGuard />}>
                        <Routes>
                            <Route path="/" element={<Home />} />
                            <Route path="/salah" element={<Prayer />} />
                            <Route path="/ask" element={<Ask />} />
                            <Route path="/qibla" element={<Qibla />} />
                            <Route path="/tasbih" element={<Tasbih />} />
                            <Route path="/quran" element={<MushafList />} />
                            <Route path="/khatma" element={<KhatmaReader />} />
                            <Route path="/quran/mushaf" element={<MushafList />} />
                            <Route path="/quran/mushaf/read" element={<MushafRead />} />
                            <Route path="/quran/listen" element={<Listen />} />
                            <Route path="/quran/hifz" element={<Memorise />} />
                            <Route path="/quran/quiz" element={<Quiz />} />
                            <Route path="/wird" element={<Wird />} />
                            <Route path="/prophet-day" element={<ProphetDay />} />
                            <Route path="/qada" element={<Qada />} />
                        <Route path="/achievements" element={<Achievements />} />
                        <Route path="/radio" element={<Radio />} />
                        <Route path="/names" element={<Names />} />
                            <Route path="/hadith" element={<HadithList />} />
                            <Route path="/hadith/:id" element={<HadithRead />} />
                            <Route path="/adhkar" element={<Adhkar />} />
                            <Route path="/adhkar/focus/:kind" element={<DhikrFocus />} />
                            <Route path="/adhkar/situations" element={<Situations />} />
                            <Route path="/adhkar/ruqyah" element={<Ruqyah />} />
                            <Route path="/adhkar/duas" element={<Duas />} />
                            <Route path="/prophets" element={<ProphetsList />} />
                            <Route path="/prophets/series" element={<ProphetsSeries />} />
                            <Route path="/prophets/:id" element={<ProphetRead />} />
                            <Route path="/sahaba" element={<SahabaList />} />
                            <Route path="/sahaba/:id" element={<SahabaRead />} />
                            <Route path="/mawaiz" element={<MawaizList />} />
                            <Route path="/mawaiz/:id" element={<MawaizRead />} />
                            <Route path="/library" element={<LibraryList />} />
                            <Route path="/library/:id" element={<LibraryBook />} />
                            <Route path="/library/:id/:surah" element={<LibraryRead />} />
                            <Route path="/categories" element={<Categories />} />
                            <Route path="/calendar/hijri" element={<HijriCalendar />} />
                            <Route path="/calendar/gregorian" element={<GregorianCalendar />} />
                            <Route path="/settings" element={<SettingsScreen />} />
                        </Routes>
                    </Suspense>
                    </ScreenBoundary>
                </main>

                <nav className="deen-bottomnav" aria-label={t('أقسام التطبيق')}>
                    {TABS.map((tab) => (
                        <NavLink key={tab.to} to={tab.to} end={tab.end} className="deen-bottomnav-item">
                            <TabIcon name={tab.icon} />
                            <span>{t(tab.label)}</span>
                        </NavLink>
                    ))}
                </nav>

                {update.ready ? (
                    <div className="deen-update" role="status">
                        <span className="deen-update-text">{t('في تحديث جديد')}</span>
                        <button type="button" className="deen-update-btn" onClick={update.reload}>
                            {t('تحديث')}
                        </button>
                    </div>
                ) : null}

                <footer className="deen-foot">
                    <p>{t('المواعيد تُحسب على جهازك من إحداثيات موقعك، فطابقها مع مسجدك.')}</p>
                    <p>{t('القبلة اتجاه حسابي من موقعك إلى الكعبة.')}</p>
                    <p>{t('التحفيظ: تسمع وتقارن، والتصحيح بيقارن الكلمات اللي اتعرّف عليها من كلامك، مش التجويد ولا المخارج.')}</p>
                    <p className="deen-version">{isEnglish() ? `Version ${APP_VERSION}` : `النسخة ${APP_VERSION}`}</p>
                </footer>
            </div>
        </FileCard>
    );
}

function AppInner() {
    return (
        <SettingsProvider>
            <Shell />
        </SettingsProvider>
    );
}

/** Last line of defence: if a screen throws while drawing, say so in Arabic and offer the way
 *  back, instead of leaving an empty page. The khatma, the bookmark and the tasbih are not
 *  touched: only the settings that failed to read are cleared. */
class BootBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean; retried: boolean; reason: string }> {
    state = { failed: false, retried: false, reason: '' };
    static getDerivedStateFromError(error: unknown) {
        return { failed: true, reason: String((error as Error)?.message ?? error).slice(0, 160) };
    }
    componentDidCatch(error: unknown) {
        try {
            console.error('nasayem boot failed', error);
        } catch {
            /* nothing to log to */
        }
        /* A crash is usually a stored value with a shape this build cannot read. Repair it and
           draw again once; the message is only for a crash that survives that. */
        if (this.state.retried) return;
        try {
            repairStorage();
        } catch {
            /* nothing else to do */
        }
        this.setState({ failed: false, retried: true });
    }
    render() {
        if (!this.state.failed) return this.props.children;
        const clear = () => {
            try {
                repairStorage();
            } catch {
                /* nothing else to do */
            }
            location.replace(location.pathname + '?fresh=' + Date.now());
        };
        return (
            <div className="deen-boot-fail" dir="rtl">
                <h1>{'التطبيق ما فتحش'}</h1>
                <p dir="ltr" style={{ opacity: 0.6, fontSize: 12 }}>
                    {`${APP_VERSION} · ${this.state.reason || 'unknown'}`}
                </p>
                <p>{'في حاجة في البيانات المحفوظة على تليفونك من نسخة قديمة. الزرار بيصلّحها من غير ما يمسح الختمة ولا التسبيح ولا العلامة.'}</p>
                <button type="button" onClick={clear}>
                    {'صلّح وحاول تاني'}
                </button>
            </div>
        );
    }
}

export function App() {
    return (
        <BootBoundary>
            <AppInner />
        </BootBoundary>
    );
}
