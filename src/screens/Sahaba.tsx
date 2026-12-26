import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, CardTitle, Note } from '../components/ui';
import { ar, countText } from '../lib/format';
import { formatSize } from '../lib/offline';
import { t } from '../lib/i18n';
import { COMPANIONS, SAHABA_NOTE, companionById, companionSize, type Companion } from '../lib/sahaba';
import { downloadNarration, isStored, narrationSource, removeNarration, storedBytes } from '../lib/sahabaAudio';

/** غلاف منظر: سماء وأرض ونخيل وقباب، مرسوم في الكود لكل صحابي بلونه.
 *  مفيش صور أشخاص ولا صور من الإنترنت، فمفيش أي حقوق على حد. */
export function Cover({ palette, tall }: { palette: Companion['palette']; tall?: boolean }) {
    const sky: Record<Companion['palette'], [string, string, string]> = {
        dawn: ['#2a1c3d', '#8c4a5b', '#e0a06a'],
        noon: ['#12324a', '#1f6d7a', '#c9d9a8'],
        dusk: ['#241a2e', '#6b3b52', '#d98b5f'],
        night: ['#0b1024', '#1b2450', '#4a5a9a'],
        cave: ['#1a1410', '#3b2c22', '#7a5a3a'],
        valley: ['#1b2a2a', '#3f6b52', '#c9b483'],
        dunes: ['#2a2118', '#8a5a34', '#e3c08a'],
        star: ['#0a0f22', '#1d2a55', '#6f7fb8'],
    };
    const [top, mid, low] = sky[palette];
    return (
        <svg className={`deen-sahaba-cover ${tall ? 'is-tall' : ''}`} viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
            <defs>
                <linearGradient id={`sky-${palette}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={top} />
                    <stop offset="55%" stopColor={mid} />
                    <stop offset="100%" stopColor={low} />
                </linearGradient>
                <linearGradient id={`dune-${palette}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#c9a06a" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#6b4a2c" stopOpacity="0.95" />
                </linearGradient>
            </defs>
            <rect width="320" height="180" fill={`url(#sky-${palette})`} />
            <circle cx="248" cy="46" r="18" fill="#f6e3b6" opacity="0.9" />
            <circle cx="248" cy="46" r="30" fill="#f6e3b6" opacity="0.14" />
            {/* قباب بعيدة */}
            <g fill="#0f0d12" opacity="0.72">
                <path d="M40 122c0-10 8-18 18-18s18 8 18 18z" />
                <rect x="54" y="118" width="8" height="16" />
                <path d="M92 126c0-7 6-13 13-13s13 6 13 13z" />
                <rect x="102" y="122" width="6" height="12" />
            </g>
            {/* كثبان */}
            <path d="M0 140c46-22 92-22 138 0 34 16 78 16 182-6v46H0z" fill={`url(#dune-${palette})`} />
            <path d="M0 158c58-16 104-12 150 4 42 15 96 12 170-6v24H0z" fill="#3a2718" opacity="0.85" />
            {/* نخيل */}
            <g stroke="#1d2a1b" strokeWidth="3" fill="none" strokeLinecap="round">
                <path d="M276 168v-34" />
                <path d="M276 134c-8-6-14-6-20-2M276 134c8-6 14-6 20-2M276 134c-4-8-4-14 0-18M276 134c4-8 4-14 0-18" />
                <path d="M296 172v-26" strokeWidth="2.4" />
                <path d="M296 146c-6-4-11-4-16-1M296 146c6-4 11-4 16-1M296 146c-3-6-3-10 0-14" strokeWidth="2.4" />
            </g>
        </svg>
    );
}


/** مشغل صوت الراوي: بيشتغل من الملف المحفوظ على الجهاز لو موجود،
 *  وفيه زرار تنزيل للاستماع من غير نت. */
export function NarrationPlayer({ url, mb, seconds }: { url: string; mb: number; seconds: number }) {
    const audio = React.useRef<HTMLAudioElement | null>(null);
    const [playing, setPlaying] = React.useState(false);
    const [saved, setSaved] = React.useState(false);
    const [progress, setProgress] = React.useState(0);
    const [busy, setBusy] = React.useState(false);
    const [note, setNote] = React.useState<string | null>(null);

    React.useEffect(() => {
        let alive = true;
        void isStored(url).then((yes) => {
            if (alive) setSaved(yes);
        });
        return () => {
            alive = false;
        };
    }, [url]);

    const toggle = async () => {
        const element = audio.current;
        if (!element) return;
        if (playing) {
            element.pause();
            setPlaying(false);
            return;
        }
        const source = await narrationSource(url);
        if (element.src !== source.src) element.src = source.src;
        try {
            await element.play();
            setPlaying(true);
        } catch {
            setNote('المتصفح منع التشغيل، اضغط تاني.');
        }
    };

    const download = async () => {
        setBusy(true);
        setNote(null);
        try {
            await downloadNarration(url, setProgress);
            setSaved(true);
            setNote(null);
        } catch {
            setNote('التنزيل ما كملش، جرّب تاني والنت شغال.');
        } finally {
            setBusy(false);
        }
    };

    const forget = async () => {
        await removeNarration(url);
        setSaved(false);
        setNote('اتشال من التليفون، هيتسمع من النت.');
    };

    return (
        <Card>
            <CardTitle hint={`${ar(Math.floor(seconds / 60))}:${ar(String(seconds % 60).padStart(2, '0'))} · ${formatSize(mb * 1024 * 1024)}`}>{t('الصوت')}</CardTitle>
            <audio ref={audio} preload="none" onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} onPlay={() => setPlaying(true)} />
            <div className="deen-sahaba-audio">
                <button type="button" className="deen-button" onClick={toggle}>
                    {playing ? t('وقف') : t('اسمعه')}
                </button>
                {saved ? (
                    <button type="button" className="deen-button is-quiet" onClick={forget}>
                        {t('شيله من التليفون')}
                    </button>
                ) : (
                    <button type="button" className="deen-button is-quiet" onClick={download} disabled={busy}>
                        {busy ? `${t('بينزل')} · ${Math.round(progress * 100)}%` : t('نزّله للاستماع أوفلاين')}
                    </button>
                )}
            </div>
            <Note>
                {saved
                    ? t('محفوظ على تليفونك، بيتسمع من غير نت.')
                    : t('راوي عادي بيقرا السيرة المكتوبة فوق. تقدر تنزّله مرة وتسمعه من غير نت.')}
            </Note>
            {note ? <Note>{note}</Note> : null}
        </Card>
    );
}

