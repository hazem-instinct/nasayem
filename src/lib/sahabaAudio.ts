/** صوت الراوي لسيرة الصحابة: الملف بيتحفظ على الجهاز لما المستخدم يطلبه،
 *  وبيتسمع من النسخة المحفوظة لو موجودة، وإلا من الشبكة. */

const CACHE = 'deen-sahaba-audio-v1';
const KEY = 'deen.sahabaAudio.v1';

type Manifest = Record<string, { bytes: number; at: number }>;

function readManifest(): Manifest {
    try {
        return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Manifest;
    } catch {
        return {};
    }
}

function writeManifest(manifest: Manifest) {
    try {
        localStorage.setItem(KEY, JSON.stringify(manifest));
    } catch {
        /* no room for the index; the cache still holds the file */
    }
}

async function store(): Promise<Cache> {
    return caches.open(CACHE);
}

export function storedBytes(url?: string): number {
    const manifest = readManifest();
    if (url) return manifest[url]?.bytes ?? 0;
    return Object.values(manifest).reduce((sum, item) => sum + item.bytes, 0);
}

export async function isStored(url: string): Promise<boolean> {
    try {
        const cache = await store();
        return Boolean(await cache.match(url));
    } catch {
        return false;
    }
}

export async function downloadNarration(url: string, onProgress: (part: number) => void): Promise<number> {
    const cache = await store();
    const already = await cache.match(url);
    if (already) {
        const size = (await already.clone().blob()).size;
        const manifest = readManifest();
        manifest[url] = { bytes: size, at: Date.now() };
        writeManifest(manifest);
        return size;
    }
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error('audio');
    const total = Number(response.headers.get('content-length') ?? 0) || 0;
    const reader = response.body.getReader();
    const chunks: BlobPart[] = [];
    let received = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
            chunks.push(value);
            received += value.byteLength;
            if (total) onProgress(Math.min(1, received / total));
        }
    }
    const blob = new Blob(chunks, { type: 'audio/mpeg' });
    if (blob.size === 0) throw new Error('empty');
    await cache.put(url, new Response(blob, { headers: { 'content-type': 'audio/mpeg' } }));
    const manifest = readManifest();
    manifest[url] = { bytes: blob.size, at: Date.now() };
    writeManifest(manifest);
    return blob.size;
}

export async function removeNarration(url: string): Promise<void> {
    try {
        const cache = await store();
        await cache.delete(url);
    } catch {
        /* nothing stored */
    }
    const manifest = readManifest();
    delete manifest[url];
    writeManifest(manifest);
}

export async function narrationSource(url: string): Promise<{ src: string; local: boolean }> {
    try {
        const cache = await store();
        const hit = await cache.match(url);
        if (hit) {
            const blob = await hit.blob();
            return { src: URL.createObjectURL(blob), local: true };
        }
    } catch {
        /* fall through to the network copy */
    }
    return { src: url, local: false };
}
