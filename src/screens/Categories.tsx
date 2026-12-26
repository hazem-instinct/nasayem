import React from 'react';
import { Link } from '../shim';
import { t } from '../lib/i18n';

type Tile = { to: string; name: string; hint: string; icon: string };

/** Simple line icons drawn inline, so they look the same on every phone. */
function TileIcon({ name }: { name: string }) {
    const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
    const shapes: Record<string, React.ReactNode> = {
        salah: (
            <>
                <path d="M5 20h14" {...common} />
                <path d="M7 20v-6a5 5 0 0 1 10 0v6" {...common} />
                <path d="M12 4c1.4 1.2 1.4 2.6 0 3.8-1.4-1.2-1.4-2.6 0-3.8z" {...common} />
            </>
        ),
        tasbih: (
            <>
                <circle cx="12" cy="9" r="4.2" {...common} />
                <path d="M12 13.2V20" {...common} />
                <path d="M9 20h6" {...common} />
            </>
        ),
        sahaba: (
            <>
                <path d="M4 19h16" {...common} />
                <path d="M6.5 19v-5.2c0-3 2.4-5.3 5.5-5.3s5.5 2.3 5.5 5.3V19" {...common} />
                <path d="M12 8.5V5" {...common} />
                <path d="M9.8 5h4.4" {...common} />
            </>
        ),
        prophets: (
            <>
                <path d="M5 5.5h6a2 2 0 0 1 2 2V19H7a2 2 0 0 1-2-2z" {...common} />
                <path d="M19 5.5h-6v13.5h6z" {...common} />
            </>
        ),
        hadith: (
            <>
                <path d="M6 4.5h12v15H6z" {...common} />
                <path d="M9 8h6M9 11.5h6M9 15h4" {...common} />
            </>
        ),
        ask: (
            <>
                <path d="M12 4.5a6 6 0 0 0-4.2 10.3L6 20l4-1.4a6 6 0 1 0 2-14.1z" {...common} />
                <path d="M10 10.2a2 2 0 1 1 2.6 1.9c-.6.2-.9.7-.9 1.3v.3" {...common} />
                <path d="M11.7 15.6h.02" {...common} />
            </>
        ),
        library: (
            <>
                <path d="M5 6h3v14H5zM10 6h3v14h-3z" {...common} />
                <path d="M15.5 6.6l3 13.2" {...common} />
            </>
        ),
        qibla: (
            <>
                <circle cx="12" cy="12" r="7.5" {...common} />
                <path d="M9.5 14.5l2-5 3 2-5 3z" {...common} />
            </>
        ),
        adhkar: (
            <>
                <circle cx="12" cy="12" r="4" {...common} />
                <path d="M12 3v2.4M12 18.6V21M4.5 12H3M21 12h-1.5M6.4 6.4 5.2 5.2M18.8 18.8l-1.2-1.2M17.6 6.4l1.2-1.2M5.2 18.8l1.2-1.2" {...common} />
            </>
        ),
        duas: (
            <>
                <path d="M8 20c-1.6-1.6-2.4-3.6-2.4-6 0-2.6.8-4.6 2.4-6" {...common} />
                <path d="M16 20c1.6-1.6 2.4-3.6 2.4-6 0-2.6-.8-4.6-2.4-6" {...common} />
                <path d="M12 4v9" {...common} />
            </>
        ),
        listen: (
            <>
                <path d="M6 14v-2a6 6 0 0 1 12 0v2" {...common} />
                <path d="M6 14h2.5v5H7a1 1 0 0 1-1-1zM18 14h-2.5v5H17a1 1 0 0 0 1-1z" {...common} />
            </>
        ),
        hifz: (
            <>
                <rect x="9" y="4" width="6" height="10" rx="3" {...common} />
                <path d="M6 11a6 6 0 0 0 12 0M12 17v3" {...common} />
            </>
        ),
        quiz: (
            <>
                <circle cx="12" cy="12" r="7.5" {...common} />
                <path d="M9.8 9.6a2.3 2.3 0 1 1 3.4 2c-.8.5-1.2 1-1.2 1.9" {...common} />
                <path d="M12 16.6h.01" {...common} />
            </>
        ),
        qada: (
            <>
                <rect x="5.5" y="4" width="13" height="16" rx="2.2" {...common} />
                <path d="M8.4 7.6h7.2" {...common} />
                <path d="M8.6 12h.02M11.8 12h.02M15 12h.02M8.6 15.4h.02M11.8 15.4h.02M15 15.4h.02" {...common} />
            </>
        ),
        sirah: (
            <>
                <path d="M15.6 4.6a5.6 5.6 0 1 0 3.2 10.2 6.4 6.4 0 0 1-3.2-10.2z" {...common} />
                <path d="M6.4 18.6l.9-1.9 1.9-.9-1.9-.9-.9-1.9-.9 1.9-1.9.9 1.9.9z" {...common} />
            </>
        ),
        wird: (
            <>
                <circle cx="12" cy="5.6" r="1.7" {...common} />
                <circle cx="17.4" cy="8.4" r="1.7" {...common} />
                <circle cx="17.4" cy="14.2" r="1.7" {...common} />
                <circle cx="12" cy="17.2" r="1.7" {...common} />
                <circle cx="6.6" cy="14.2" r="1.7" {...common} />
                <circle cx="6.6" cy="8.4" r="1.7" {...common} />
            </>
        ),
        ach: (
            <>
                <path d="M8 4.6h8v3.2a4 4 0 0 1-8 0z" {...common} />
                <path d="M8 5.4H5.6v1.4A3.4 3.4 0 0 0 9 10.2M16 5.4h2.4v1.4a3.4 3.4 0 0 1-3.4 3.4" {...common} />
                <path d="M12 11.8v3.6M8.6 19.4h6.8M10 15.4h4v4h-4z" {...common} />
            </>
        ),
        radio: (
            <>
                <circle cx="12" cy="12" r="2.2" {...common} />
                <path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 15.8a5.4 5.4 0 0 0 0-7.6" {...common} />
                <path d="M5.4 5.4a9.4 9.4 0 0 0 0 13.2M18.6 18.6a9.4 9.4 0 0 0 0-13.2" {...common} />
            </>
        ),
        names: (
            <>
                <path d="M12 4.4l1.6 4.2 4.4.3-3.4 2.9 1.1 4.3-3.7-2.4-3.7 2.4 1.1-4.3L6 8.9l4.4-.3z" {...common} />
                <path d="M6.6 19.4h10.8" {...common} />
            </>
        ),
        khatma: (
            <>
                <path d="M5 5.5h5.5A1.5 1.5 0 0 1 12 7v12a2 2 0 0 0-2-2H5z" {...common} />
                <path d="M19 5.5h-5.5A1.5 1.5 0 0 0 12 7v12a2 2 0 0 1 2-2h5z" {...common} />
                <path d="M9.4 9.5h1.6M13 9.5h1.6" {...common} />
            </>
        ),
        mushaf: (
            <>
                <path d="M5 5.5h5.5A1.5 1.5 0 0 1 12 7v12a2 2 0 0 0-2-2H5z" {...common} />
                <path d="M19 5.5h-5.5A1.5 1.5 0 0 0 12 7v12a2 2 0 0 1 2-2h5z" {...common} />
            </>
        ),
        ruqyah: (
            <>
                <path d="M12 3.5 5.5 6v6.2c0 3.6 2.7 6.7 6.5 8.3 3.8-1.6 6.5-4.7 6.5-8.3V6z" {...common} />
                <path d="M9.3 12.2l1.9 1.9 3.5-3.7" {...common} />
            </>
        ),
        calendarHijri: (
            <>
                <rect x="4.5" y="5.5" width="15" height="14" rx="2.4" {...common} />
                <path d="M4.5 9.6h15M8.4 3.6v3M15.6 3.6v3" {...common} />
                <path d="M14.6 12.4a2.9 2.9 0 1 0 1.8 5.2 3.4 3.4 0 0 1-1.8-5.2z" {...common} />
            </>
        ),
        calendar: (
            <>
                <rect x="4" y="6" width="16" height="14" rx="2.5" {...common} />
                <path d="M4 10.5h16M8.5 4v3.4M15.5 4v3.4" {...common} />
                <path d="M8 14h3M13 14h3M8 17h3" {...common} />
            </>
        ),
        situations: (
            <>
                <path d="M6 4.5h12v15H6z" {...common} />
                <path d="M9 8.4h6M9 11.8h6M9 15.2h3.5" {...common} />
                <path d="M4 7.5v11" {...common} />
            </>
        ),
    };
    return (
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false">
            {shapes[name] ?? shapes.mushaf}
        </svg>
    );
}

