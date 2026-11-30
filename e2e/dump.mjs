import { chromium } from 'playwright'; import fs from 'node:fs'; import { serve } from '/workspace/odeziradlo/e2e/serve.mjs';
const truth = JSON.parse(fs.readFileSync('samples/out/truth.json','utf8'));
const { server, url } = await serve(); const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await b.newPage(); await p.goto(url + '/samples/bench.html'); await p.waitForFunction(() => window.ready);
const [lv, idx, key, mode, inv] = process.argv.slice(2);
const L = truth.levels[lv];
const r = await p.evaluate(a => window.ocr(...a), [`out/L${lv}/${L.files[+idx]}`, key, truth.roi[key], L.corners, true, mode, inv === '1']);
fs.writeFileSync(`/tmp/d_${lv}_${idx}_${key}_${mode}_${inv}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
console.log(r.conf, JSON.stringify(r.raw)); await b.close(); server.close();
