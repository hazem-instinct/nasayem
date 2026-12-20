import React from 'react';
import { Link } from '../shim';
import { Card, CardTitle } from '../components/ui';
import { ar, clockText } from '../lib/format';
import { PRAYER_NAMES, PRAYER_ORDER, prayerHours } from '../lib/prayer';
import { settingsZone, useSettings } from '../lib/settings';
import { TOTAL_PAGES, useKhatma } from '../lib/store';
import { t, t2 } from '../lib/i18n';
import {
    DAY_MS,
    GREGORIAN_MONTHS,
    HIJRI_MONTHS,
    WEEKDAYS,
    WEEKDAYS_SHORT,
    addDays,
    dayDate,
    dayDiff,
    gregorianLong,
    gregorianMonthLength,
    hijriLong,
    hijriMonthLength,
    hijriMonthStart,
    hijriParts,
    shiftGregorianMonth,
    shiftHijriMonth,
    todayDate,
    zoneYMD,
} from '../lib/hijri';

/** One day in the grid: the moment it stands for, plus the two numbers printed in the cell. */
type Cell = { date: Date; main: number; small: number | null };

type Props = { mode: 'hijri' | 'gregorian' };

/** The day card under the grid: the full date in both calendars, that day's prayer times, and
 *  the khatma page that day falls on. The page is worked out from the reading plan
 *  (the position he reached plus the daily portion), so a day other than today opens its own
 *  page and not today's. */
function DayCard({ date, today }: { date: Date; today: Date }) {
    const { settings } = useSettings();
    const tz = settingsZone(settings);
    const khatma = useKhatma();
    const hours = prayerHours(date, settings, settings.method, settings.asr, tz);
    const hijri = hijriParts(date, tz);
    const gregorian = zoneYMD(date, tz);
    const weekday = WEEKDAYS[date.getUTCDay()];

    const pages = Math.min(TOTAL_PAGES, Math.max(0, khatma.value.pages));
    const daily = Math.max(1, khatma.value.daily || 20);
    const ahead = dayDiff(today, date);
    const planned = pages + 1 + ahead * daily;
    const page = Math.min(TOTAL_PAGES, planned);
    const started = khatma.value.pages > 0 || khatma.value.todayPages > 0;

    const openPage = () => {
        try {
            window.sessionStorage.setItem('deen-open-page', String(Math.max(1, page)));
        } catch {
            /* the reader falls back to the last verse it knows */
        }
    };

    return (
        <Card className="deen-cal-card">
            <p className="deen-cal-day-weekday">{weekday}</p>
            <p className="deen-cal-day-hijri">{hijriLong(hijri, ar)}</p>
            <p className="deen-cal-day-greg">{t2(`الموافق ${gregorianLong(gregorian, ar)}`, `Gregorian ${gregorianLong(gregorian, ar)}`)}</p>

            <ul className="deen-cal-times">
                {PRAYER_ORDER.map((key) => (
                    <li key={key}>
                        <span>{t(PRAYER_NAMES[key])}</span>
                        <b>{clockText(hours[key])}</b>
                    </li>
                ))}
            </ul>

            {planned < 1 ? (
                <p className="deen-cal-note">{t('اليوم ده قبل ما تبدأ الختمة')}</p>
            ) : (
                <>
                    <p className="deen-cal-note">
                        {started
                            ? t2(`صفحة الختمة لليوم ده: ${ar(Math.max(1, page))}`, `Khatma page for this day: ${ar(Math.max(1, page))}`)
                            : t2('لسه ما بدأتش الختمة — أول صفحة هي صفحة ١', 'Your khatma has not started yet — page 1')}
                    </p>
                    <Link to="/quran/mushaf/read" className="deen-button deen-cal-open" onClick={openPage}>
                        {t('افتح الصفحة في المصحف')}
                    </Link>
                </>
            )}
        </Card>
    );
}

export function HijriCalendar() {
    return <CalendarShell mode="hijri" />;
}

export function GregorianCalendar() {
    return <CalendarShell mode="gregorian" />;
}