/** Everything that is not one of the four tabs, as squares. The order is the order he asked
 *  for: worship first, then reading, then the tools. */
const TILES: Tile[] = [
    { to: '/khatma', name: 'الخاتمة', hint: 'آخر صفحة وقفت عندها', icon: 'khatma' },
    { to: '/calendar/hijri', name: 'تقويم هجري', hint: 'شهور أم القرى', icon: 'calendarHijri' },
    { to: '/calendar/gregorian', name: 'تقويم ميلادي', hint: 'ومعه التاريخ الهجري', icon: 'calendar' },
    { to: '/salah', name: 'الصلاة', hint: 'المواقيت والقبلة', icon: 'salah' },
    { to: '/wird', name: 'الأوراد', hint: 'ورد كل يوم بعدّاد', icon: 'wird' },
    { to: '/prophet-day', name: 'حياة النبي ﷺ', hint: 'يوم كامل بعلامات ومصادر', icon: 'sirah' },
    { to: '/qada', name: 'قضاء الصلوات', hint: 'حاسبة تقديرية', icon: 'qada' },
    { to: '/achievements', name: 'إنجازاتي', hint: 'أعمال اليوم', icon: 'ach' },
    { to: '/radio', name: 'إذاعة القرآن', hint: 'بث مباشر', icon: 'radio' },
    { to: '/names', name: 'أسماء الله الحسنى', hint: '٩٩ اسمًا بمعانيها', icon: 'names' },
    { to: '/tasbih', name: 'التسبيح', hint: 'عدّاد الأذكار', icon: 'tasbih' },
    { to: '/prophets', name: 'قصص الأنبياء', hint: '٢٥ نبيًا بنص وصوت', icon: 'prophets' },
    { to: '/sahaba', name: 'سيرة الصحابة', hint: 'الخلفاء وبلال بمصادرهم', icon: 'sahaba' },
    { to: '/mawaiz', name: 'المواعظ', hint: '١٢ موعظة بنص وصوت', icon: 'sahaba' },
    { to: '/hadith', name: 'الأحاديث', hint: 'سبعة كتب', icon: 'hadith' },
    { to: '/library', name: 'المكتبة', hint: 'تفسير وكتب', icon: 'library' },
    { to: '/qibla', name: 'القبلة', hint: 'اتجاه الكعبة', icon: 'qibla' },
    { to: '/adhkar', name: 'الأذكار', hint: 'صباح ومساء', icon: 'adhkar' },
    { to: '/quran/listen', name: 'الاستماع', hint: 'تلاوة صوتية', icon: 'listen' },
    { to: '/quran/hifz', name: 'التحفيظ', hint: 'سماع وتصحيح', icon: 'hifz' },
    { to: '/quran/quiz', name: 'الاختبار', hint: 'أسئلة ومراجعة', icon: 'quiz' },
];

export default function Categories() {
    return (
        <div className="deen-categories">
            {/* شبكة ٣ أعمدة بدواير، من غير أي كلام ولا عناوين — زي اللي طلبه */}
            <ul className="deen-cat-grid">
                {TILES.map((tile) => (
                    <li key={tile.to}>
                        <Link to={tile.to} className="deen-tile">
                            <span className="deen-tile-glyph" aria-hidden="true">
                                <TileIcon name={tile.icon} />
                            </span>
                            <span className="deen-tile-name">{t(tile.name)}</span>
                            <span className="deen-tile-hint">{t(tile.hint)}</span>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
