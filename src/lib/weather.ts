/** The temperature on the home screen comes from Open-Meteo: free, no key, no account,
 *  non-commercial use only. It is decoration, so nothing here may break the first screen:
 *  when there is nothing fresh to show the line is left out instead of printing an old or
 *  invented number. Source: https://open-meteo.com/ (data under CC BY 4.0). */
import { useEffect, useState } from 'react';

const KEY = 'deen.temp.v1';
/** A reading is printed for this long, and asked for again this often. */
const FRESH_MS = 90 * 60 * 1000;
const RETRY_MS = 45 * 60 * 1000;

type Reading = { at: number; celsius: number; lat: number; lon: number };

function read(): Reading | null {
    try {
        const raw = window.localStorage.getItem(KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Reading;
        if (!parsed || !Number.isFinite(parsed.celsius) || !Number.isFinite(parsed.at)) return null;
        return parsed;
    } catch {
        return null;
    }
}

function sameSpot(reading: Reading, lat: number, lon: number) {
    return Math.abs(reading.lat - lat) <= 0.5 && Math.abs(reading.lon - lon) <= 0.5;
}

/** The last reading for this spot that is still fresh enough to print, in Celsius. */
export function cachedTemperature(lat: number, lon: number): number | null {
    const reading = read();
    if (!reading || !sameSpot(reading, lat, lon)) return null;
    if (Date.now() - reading.at > FRESH_MS) return null;
    return reading.celsius;
}

export async function fetchTemperature(lat: number, lon: number): Promise<number | null> {
    try {
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
    } catch {
        /* no navigator: try the fetch anyway */
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m&timezone=auto`;
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) return null;
        const body = (await response.json()) as { current?: { temperature_2m?: number } };
        const value = body.current?.temperature_2m;
        if (typeof value !== 'number' || !Number.isFinite(value)) return null;
        try {
            window.localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), celsius: value, lat, lon }));
        } catch {
            /* private mode: the reading still shows for this session */
        }
        return value;
    } catch {
        return null;
    } finally {
        window.clearTimeout(timer);
    }
}

/** The temperature to print: the fresh cached one at once, a new one in the background. */
export function useTemperature(lat: number, lon: number): number | null {
    const [value, setValue] = useState<number | null>(() => cachedTemperature(lat, lon));
    useEffect(() => {
        let alive = true;
        setValue(cachedTemperature(lat, lon));
        const reading = read();
        const recent = !!reading && sameSpot(reading, lat, lon) && Date.now() - reading.at < RETRY_MS;
        if (!recent) {
            fetchTemperature(lat, lon).then((next) => {
                if (alive && next !== null) setValue(next);
            });
        }
        return () => {
            alive = false;
        };
    }, [lat, lon]);
    return value;
}
