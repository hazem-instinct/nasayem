import React from 'react';

/* اسم المستخدم: على الجهاز بس. مفيش حساب ومفيش أي إرسال لسيرفر. */
const KEY = 'deen.name.v1';
const EVENT = 'deen-name';

export function readName(): string {
    try {
        return (window.localStorage.getItem(KEY) || '').trim();
    } catch {
        return '';
    }
}

export function writeName(value: string) {
    const clean = String(value || '').trim().slice(0, 24);
    try {
        if (clean) window.localStorage.setItem(KEY, clean);
        else window.localStorage.removeItem(KEY);
    } catch {
        /* private mode: الاسم مش هيتخزن، والباقي شغال */
    }
    try {
        window.dispatchEvent(new Event(EVENT));
    } catch {
        /* ignore */
    }
}

export function useName(): string {
    const [name, setName] = React.useState<string>(() => readName());
    React.useEffect(() => {
        const sync = () => setName(readName());
        window.addEventListener(EVENT, sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener(EVENT, sync);
            window.removeEventListener('storage', sync);
        };
    }, []);
    return name;
}