export default function SahabaList() {
    return (
        <>
            <Card>
                <CardTitle hint={countText(COMPANIONS.length, 'صحابي')}>{t('سيرة الصحابة')}</CardTitle>
                <Note>{t('كل صحابي بصفحته: سيرته كاملة بفصولها، وتحت كل فصل مصادره من الكتب المسماة.')}</Note>
            </Card>

            <ul className="deen-sahaba">
                {COMPANIONS.map((companion) => {
                    const size = companionSize(companion);
                    return (
                        <li key={companion.id}>
                            <Link className="deen-sahaba-card" to={`/sahaba/${companion.id}`}>
                                <Cover palette={companion.palette} />
                                <span className="deen-sahaba-body">
                                    <span className="deen-sahaba-name">{t(companion.name)}</span>
                                    <span className="deen-sahaba-role">{t(companion.role)}</span>
                                    <span className="deen-sahaba-meta">
                                        {t(companion.years)} · {countText(size.chapters, 'فصل')}
                                    </span>
                                </span>
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </>
    );
}

export function SahabaRead() {
    const { id } = useParams();
    const companion = companionById(id);

    if (!companion) {
        return (
            <Card>
                <CardTitle>{t('الصحابي مش موجود')}</CardTitle>
                <Note>{t('ارجع لصفحة سيرة الصحابة واختار من القائمة.')}</Note>
            </Card>
        );
    }

    return (
        <>
            <div className="deen-sahaba-hero">
                <Cover palette={companion.palette} tall />
                <div className="deen-sahaba-hero-text">
                    <h1 className="deen-sahaba-hero-name">{t(companion.name)}</h1>
                    <p className="deen-sahaba-hero-role">{t(companion.role)}</p>
                    <p className="deen-sahaba-hero-full">{companion.full}</p>
                    <p className="deen-sahaba-hero-years">{t(companion.years)}</p>
                </div>
            </div>

            <Card>
                <Note>{t(companion.summary)}</Note>
            </Card>
            {companion.narration ? (
                <NarrationPlayer
                    url={companion.narration.url}
                    seconds={companion.narration.seconds}
                    mb={companion.narration.mb}
                />
            ) : null}

            {companion.sections.map((section, index) => (
                <Card key={section.title}>
                    <CardTitle hint={`${ar(index + 1)} / ${ar(companion.sections.length)}`}>{t(section.title)}</CardTitle>
                    {section.paras.map((para, position) => (
                        <div className="deen-sahaba-para" key={position}>
                            <p className="deen-sahaba-text">{para.text}</p>
                            <ul className="deen-sahaba-src">
                                {para.sources.map((source) => (
                                    <li key={source}>{source}</li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </Card>
            ))}

            <Card>
                <CardTitle>{t('عن المصادر')}</CardTitle>
                <Note>{SAHABA_NOTE}</Note>
            </Card>

            <p className="deen-sahaba-back">
                <Link to="/sahaba">{t('ارجع لكل الصحابة')}</Link>
            </p>
        </>
    );
}
