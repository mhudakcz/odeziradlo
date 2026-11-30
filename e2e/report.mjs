// Souhrn výsledků → reports/RESULTS.md
import fs from 'node:fs';
const b = JSON.parse(fs.readFileSync('reports/bench.json', 'utf8'));
const e = JSON.parse(fs.readFileSync('reports/e2e.json', 'utf8'));
const truth = JSON.parse(fs.readFileSync('samples/out/truth.json', 'utf8'));
const pct = x => (x * 100).toFixed(1) + ' %';
let md = '# Výsledky testů\n\n## Benchmark OCR (jeden snímek na repliku, 8 replik + 1 snímek telefonu se 3 zprávami)\n\n';
md += '| Úroveň | Narovnání | Režim | Znaky dialog | Slova dialog | Mluvčí | Znaky SMS |\n|---|---|---|---|---|---|---|\n';
for (const r of b.rows) md += `| L${r.level} | ${r.level ? (r.deskew ? 'homografie' : 'jen výřez') : '–'} | ${r.mode} | ${pct(r.dialogCharAcc)} | ${pct(r.dialogWordAcc)} | ${pct(r.speakerAcc)} | ${pct(r.phoneCharAcc)} |\n`;
md += '\nParametry úrovní: ' + Object.entries(truth.levels).filter(([k]) => +k).map(([k, v]) => `L${k} ${v.res.join('×')}, skew ${v.params.skew}, rot ${v.params.rot}°, blur ${v.params.blur}, šum ${v.params.noise}, moaré ${v.params.moire}, odlesk ${v.params.glare}, JPEG q${v.params.jpeg}`).join('; ') + '\n';
md += '\n## Celá aplikace (E2E, testovací režim, 25 snímků na úroveň, stabilizace N=2)\n\n| Úroveň | Repliky ≥80 % | Ø přesnost znaků | Mluvčí | SMS ≥80 % | Řádky navíc | Čas |\n|---|---|---|---|---|---|---|\n';
for (const [lv, r] of Object.entries(e.levels)) md += `| L${lv} | ${r.dialogFound} | ${pct(r.dialogMeanAcc)} | ${r.speakerOk} | ${r.phoneFound} | ${r.extraEntries} | ${r.seconds} s |\n`;
for (const [lv, r] of Object.entries(e.levels)) {
  md += `\n### L${lv} – přečteno vs. pravda\n\n`;
  for (const l of r.lines) md += `- ${pct(l.acc)} — **čteno:** ${l.read}  \n  **pravda:** ${l.truth}\n`;
  for (const m of r.msgs) md += `- SMS ${pct(m.acc)} — **čteno:** ${m.read}  \n  **pravda:** Cal: ${m.truth}\n`;
  if (r.extra.length) md += `- navíc: ${r.extra.map(x => '`' + x + '`').join(', ')}\n`;
}
if (e.video) md += `\n## Video (L2 jako webm, krokování 0,5 s)\n\n${e.video.entries} řádků:\n\n${e.video.sample.map(s => '- ' + s).join('\n')}\n`;
if (e.llmMock) md += `\n## LLM (mock)\n\nPožadavek šel na \`${e.llmMock.url}\`, hlavička Authorization odeslána: ${e.llmMock.authHeaderSent}, model ${e.llmMock.model}.\nUkázka promptu:\n\n\`\`\`\n${e.llmMock.promptPreview}\n\`\`\`\n`;
fs.writeFileSync('reports/RESULTS.md', md); console.log('ok');
