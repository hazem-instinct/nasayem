import React from 'react';
import { Card, CardTitle, Note } from '../components/ui';
import { t } from '../lib/i18n';
import { TRACKS, download, durationLabel, playableUrl, readPositions, remove, sheikhOf, sizeLabel, subscribe, trackState, writePosition, writeSheikh } from '../lib/adhkarAudio';

/** الأذكار بصوت شيخ: a download card per session, and one player that keeps its place. */
export default function AdhkarAudioCard() {
    const [, force] = React.useState(0);
    const [playing, setPlaying] = React.useState<string | null>(null);
    const [url, setUrl] = React.useState<string | null>(null);
    const audio = React.useRef<HTMLAudioElement | null>(null);
    const positions = React.useMemo(() => readPositions(), []);

    React.useEffect(() => subscribe(() => force((n) => n + 1)), []);

    const play = async (id: string) => {
        writeSheikh(sheikhOf(id));
        if (playing === id) {
            audio.current?.pause();
            setPlaying(null);
            return;
        }
        const next = await playableUrl(id);
        if (!next) return;
        setUrl(next);
        setPlaying(id);
        /* the element mounts on the next render with this source */
        window.setTimeout(() => {
            const el = audio.current;
            if (!el) return;
            const saved = readPositions()[id] ?? 0;
            if (saved > 5 && el.duration && saved < el.duration - 10) el.currentTime = saved;
            /* the browser can refuse to start without a tap of its own: say so instead of
               leaving a stop button over silence */
            el.play().catch(() => setPlaying(null));
        }, 60);
    };

    return (
        <Card>
            <CardTitle hint={t('صوت شيخ')}>{t('اسمع الأذكار')}</CardTitle>
            <p className="deen-qibla-lead">
                {t('نزّل الجلسة مرة واحدة، وتشتغل بعدها من غير نت. الحجم مكتوب قبل التنزيل.')}
            </p>
            <div className="deen-adhkar-audio">
                {TRACKS.map((track) => {
                    const state = trackState(track.id);
                    return (
                        <div className="deen-adhkar-track" key={track.id}>
                            <div className="deen-adhkar-track-head">
                                <span className="deen-adhkar-sheikh">{track.sheikh}</span>
                                <span className="deen-adhkar-session">{`أذكار ${track.session}`}</span>
                            </div>
                            <div className="deen-adhkar-meta">
                                <span>{durationLabel(track.seconds)}</span>
                                <span>{sizeLabel(track.bytes)}</span>
                                {state.stored ? <span className="deen-adhkar-ok">✓ محفوظة</span> : null}
                            </div>
                            <div className="deen-adhkar-actions">
                                {!state.stored ? (
                                    <button
                                        type="button"
                                        className="deen-button"
                                        disabled={state.busy}
                                        onClick={() => {
                                            writeSheikh(sheikhOf(track.id));
                                            void download(track.id);
                                        }}
                                    >
                                        {state.busy ? `${t('بنزّل')} ${Math.round(state.progress * 100)}%` : t('نزّل')}
                                    </button>
                                ) : (
                                    <>
                                        <button type="button" className="deen-button" onClick={() => void play(track.id)}>
                                            {playing === track.id ? t('وقف') : t('شغّل')}
                                        </button>
                                        <button
                                            type="button"
                                            className="deen-chip"
                                            onClick={() => {
                                                if (playing === track.id) {
                                                    audio.current?.pause();
                                                    setPlaying(null);
                                                }
                                                void remove(track.id);
                                            }}
                                        >
                                            {t('امسح')}
                                        </button>
                                    </>
                                )}
                            </div>
                            <p className="deen-adhkar-source">
                                {`${t('المصدر')}: `}
                                <a href={track.sourceUrl} target="_blank" rel="noopener noreferrer">
                                    {track.source}
                                </a>
                            </p>
                        </div>
                    );
                })}
            </div>
            {playing && url ? (
                <audio
                    ref={audio}
                    src={url}
                    controls
                    autoPlay
                    style={{ width: '100%', marginTop: 12 }}
                    onTimeUpdate={(event) => writePosition(playing, event.currentTarget.currentTime)}
                    onEnded={() => {
                        writePosition(playing, 0);
                        setPlaying(null);
                    }}
                />
            ) : null}
            <Note>
                {t('التسجيلات محفوظة بحجمها الأصلي من المصدر المكتوب، والتطبيق مش بيعيد بيعها ولا بيوزّعها خارج نفسه.')}
            </Note>
        </Card>
    );
}
