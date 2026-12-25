import React, { createContext, useCallback, useContext } from 'react';
import { useLocalState } from '../shim';
import { CITIES, DEFAULT_CITY } from '../data/cities';

export type Settings = { cityId: string; lat: number; lon: number; label: string; method: string; asr: number; tz: string; lang: 'ar' | 'en'; theme: 'light' | 'dark' | 'night'; ownerName: string };

const DEVICE_TZ = (() => {
    try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo';
    } catch {
        return 'Africa/Cairo';
    }
})();

/** The device's own zone, used only when the position comes from the device itself. */
export function deviceTimeZone() {
    return DEVICE_TZ;
}

/** The zone the times are shown in: the chosen city's own zone, or the device's for a located position. */
export function settingsZone(settings: Settings) {
    return settings.cityId === 'current' ? DEVICE_TZ : settings.tz;
}

export const DEFAULT_SETTINGS: Settings = {
    cityId: DEFAULT_CITY.id,
    lat: DEFAULT_CITY.lat,
    lon: DEFAULT_CITY.lon,
    label: DEFAULT_CITY.name,
    method: 'egypt',
    asr: 1,
    tz: DEFAULT_CITY.tz,
    lang: 'ar',
    // the look he asked for: deep navy with dark green
    theme: 'night',
    /* his name on the first screen. Stored with the rest of the settings under the key
       `ownerName`, and filled with his own name here so it shows from the very first open
       without him having to type anything. */
    ownerName: 'حازم فتحي نجيب',
};


const isText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Checks every stored field one by one. A single field saved with an unexpected shape used to
 *  crash the first screen, and a crash there is a white page with nothing to press. */
export function cleanSettings(raw: unknown): Settings {
    const box = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const known = isText(box.cityId) && (box.cityId === 'current' || CITIES.some((city) => city.id === box.cityId));
    const cityId = known ? (box.cityId as string) : DEFAULT_SETTINGS.cityId;
    const city = CITIES.find((item) => item.id === cityId);
    const lat = isNumber(box.lat) ? box.lat : city ? city.lat : DEFAULT_SETTINGS.lat;
    const lon = isNumber(box.lon) ? box.lon : city ? city.lon : DEFAULT_SETTINGS.lon;
    const label = isText(box.label) ? box.label : cityId === 'current' ? 'موقعي الحالي' : city ? city.name : DEFAULT_SETTINGS.label;
    const tz = isText(box.tz) ? box.tz : city ? city.tz : DEFAULT_SETTINGS.tz;
    const method = isText(box.method) ? box.method : DEFAULT_SETTINGS.method;
    const asr = box.asr === 0 || box.asr === 1 ? box.asr : DEFAULT_SETTINGS.asr;
    const lang = box.lang === 'en' ? 'en' : 'ar';
    const theme = box.theme === 'night' ? 'night' : box.theme === 'light' ? 'light' : 'dark';
    const ownerName = isText(box.ownerName) ? (box.ownerName as string).trim().slice(0, 40) : DEFAULT_SETTINGS.ownerName;
    return { cityId, lat, lon, label, method, asr, tz, lang, theme, ownerName };
}

export type Saved = { ready?: boolean; message?: string };
type Context = { settings: Settings; update: (patch: Partial<Settings>) => void; saved: Saved };

const SettingsContext = createContext<Context | null>(null);

const THEME_CHOSEN = 'deen.theme.chosen.v1';
const CITY_BACK_TO_CAIRO = 'deen.city.cairo.v1';
const NIGHT_THEME_MIGRATED = 'deen.theme.night.v2';

export function SettingsProvider({ children }: { children: React.ReactNode }) {
    const [stored, setStored, saved] = useLocalState<Partial<Settings>>('deen.settings.v1', DEFAULT_SETTINGS);
    // anyone who never picked a theme gets the new navy look once; a deliberate choice is kept
    React.useEffect(() => {
        try {
            if (window.localStorage.getItem(THEME_CHOSEN) === 'true') return;
            window.localStorage.setItem(THEME_CHOSEN, 'true');
            if ((stored ?? {}).theme !== 'light') setStored({ ...DEFAULT_SETTINGS, ...(stored ?? {}), theme: 'night' });
        } catch {
            /* private mode: the stored settings stay as they are */
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    /* «ليلي» هو الافتراضي الجديد. اللي لسه محفوظ على «كحلي غامق» (وهو الافتراضي القديم،
       والهجرة الأولى كانت اتعلّمت قبل ما الثيم الليلي يتولد) بيتحوّل مرة واحدة،
       واللي اختار «فاتح» أو «ليلي» بنفسه بيفضل زي ما هو. */
    React.useEffect(() => {
        try {
            if (window.localStorage.getItem(NIGHT_THEME_MIGRATED) === 'true') return;
            window.localStorage.setItem(NIGHT_THEME_MIGRATED, 'true');
            const current = stored ?? {};
            if (current.theme === 'light' || current.theme === 'night') return;
            setStored({ ...DEFAULT_SETTINGS, ...current, theme: 'night' });
        } catch {
            /* private mode: nothing stored, so nothing to migrate */
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // he asked for the Cairo times, always: a position picked up earlier from the device goes back
    // to Cairo once, so the times on screen are the printed Cairo ones until he chooses otherwise
    React.useEffect(() => {
        try {
            if (window.localStorage.getItem(CITY_BACK_TO_CAIRO) === 'true') return;
            window.localStorage.setItem(CITY_BACK_TO_CAIRO, 'true');
            const current = stored ?? {};
            if (current.cityId !== 'current') return;
            setStored({
                ...DEFAULT_SETTINGS,
                ...current,
                cityId: DEFAULT_CITY.id,
                lat: DEFAULT_CITY.lat,
                lon: DEFAULT_CITY.lon,
                label: DEFAULT_CITY.name,
                tz: DEFAULT_CITY.tz,
            });
        } catch {
            /* private mode: nothing stored, so nothing to reset */
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const settings: Settings = cleanSettings(stored);
    // a city saved before cities carried their own zone still shows in that city's time
    if (settings.cityId !== 'current') {
        settings.tz = CITIES.find((city) => city.id === settings.cityId)?.tz ?? settings.tz;
    }
    const update = useCallback(
        (patch: Partial<Settings>) => setStored({ ...DEFAULT_SETTINGS, ...(stored ?? {}), ...patch }),
        [setStored, stored],
    );
    return <SettingsContext.Provider value={{ settings, update, saved: (saved ?? {}) as Saved }}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
    const value = useContext(SettingsContext);
    if (!value) throw new Error('SettingsProvider is missing');
    return value;
}

export function cityName(id: string) {
    return CITIES.find((city) => city.id === id)?.name ?? DEFAULT_CITY.name;
}
