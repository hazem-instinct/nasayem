import { useEffect, useRef, useState } from 'react';

import { APP_VERSION } from './version';

/** The build this bundle came from; the footer shows it so we can tell what is running. */
export { APP_VERSION };

export type AppUpdate = { ready: boolean; reload: () => void };

/**
 * Keeps the installed app on the newest build: asks for an update when the app opens
 * and whenever it comes back to the foreground, and reports when one is waiting.
 */
export function useAppUpdate(): AppUpdate {
    const [ready, setReady] = useState(false);
    const readyRef = useRef(false);
    readyRef.current = ready;
    const wasHidden = useRef(false);

    useEffect(() => {
        if (!('serviceWorker' in navigator)) return undefined;
        let registration: ServiceWorkerRegistration | null = null;
        let disposed = false;

        const promote = (worker: ServiceWorker | null) => {
            if (!worker || disposed) return;
            worker.postMessage({ type: 'SKIP_WAITING' });
            setReady(true);
        };

        const watch = (reg: ServiceWorkerRegistration) => {
            if (reg.waiting && navigator.serviceWorker.controller) promote(reg.waiting);
            reg.addEventListener('updatefound', () => {
                const installing = reg.installing;
                if (!installing) return;
                installing.addEventListener('statechange', () => {
                    if (installing.state === 'installed' && navigator.serviceWorker.controller) promote(installing);
                });
            });
        };

        void navigator.serviceWorker
            .register('./sw.js', { updateViaCache: 'none' })
            .then((reg) => {
                if (disposed) return;
                registration = reg;
                watch(reg);
                void reg.update().catch(() => undefined);
            })
            .catch(() => undefined);

        const check = () => {
            void registration?.update().catch(() => undefined);
        };

        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                wasHidden.current = true;
                return;
            }
            if (document.visibilityState !== 'visible') return;
            if (wasHidden.current && readyRef.current) {
                window.location.reload();
                return;
            }
            wasHidden.current = false;
            check();
        };

        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('focus', check);
        const timer = window.setInterval(check, 15 * 60 * 1000);

        /* حارس النسخة: أحيانًا الـservice worker بيفضل ماسك نسخة قديمة من القشرة (خصوصًا في
           WebView التطبيق)، فالواجهة تفضل على نسخة قديمة مهما عمل المستخدم. بنقارن رقم النسخة
           اللي شغالة فعلًا بالرقم اللي على السيرفر، ولو مختلفين بنطلب تحديث وبنعمل إعادة تحميل
           واحدة بس — مرة واحدة في الجلسة، فمفيش أي خطر لفة لا نهائية. */
        const guard = async () => {
            try {
                if (window.sessionStorage.getItem('deen.shell-guard') === '1') return;
                const res = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
                if (!res.ok) return;
                const data = (await res.json()) as { v?: string };
                const server = String(data?.v ?? '');
                if (!server || server === APP_VERSION) return;
                window.sessionStorage.setItem('deen.shell-guard', '1');
                try {
                    await registration?.update();
                } catch {
                    /* the reload below is the way out even if the update call fails */
                }
                window.location.reload();
            } catch {
                /* offline or the file is missing: the app keeps working as it is */
            }
        };
        void guard();

        return () => {
            disposed = true;
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('focus', check);
            window.clearInterval(timer);
        };
    }, []);

    return { ready, reload: () => window.location.reload() };
}