function CalendarShell({ mode }: Props) {
    const { settings } = useSettings();
    const tz = settingsZone(settings);
    const today = todayDate(tz);
    const todayHijri = hijriParts(today, tz);
    const todayGreg = zoneYMD(today, tz);

    const [view, setView] = React.useState(() =>
        mode === 'hijri' ? { year: todayHijri.year, month: todayHijri.month } : { year: todayGreg.year, month: todayGreg.month },
    );
    const [selected, setSelected] = React.useState<Date>(today);
    const touch = React.useRef<{ x: number; y: number } | null>(null);

    const step = (delta: number) => {
        setView((current) =>
            mode === 'hijri' ? shiftHijriMonth(current.year, current.month, delta) : shiftGregorianMonth(current.year, current.month, delta),
        );
    };

    const { cells, title } = React.useMemo(() => {
        if (mode === 'hijri') {
            const start = hijriMonthStart(view.year, view.month, tz);
            const length = hijriMonthLength(view.year, view.month, tz);
            const list: Cell[] = [];
            for (let index = 0; index < length; index += 1) {
                const date = addDays(start, index);
                list.push({ date, main: index + 1, small: zoneYMD(date, tz).day });
            }
            return { cells: list, title: `${HIJRI_MONTHS[view.month - 1]} ${ar(view.year)} هـ` };
        }
        const length = gregorianMonthLength(view.year, view.month);
        const list: Cell[] = [];
        for (let day = 1; day <= length; day += 1) {
            const date = dayDate(view.year, view.month, day);
            list.push({ date, main: day, small: hijriParts(date, tz).day });
        }
        return { cells: list, title: `${GREGORIAN_MONTHS[view.month - 1]} ${ar(view.year)}` };
    }, [mode, view, tz]);

    const lead = cells.length ? cells[0].date.getUTCDay() : 0;
    const todayKey = today.getTime();
    const isFriday = (date: Date) => date.getUTCDay() === 5;

    return (
        <div className="deen-cal">
            <div
                className="deen-cal-head"
                onTouchStart={(event) => {
                    const point = event.touches[0];
                    touch.current = { x: point.clientX, y: point.clientY };
                }}
                onTouchEnd={(event) => {
                    const start = touch.current;
                    touch.current = null;
                    if (!start) return;
                    const point = event.changedTouches[0];
                    const dx = point.clientX - start.x;
                    const dy = point.clientY - start.y;
                    if (Math.abs(dx) < 45 || Math.abs(dy) > 70) return;
                    /* the book reads right to left: dragging left turns to the next month */
                    step(dx < 0 ? 1 : -1);
                }}
            >
                <button type="button" className="deen-cal-arrow" onClick={() => step(-1)} aria-label={t('الشهر اللي فات')}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                        <path d="M9 5.5l7 6.5-7 6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
                <div className="deen-cal-title">
                    <p>{title}</p>
                    <button
                        type="button"
                        className="deen-cal-today"
                        onClick={() => {
                            setSelected(today);
                            setView(mode === 'hijri' ? { year: todayHijri.year, month: todayHijri.month } : { year: todayGreg.year, month: todayGreg.month });
                        }}
                    >
                        {t('النهاردة')}
                    </button>
                </div>
                <button type="button" className="deen-cal-arrow" onClick={() => step(1)} aria-label={t('الشهر الجاي')}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
                        <path d="M15 5.5l-7 6.5 7 6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
            </div>

            <div className="deen-cal-week">
                {WEEKDAYS_SHORT.map((name, index) => (
                    <span key={name} className={index === 5 ? 'is-friday' : ''}>
                        {name}
                    </span>
                ))}
            </div>

            <div className="deen-cal-grid" role="grid">
                {Array.from({ length: lead }).map((_, index) => (
                    <span key={`pad-${index}`} className="deen-cal-pad" />
                ))}
                {cells.map((cell) => {
                    const isToday = cell.date.getTime() === todayKey;
                    const isPicked = cell.date.getTime() === selected.getTime();
                    return (
                        <button
                            key={cell.date.getTime()}
                            type="button"
                            className={`deen-cal-cell${isToday ? ' is-today' : ''}${isPicked ? ' is-picked' : ''}${isFriday(cell.date) ? ' is-friday' : ''}`}
                            onClick={() => setSelected(cell.date)}
                        >
                            <span className="deen-cal-num">{ar(cell.main)}</span>
                            <span className="deen-cal-sub">{ar(cell.small ?? '')}</span>
                        </button>
                    );
                })}
            </div>

            <p className="deen-cal-lead">
                {mode === 'hijri'
                    ? t('اسحب يمين أو شمال تقلب الشهر، ودوس على أي يوم يظهر لك تفاصيله.')
                    : t('نفس التقويم بالشكل الميلادي، وتحت كل يوم رقمه الهجري.')}
            </p>

            <DayCard date={selected} today={today} />
        </div>
    );
}
