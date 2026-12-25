import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from './shim';
import { App } from './App';
import { repairStorage } from './lib/repair';
// The reminder voice and the offline kit used to be two loose scripts next to the bundle.
// They live in src now, so the repo and the live app cannot drift apart.
import './lib/reminder-voice.js';
import './style.css';

// The offline kit prefetches sounds and reads the stored tafsir: useful, but not part of
// drawing the first screen, so it is asked for once the app is on screen.
const startOfflineKit = () => {
    void import('./lib/offline-kit.js');
};
if ('requestIdleCallback' in window) {
    (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(startOfflineKit, { timeout: 3000 });
} else {
    window.setTimeout(startOfflineKit, 1200);
}

/* Before anything draws: a value saved by an older build with a shape this one cannot read is
   repaired here, so a bad field costs that one field instead of the whole screen. */
try {
    const repaired = repairStorage();
    (window as unknown as { __nasayemRepaired?: string[] }).__nasayemRepaired = repaired;
} catch {
    /* storage unavailable: the app runs on defaults */
}

createRoot(document.getElementById('root')!).render(
    <HashRouter>
        <App />
    </HashRouter>,
);

/* في تطبيق أندرويد: نقول للطبقة الأصلية مرة واحدة إن الصفحة رسمت، فلو النسخة المنزّلة من
   الموقع فشلت مرتين متتاليتين تتشال لوحدها ويرجع للتطبيق نسخة الحزمة.
   في المتصفح العادي مفيش الكائن ده، فالنداء بيعدي من غير ما يعمل حاجة. */
try {
    const bridge = (window as unknown as { NasayemNative?: { postMessage?: (message: string) => void } }).NasayemNative;
    window.requestAnimationFrame(() => {
        try {
            bridge?.postMessage?.(JSON.stringify({ kind: 'ready' }));
        } catch {
            /* an app build without the method: nothing to report */
        }
    });
} catch {
    /* not inside the app */
}
