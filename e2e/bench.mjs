// OCR přesnost podle úrovně zhoršení × předzpracování × narovnání perspektivy.
// Pro každý režim se zkusí obě polarity a vezme se ta s vyšší jistotou OCR (stejně jako kalibrace v aplikaci).
import { chromium } from 'playwright';
import fs from 'node:fs';
import { serve } from './serve.mjs';
import { levenshtein, compareKey, similarity, ocrScore } from '../app/js/core.js';

const truth = JSON.parse(fs.readFileSync('samples/out/truth.json', 'utf8'));
export const charAcc = (t, r) => { const a = compareKey(t), b = compareKey(r); return Math.max(0, 1 - levenshtein(a, b) / a.length); };
const wordAcc = (t, r) => { const tw = compareKey(t).split(' '), rw = new Set(compareKey(r).split(' ')); return tw.filter(w => rw.has(w)).length / tw.length; };
const spkOk = (t, r) => !!r && similarity(t, r) >= 0.7;

const { server, url } = await serve();
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true });
const page = await browser.newPage();
await page.goto(url + '/samples/bench.html'); await page.waitForFunction(() => window.ready);

const dialogFrames = [], seen = new Set();
truth.frameTruth.forEach((f, i) => { if (f.full && !seen.has(f.text)) { seen.add(f.text); dialogFrames.push(i); } });
const phoneFrame = truth.frameTruth.findLastIndex(f => f.phone.length === 3);
const MODES = ['adaptive', 'otsu', 'gray'];
const levels = process.argv[2] ? process.argv[2].split(',').map(Number) : [0, 1, 2, 3, 4];
const ocr = (lv, i, key, deskew, mode, invert) => page.evaluate(a => window.ocr(...a).then(x => ({ ...x, png: undefined })),
  [`out/L${lv}/${truth.levels[lv].files[i]}`, key, truth.roi[key], truth.levels[lv].corners, deskew, mode, invert]);

const rows = [], examples = {};
for (const lv of levels) {
  for (const deskew of lv ? [true, false] : [false]) {
    // raw[mode] = [{frame, cands:[{inv, r}]}]
    const agg = {}; for (const m of [...MODES, 'ensemble']) agg[m] = { ca: 0, wa: 0, spk: 0, reads: [], phone: null };
    for (const i of [...dialogFrames, phoneFrame]) {
      const key = i === phoneFrame ? 'phone' : 'dialog'; const ft = truth.frameTruth[i];
      const all = [];
      for (const mode of MODES) {
        const c = [];
        for (const inv of [false, true]) c.push({ mode, inv, r: await ocr(lv, i, key, deskew, mode, inv) });
        const sc = x => ocrScore(x.r.conf, x.r.raw); const best = c.sort((a, b) => sc(b) - sc(a))[0]; all.push(best);
        score(agg[mode], best, key, ft);
      }
      score(agg.ensemble, all.sort((a, b) => ocrScore(b.r.conf, b.r.raw) - ocrScore(a.r.conf, a.r.raw))[0], key, ft);
    }
    for (const [mode, a] of Object.entries(agg)) {
      const n = dialogFrames.length, msgs = truth.phone.messages;
      const pb = a.phone.parsed.bubbles;
      const pAcc = msgs.map(m => Math.max(0, ...pb.map(b => charAcc(m, b)))).reduce((x, y) => x + y, 0) / msgs.length;
      const row = { level: lv, deskew, mode, dialogCharAcc: +(a.ca / n).toFixed(3), dialogWordAcc: +(a.wa / n).toFixed(3),
        speakerAcc: +(a.spk / n).toFixed(3), phoneCharAcc: +pAcc.toFixed(3), phoneSender: a.phone.parsed.sender, phoneBubbles: pb.length };
      rows.push(row); console.log(JSON.stringify(row));
      examples[`L${lv}-${mode}-${deskew ? 'deskew' : 'nodeskew'}`] = { dialog: a.reads, phone: { ...a.phone.parsed, pick: a.phone.pick } };
    }
  }
}
function score(a, best, key, ft) {
  const p = best.r.parsed, pick = `${best.mode}${best.inv ? '/inv' : ''} conf ${Math.round(best.r.conf)}`;
  if (key === 'phone') { a.phone = { parsed: p, pick }; return; }
  a.ca += charAcc(ft.text, p.text); a.wa += wordAcc(ft.text, p.text); a.spk += spkOk(ft.speaker, p.speaker) ? 1 : 0;
  a.reads.push({ truth: `${ft.speaker}: ${ft.text}`, read: `${p.speaker || '∅'}: ${p.text}`, acc: +charAcc(ft.text, p.text).toFixed(3), pick });
}
fs.mkdirSync('reports', { recursive: true });
fs.writeFileSync(`reports/bench${process.argv[2] ? '-' + process.argv[2].replace(/,/g, '') : ''}.json`, JSON.stringify({ rows, examples }, null, 1));
await browser.close(); server.close();
