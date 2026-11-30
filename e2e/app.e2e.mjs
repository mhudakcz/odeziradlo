// End-to-end test RUČNÍHO režimu v headless Chrome: testovací režim (nahrané snímky), klepnutí 4 rohů TV,
// OCR → stabilizace → deduplikace → záznam, pak „Pauza – shrň“ s mockovaným LLM a bez klíče.
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path';
import { serve } from './serve.mjs';
import { levenshtein, compareKey, similarity } from '../app/js/core.js';

const truth = JSON.parse(fs.readFileSync('samples/out/truth.json', 'utf8'));
const levels = (process.argv[2] || '0,1,2,3,4').split(',').map(Number);
const charAcc = (t, r) => { const a = compareKey(t), b = compareKey(r); return Math.max(0, 1 - levenshtein(a, b) / a.length); };
const SHOTS = 'screens'; fs.mkdirSync(SHOTS, { recursive: true });
const { server, url } = await serve();
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const report = { levels: {} };

async function newPage() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('PAGEERROR', e.message));
  await page.addInitScript(() => {
    if (!localStorage.getItem('odez.seeded')) {
      localStorage.setItem('odez.seeded', '1');
      localStorage.setItem('odez.settings', JSON.stringify({ intervalMs: 0, holdTicks: 1, stableFrames: 2, manual: true })); // ruční režim (srovnání)
      localStorage.setItem('odez.rois', JSON.stringify({ phoneOn: true }));
    }
  });
  await page.goto(url + '/app/');
  return { ctx, page };
}
async function tapCorners(page, corners, res) {
  await page.click('#btnCorners');
  const box = await page.evaluate(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const k = Math.min(box.w / res[0], box.h / res[1]); const ox = (box.w - res[0] * k) / 2, oy = (box.h - res[1] * k) / 2;
  for (const i of [2, 0, 3, 1]) // schválně v náhodném pořadí
    await page.mouse.click(box.x + ox + corners[i][0] * k, box.y + oy + corners[i][1] * k);
}

for (const lv of levels) {
  const L = truth.levels[lv];
  const { ctx, page } = await newPage();
  if (lv === levels[0]) await page.screenshot({ path: `${SHOTS}/01-start.png` });
  const files = L.files.map(f => path.resolve(`samples/out/L${lv}/${f}`));
  await page.setInputFiles('#fileInput', files);
  await page.waitForFunction(() => !!window.odez.state.source);
  if (L.corners) await tapCorners(page, L.corners, L.res);
  if (lv === 3) await page.screenshot({ path: `${SHOTS}/02-rohy-tv-a-oblasti.png` });
  const t = Date.now();
  await page.click('#btnRun');
  if (lv === 3) {
    await page.waitForFunction(() => window.odez.log.entries.length >= 3, null, { timeout: 120000 });
    await page.evaluate(() => document.querySelector('.debug').open = true);
    await page.screenshot({ path: `${SHOTS}/03-cteni-a-zaznam.png`, fullPage: true });
    await page.evaluate(() => document.querySelector('.debug').open = false);
  }
  await page.waitForFunction(() => document.body.dataset.done === '1', null, { timeout: 600000 });
  const ms = Date.now() - t;
  const entries = await page.evaluate(() => window.odez.log.entries.map(e => ({ ...e })));
  // vyhodnocení
  const dlg = entries.filter(e => e.source === 'dialog'), ph = entries.filter(e => e.source === 'phone');
  const used = new Set();
  const lines = truth.dialog.map(tl => {
    let best = null, acc = 0;
    for (const e of dlg) { const a = charAcc(tl.text, e.text); if (a > acc) { acc = a; best = e; } }
    if (best && acc >= 0.6) used.add(best.id);
    return { truth: `${tl.speaker}: ${tl.text}`, read: best ? `${best.speaker || '∅'}: ${best.text}` : '(nic)', acc: +acc.toFixed(3),
      speakerOk: !!best?.speaker && similarity(best.speaker, tl.speaker) >= 0.7 };
  });
  const msgs = truth.phone.messages.map(m => {
    let best = null, acc = 0;
    for (const e of ph) { const a = charAcc(m, e.text); if (a > acc) { acc = a; best = e; } }
    if (best && acc >= 0.6) used.add(best.id);
    return { truth: m, read: best ? `${best.sender || '?'}: ${best.text}` : '(nic)', acc: +acc.toFixed(3) };
  });
  const extra = entries.filter(e => !used.has(e.id)).map(e => `${e.source}: ${e.text}`);
  const found = lines.filter(l => l.acc >= 0.8).length;
  const r = {
    frames: files.length, seconds: +(ms / 1000).toFixed(1), entries: entries.length,
    dialogFound: `${found}/${lines.length}`, dialogMeanAcc: +(lines.reduce((a, l) => a + l.acc, 0) / lines.length).toFixed(3),
    speakerOk: `${lines.filter(l => l.speakerOk).length}/${lines.length}`,
    phoneFound: `${msgs.filter(m => m.acc >= 0.8).length}/${msgs.length}`, phoneMeanAcc: +(msgs.reduce((a, m) => a + m.acc, 0) / msgs.length).toFixed(3),
    extraEntries: extra.length, lines, msgs, extra,
  };
  report.levels[lv] = r;
  console.log(`L${lv}: ${r.dialogFound} replik (ø ${r.dialogMeanAcc}), mluvčí ${r.speakerOk}, SMS ${r.phoneFound} (ø ${r.phoneMeanAcc}), navíc ${r.extraEntries}, ${r.seconds}s`);

  if (lv === 2) {
    // --- shrnutí bez klíče ---
    await page.click('#btnPause');
    await page.waitForSelector('#summaryBody .note');
    await page.screenshot({ path: `${SHOTS}/05-shrnuti-bez-klice.png` });
    await page.click('#btnCloseSummary');
    // --- nastavení přes UI + mock LLM ---
    await page.click('#btnSettings');
    await page.fill('[name=apiKey]', 'TEST-KEY-NOT-REAL');
    await page.fill('[name=endpoint]', 'https://llm.mock.invalid/v1');
    await page.screenshot({ path: `${SHOTS}/06-nastaveni.png` });
    await page.click('#settingsForm button[value=save]');
    let seenReq = null;
    await page.route('https://llm.mock.invalid/**', async route => {
      const body = JSON.parse(route.request().postData()); seenReq = { url: route.request().url(), auth: route.request().headers().authorization, body };
      const ids = [...body.messages[1].content.matchAll(/^#(\d+) /gm)].map(m => +m[1]);
      const content = JSON.stringify({
        shrnuti: 'Mira tě budí: starosta Toma tě chce hned vidět, protože se v noci zřítil starý most do lesa. Vesnici dochází zásoby – máš přinést tři pytle mouky z mlýna a dávat pozor u řeky, kde se po setmění objevují vlci. Mira na tebe počká v hostinci. Pak Lucia s Jasonem shání nenápadné auto a sejdou se v přístavu.',
        ukoly: ['Přines 3 pytle mouky z mlýna', 'Nezapomeň lucernu', 'Sejdi se s převozníkem na molu 9 po půlnoci (jen hotovost)'],
        zpravy: [{ od: 'Cal', cs: 'Hele, ten chlap s lodí chce jen hotovost. Sejdi se s ním na molu 9 po půlnoci. A Jasonova bratrance už nevoď.', co_chce: 'schůzka na molu 9, vzít hotovost' }],
        preklad: ids.map(id => ({ id, kdo: null, cs: `(mock překlad řádku #${id})` })),
      });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { content } }] }) });
    });
    await page.click('#btnPause');
    await page.waitForSelector('#sumText', { timeout: 20000 });
    await page.screenshot({ path: `${SHOTS}/04-shrnuti-llm-mock.png` });
    await page.click('#btnCloseSummary');
    report.llmMock = { url: seenReq.url, authHeaderSent: seenReq.auth === 'Bearer TEST-KEY-NOT-REAL', model: seenReq.body.model,
      promptPreview: seenReq.body.messages[1].content.slice(0, 600) };
    const ls = await page.evaluate(() => Object.keys(localStorage));
    report.llmMock.localStorageKeys = ls;
    console.log('LLM mock OK:', report.llmMock.authHeaderSent, seenReq.url);
  }
  await ctx.close();
}

// --- video soubor (L2 → webm) ---
if (fs.existsSync('samples/out/L2.webm')) {
  const { ctx, page } = await newPage();
  await page.setInputFiles('#fileInput', path.resolve('samples/out/L2.webm'));
  await page.waitForFunction(() => !!window.odez.state.source);
  await tapCorners(page, truth.levels[2].corners, truth.levels[2].res);
  await page.click('#btnRun');
  await page.waitForFunction(() => document.body.dataset.done === '1', null, { timeout: 300000 });
  const entries = await page.evaluate(() => window.odez.log.entries.map(e => `${e.source}|${e.speaker || e.sender || ''}|${e.text}`));
  report.video = { entries: entries.length, sample: entries };
  console.log(`Video L2: ${entries.length} řádků`);
  await ctx.close();
}
fs.writeFileSync(`reports/e2e${process.argv[2] ? '-' + process.argv[2].replace(/,/g, '') : ''}.json`, JSON.stringify(report, null, 1));
await browser.close(); server.close();
