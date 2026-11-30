// Benchmark detekce TV: IoU nalezeného čtyřúhelníku proti pravdě (rohy aktivní plochy obrazovky).
// a) 60 náhodných fotek místnosti (jednotlivě), b) 6 sezení po 25 snímcích se sledováním, c) staré úrovně L1–L4.
import { chromium } from 'playwright';
import fs from 'node:fs';
import { serve } from './serve.mjs';
const truth = JSON.parse(fs.readFileSync('samples/out/truth.json', 'utf8'));
const { server, url } = await serve();
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const page = await browser.newPage();
await page.goto(url + '/samples/detect.html'); await page.waitForFunction(() => window.ready);
const norm = (c, res) => c.map(([x, y]) => [x / res[0], y / res[1]]);
const stats = arr => {
  const v = arr.slice().sort((a, b) => a - b), n = v.length, m = v.reduce((a, b) => a + b, 0) / n;
  return { n, mean: +m.toFixed(3), median: +v[n >> 1].toFixed(3), ge90: +(v.filter(x => x >= 0.9).length / n).toFixed(3), ge80: +(v.filter(x => x >= 0.8).length / n).toFixed(3), miss: v.filter(x => x === 0).length };
};
const report = { single: [], sessions: [], levels: [] };
// a) náhodné fotky
const ious = [], ms = [];
for (const d of truth.room.detect) {
  const r = await page.evaluate(a => window.single(...a), [`out/R/D/${d.file}`, norm(d.corners, d.res)]);
  ious.push(r.iou); ms.push(r.ms);
  report.single.push({ file: d.file, iou: +r.iou.toFixed(3), extra: d.params.extra, yaw: +d.params.yaw.toFixed(0), frac: +d.params.frac.toFixed(2), blur: +d.params.blur.toFixed(1), glare: +d.params.glare.toFixed(2), info: r.info });
}
report.singleStats = { ...stats(ious), msMean: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1) };
console.log('náhodné fotky', JSON.stringify(report.singleStats));
// b) sezení se sledováním
for (const s of truth.room.sessions) {
  const out = await page.evaluate(a => window.session(...a), [s.files.map(f => `out/R/${s.id}/${f}`), s.corners.map(c => norm(c, s.res))]);
  const st = stats(out.map(o => o.iou));
  const row = { id: s.id, name: s.name, ...st, locked: out.filter(o => o.status === 'locked').length, frames: out.length,
    firstLock: out.findIndex(o => o.status === 'locked'), msMean: +(out.reduce((a, o) => a + o.ms, 0) / out.length).toFixed(1),
    msVerified: +(out.filter(o => o.verified).reduce((a, o) => a + o.ms, 0) / Math.max(1, out.filter(o => o.verified).length)).toFixed(1) };
  report.sessions.push(row); console.log(JSON.stringify(row));
}
// c) staré úrovně (1 fotka na snímek, pevné rohy)
for (const lv of [1, 2, 3, 4]) {
  const L = truth.levels[lv]; const v = [];
  for (const f of L.files) v.push((await page.evaluate(a => window.single(...a), [`out/L${lv}/${f}`, norm(L.corners, L.res)])).iou);
  const row = { level: lv, ...stats(v) }; report.levels.push(row); console.log(JSON.stringify(row));
}
// L0 = čisté screenshoty bez TV: kolikrát detektor „něco“ našel
let fp = 0; for (const f of truth.levels[0].files) if ((await page.evaluate(a => window.single(...a), [`out/L0/${f}`, null])).found) fp++;
report.L0found = `${fp}/${truth.levels[0].files.length}`; console.log('L0 (bez TV) nalezeno', report.L0found);
fs.writeFileSync('reports/detect.json', JSON.stringify(report, null, 1));
await browser.close(); server.close();
