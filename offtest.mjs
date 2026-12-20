import puppeteer from 'puppeteer-core';
const BASE = process.argv[2] || 'http://127.0.0.1:8899/';
const log = (...a) => console.log(...a);
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'], userDataDir: '/tmp/off-' + Date.now() });
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 915, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
page.on('console', m => { if (m.type() === 'error') log('CONSOLE-ERR', m.text().slice(0, 120)); });
await page.goto(BASE, { waitUntil: 'load', timeout: 60000 });

let done = false;
for (let i = 0; i < 90; i++) {
  done = await page.evaluate(() => localStorage.getItem('deen.autokit.v1') === 'true');
  if (done) break;
  await new Promise(r => setTimeout(r, 1500));
}
log('autokit finished:', done);

const cachesInfo = await page.evaluate(async () => {
  const out = [];
  for (const name of await caches.keys()) {
    const c = await caches.open(name);
    const keys = await c.keys();
    let bytes = 0;
    for (const k of keys) { const r = await c.match(k); if (r) bytes += (await r.clone().arrayBuffer()).byteLength; }
    out.push({ name, entries: keys.length, bytes });
  }
  return out;
});
log('caches:', JSON.stringify(cachesInfo));
log('total bytes:', cachesInfo.reduce((s, c) => s + c.bytes, 0));

await page.setOfflineMode(true);
await page.reload({ waitUntil: 'load', timeout: 60000 }).catch(e => log('reload err', e.message));
await new Promise(r => setTimeout(r, 4000));
const shell = await page.evaluate(() => ({ ver: (document.querySelector('.deen-version') || {}).innerText || '', text: document.body.innerText.slice(0, 70) }));
log('offline shell:', JSON.stringify(shell));

const probe = async (hash, check) => {
  await page.evaluate(h => { location.hash = h; }, hash);
  await new Promise(r => setTimeout(r, 3500));
  return await page.evaluate(check);
};
log('duas:', JSON.stringify(await probe('#/adhkar/duas', () => ({ chapters: document.querySelectorAll('.deen-chapter-head').length }))));
log('adhkar:', JSON.stringify(await probe('#/adhkar', () => ({ len: document.body.innerText.length, first: document.body.innerText.slice(0, 50) }))));
log('library:', JSON.stringify(await probe('#/library', () => ({ len: document.body.innerText.length, first: document.body.innerText.slice(0, 140) }))));
log('hadith:', JSON.stringify(await probe('#/hadith', () => ({ len: document.body.innerText.length, first: document.body.innerText.slice(0, 160) }))));
log('tafsir:', JSON.stringify(await probe('#/tafsir', () => ({ len: document.body.innerText.length, first: document.body.innerText.slice(0, 160) }))));
log('mushaf:', JSON.stringify(await probe('#/quran/mushaf', () => ({ len: document.body.innerText.length, first: document.body.innerText.slice(0, 100) }))));
await browser.close();
