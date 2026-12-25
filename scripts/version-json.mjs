#!/usr/bin/env node
/**
 * Writes version.json: the build's version plus a sha256 for every file the app shell is made of.
 * The Android app reads this once per launch; it downloads only the files whose hash changed and
 * serves them from its own storage instead of the copy inside the APK. Without it, every fix in
 * the web layer would need a fresh 111 MB APK.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(join(here, '..'));

const version = (readFileSync(join(dir, 'sw.js'), 'utf8').match(/VERSION\s*=\s*'([^']+)'/) ?? [])[1];
if (!version) {
    console.error('version-json: could not read VERSION from sw.js');
    process.exit(1);
}

/* the shell only: the page, its code, its styles, the manifest and the icons. Content (Quran
   data, tafsir, audio, the 604 page fonts) is either bundled in the APK or cached by the app,
   so it is deliberately not listed here — it must never be re-downloaded for a code fix. */
const files = new Set(['index.html', 'main.js', 'main.css', 'sw.js', 'manifest.webmanifest', 'chunks.json']);
for (const name of readdirSync(dir)) {
    if (!/^chunk-[A-Za-z0-9_-]+\.js$/.test(name)) continue;
    files.add(name);
}
for (const name of ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png']) {
    try {
        statSync(join(dir, name));
        files.add(name);
    } catch {
        /* not every build has every icon */
    }
}

/* native_ready: the web build knows how to tell the app it has drawn. The app refuses to
   download anything until this key is present, so a page that cannot report readiness can
   never replace the copy in the APK. */
const out = { v: version, native_ready: 1, generated: new Date().toISOString(), files: {} };
for (const name of [...files].sort()) {
    const bytes = readFileSync(join(dir, name));
    out.files[name] = createHash('sha256').update(bytes).digest('hex');
}
writeFileSync(join(dir, 'version.json'), `${JSON.stringify(out, null, 1)}\n`);
console.log(`version.json: ${version}, ${Object.keys(out.files).length} files`);
