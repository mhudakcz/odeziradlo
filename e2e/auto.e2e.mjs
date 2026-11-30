// End-to-end AUTOMATICKÝ režim bez jakéhokoli ručního zásahu: nahrají se snímky, klepne se jen na Start.
// Aplikace sama najde TV, narovná ji, najde text a čte. Sady: R1–R6 (fotky místnosti), L0–L4 (staré úrovně).
import { chromium } from 'playwright';
import fs from 'node:fs'; import path from 'node:path';
import { serve } from './serve.mjs';
import { levenshtein, compareKey, similarity } from '../app/js/core.js';

const truth = JSON.parse(fs.readFileSync('samples/out/truth.json', 'utf8'));
const charAcc = (t, r) => { const a = compareKey(t), b = compareKey(r); return Math.max(0, 1 - levenshtein(a, b) / a.length); };
const sets = (process.argv[2] || 'R1,R2,R3,R4,R5,R6,L0,L1,L2,L3,L4').split(',');
const shot = process.argv[3] || 'R2';
const baseUrl = process.env.ODEZ_URL || null; // např. živý web
const MANUAL = process.env.MODE === 'manual'; // srovnání: ruční režim, rohy z pravdy (snímek 0) + výchozí oblasti
const { server, url } = baseUrl ? { server: null, url: null } : await serve();
const appUrl = baseUrl || url + '/app/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const report = { url: appUrl, sets: {} };

export function score(entries) {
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
  return { lines, msgs, extra,
    dialogFound: `${lines.filter(l => l.acc >= 0.8).length}/${lines.length}`, dialogMeanAcc: +(lines.reduce((a, l) => a + l.acc, 0) / lines.length).toFixed(3),
    speakerOk: `${lines.filter(l => l.speakerOk).length}/${lines.length}`,
    phoneFound: `${msgs.filter(m => m.acc >= 0.8).length}/${msgs.length}`, phoneMeanAcc: +(msgs.reduce((a, m) => a + m.acc, 0) / msgs.length).toFixed(3),
    extraEntries: extra.length };
}

for (const set of sets) {
  const files = set.startsWith('R')
    ? truth.room.sessions.find(s => s.id === set).files.map(f => path.resolve(`samples/out/R/${set}/${f}`))
    : truth.levels[set.slice(1)].files.map(f => path.resolve(`samples/out/${set}/${f}`));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'cs-CZ' });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.error('PAGEERROR', e.message));
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !m.text().startsWith('Estimating'))) console.error('CONSOLE', m.type(), m.text()); });
  await page.addInitScript(manual => {
    if (!localStorage.getItem('odez.seeded')) {
      localStorage.setItem('odez.seeded', '1');
      localStorage.setItem('odez.settings', JSON.stringify({ intervalMs: 0, holdTicks: 1, stableFrames: 2, manual })); // výchozí = automatický režim
      if (manual) localStorage.setItem('odez.rois', JSON.stringify({ phoneOn: true }));
    }
  }, MANUAL);
  await page.goto(appUrl);
  await page.setInputFiles('#fileInput', files);
  await page.waitForFunction(() => window.odez.state.source === 'image');
  if (MANUAL) {
    const sess = set.startsWith('R') ? truth.room.sessions.find(s => s.id === set) : null;
    const corners = sess ? sess.corners[0] : truth.levels[set.slice(1)].corners, res = sess ? sess.res : truth.levels[set.slice(1)].res;
    if (corners) {
      await page.click('#btnCorners');
      const box = await page.evaluate(() => { const r = document.querySelector('#stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
      const k = Math.min(box.w / res[0], box.h / res[1]); const ox = (box.w - res[0] * k) / 2, oy = (box.h - res[1] * k) / 2;
      for (const i of [2, 0, 3, 1]) await page.mouse.click(box.x + ox + corners[i][0] * k, box.y + oy + corners[i][1] * k);
    }
  }
  const t = Date.now();
  await page.click('#btnRun'); // v automatickém režimu jediné klepnutí: Start
  if (set === shot && !MANUAL) {
    await page.waitForFunction(() => window.odez.log.entries.length >= 4 && window.odez.state.auto?.status === 'locked', null, { timeout: 300000 });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: process.env.SHOT || 'screens/07-auto-tv.png', fullPage: true });
  }
  await page.waitForFunction(() => document.body.dataset.done === '1', null, { timeout: 900000 });
  const ms = Date.now() - t;
  const entries = await page.evaluate(() => window.odez.log.entries.map(e => ({ ...e })));
  const det = await page.evaluate(() => ({ mode: window.odez.detector?.mode, last: window.odez.state.auto && { status: window.odez.state.auto.status, ms: window.odez.state.auto.ms } }));
  const r = { frames: files.length, seconds: +(ms / 1000).toFixed(1), entries: entries.length, detector: det, ...score(entries) };
  report.sets[set] = r;
  console.log(`${set}: ${r.dialogFound} replik (ø ${r.dialogMeanAcc}), mluvčí ${r.speakerOk}, SMS ${r.phoneFound} (ø ${r.phoneMeanAcc}), navíc ${r.extraEntries}, ${r.seconds}s, detektor ${det.mode}`);
  await ctx.close();
}
fs.mkdirSync('reports', { recursive: true });
fs.writeFileSync(process.env.REPORT || 'reports/auto-e2e.json', JSON.stringify(report, null, 1));
await browser.close(); server?.close();
