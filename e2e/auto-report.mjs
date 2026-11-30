// Sestaví reports/AUTO.md: detekce TV (IoU) + end-to-end automatický režim vs. ruční rohy.
import fs from 'node:fs';
const J = f => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
const det = J('reports/detect.json'), auto = J('reports/auto-e2e.json'), man = J('reports/manual-e2e.json'), old = J('reports/e2e-manual-puvodni.json');
const pct = v => v == null ? '–' : (v * 100).toFixed(1) + ' %';
let md = '# Automatický režim – výsledky\n\nVše na syntetických „fotkách z mobilu“ (samples/gen.py), headless Chrome. Automatický režim = žádné ruční zadání, jen Start.\n\n';
if (det) {
  md += '## Detekce TV (IoU čtyřúhelníku proti pravdě)\n\n';
  const s = det.singleStats;
  md += `**60 náhodných fotek místnosti, každá zvlášť bez historie:** průměr ${s.mean.toFixed(3)}, medián ${s.median.toFixed(3)}, IoU ≥ 0,9: ${pct(s.ge90)}, ≥ 0,8: ${pct(s.ge80)}, nenalezeno: ${s.miss}× · ${s.msMean} ms/snímek (plné hledání, desktop Chrome)\n\n`;
  md += '| Sezení (25 snímků, se sledováním) | ø IoU | medián | IoU ≥ 0,9 | zamčeno od snímku | ms/snímek (ø) | ms – jen ověření |\n|---|---|---|---|---|---|---|\n';
  for (const r of det.sessions) md += `| ${r.id} ${r.name} | ${r.mean.toFixed(3)} | ${r.median.toFixed(3)} | ${pct(r.ge90)} | ${r.firstLock + 1}. | ${r.msMean} | ${r.msVerified} |\n`;
  md += '\n| Staré úrovně (fotka TV, jednotlivě) | ø IoU | IoU ≥ 0,9 |\n|---|---|---|\n';
  for (const r of det.levels) md += `| L${r.level} | ${r.mean.toFixed(3)} | ${pct(r.ge90)} |\n`;
  md += `\nČisté screenshoty bez TV (L0): detektor „něco“ našel v ${det.L0found} snímků (pak čte nalezenou plochu – u screenshotu skoro celý obraz, neškodí).\n\n`;
  const bad = det.single.filter(x => x.iou < 0.9);
  if (bad.length) md += 'Fotky s IoU < 0,9: ' + bad.map(b => `${b.file} (${b.iou}; natočení ${b.yaw}°, TV ${Math.round(b.frac * 100)} % šířky, ${b.extra.join('+') || 'bez rušení'})`).join(', ') + '\n\n';
}
md += '## End-to-end: přečtený dialog a SMS\n\nZnaky = průměrná znaková přesnost nejlepšího záznamu k repliky (8 replik, 3 SMS). „Nalezeno“ = repliky s přesností ≥ 80 %.\n\n';
md += '| Sada | Auto: repliky | Auto: znaky | Auto: SMS | Auto: čas | Ruční rohy: repliky | Ruční: znaky | Ruční: SMS |\n|---|---|---|---|---|---|---|---|\n';
const sets = Object.keys(auto?.sets || {});
for (const k of sets) {
  const a = auto.sets[k];
  const m = man?.sets?.[k] || (k.startsWith('L') && old?.levels?.[k.slice(1)]) || null;
  md += `| ${k} | ${a.dialogFound} | ${pct(a.dialogMeanAcc)} | ${a.phoneFound} (${pct(a.phoneMeanAcc)}) | ${a.seconds} s | ${m ? m.dialogFound : '–'} | ${m ? pct(m.dialogMeanAcc) : '–'} | ${m ? `${m.phoneFound} (${pct(m.phoneMeanAcc)})` : '–'} |\n`;
}
md += '\nRuční rohy: u R1–R6 = stejná aplikace v ručním režimu s rohy z pravdy (snímek 0) a výchozími oblastmi; u L0–L4 = původní výsledek ručního režimu před touto změnou (reports/e2e-manual-puvodni.json).\n\n';
md += '## Ukázky (automatický režim)\n\n';
for (const k of sets) {
  const a = auto.sets[k];
  md += `### ${k}\n\n` + a.lines.map(l => `- ${pct(l.acc)} — ${l.read}`).join('\n') + '\n' + a.msgs.map(l => `- SMS ${pct(l.acc)} — ${l.read}`).join('\n') + '\n\n';
}
fs.writeFileSync('reports/AUTO.md', md);
console.log(md.slice(0, 4000));
