import { Stabilizer, MultiStabilizer, DialogueLog, PauseDetector, cleanOcrBlock, parsePhoneScreen, ocrScore, phoneTextFromBlocks,
  homography, orderCorners, applyH, fmtTime } from './core.js';
import { preprocess, toRGBA } from './imageproc.js';
import { summarize, fallbackTranslate } from './llm.js';
import { createDetector } from './detector.js';

const $ = s => document.querySelector(s);
const LS = { settings: 'odez.settings', rois: 'odez.rois', corners: 'odez.corners' };
const DEFAULTS = { apiKey: '', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini', windowMin: 10,
  autoPauseSec: 0, stableFrames: 2, intervalMs: 300, manual: false, phoneAuto: true, mode: 'auto', scale: 2, sharpen: true, holdTicks: 2, videoStep: 0.5, minConf: 30 };
const DEFAULT_ROIS = { dialog: { x: .05, y: .62, w: .90, h: .36 }, phone: { x: .69, y: .04, w: .27, h: .63 }, phoneOn: false };

const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k) || '{}') }; } catch { return { ...d }; } };
let settings = load(LS.settings, DEFAULTS);
let rois = load(LS.rois, DEFAULT_ROIS);
let corners = JSON.parse(localStorage.getItem(LS.corners) || 'null'); // 4× [x,y] v 0..1 zdroje
const saveRois = () => localStorage.setItem(LS.rois, JSON.stringify(rois));

const video = $('#video'), still = $('#still'), overlay = $('#overlay'), stage = $('#stage');
const log = new DialogueLog();
let stabD, stabP, pause;
const t0 = Date.now();
const state = { auto: null, source: null, running: false, cornerMode: false, cornerPts: [], queue: [], qi: 0, hold: 0,
  fileVideo: false, done: false, lastSummaryT: 0, prevSummary: '', ticks: 0, busy: false };
function resetPipelines() {
  stabD = new Stabilizer({ frames: +settings.stableFrames, threshold: 0.82 });
  stabP = new MultiStabilizer({ frames: +settings.stableFrames, threshold: 0.8 });
  pause = new PauseDetector({ idleMs: +settings.autoPauseSec * 1000 });
}
resetPipelines();

const setStatus = t => { $('#status').textContent = t; };

// ---------- zdroj obrazu ----------
function srcEl() { return state.source === 'image' ? still : video; }
function srcSize() {
  const el = srcEl();
  return state.source === 'image' ? { w: still.naturalWidth, h: still.naturalHeight } : { w: video.videoWidth, h: video.videoHeight };
}
function contentRect() {
  const r = stage.getBoundingClientRect(), s = srcSize();
  if (!s.w) return { ox: 0, oy: 0, dw: r.width, dh: r.height, r };
  const k = Math.min(r.width / s.w, r.height / s.h);
  const dw = s.w * k, dh = s.h * k;
  return { ox: (r.width - dw) / 2, oy: (r.height - dh) / 2, dw, dh, r };
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus('Kamera tu nejde – je potřeba HTTPS (nebo localhost).'); return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    stopSources();
    video.srcObject = stream; video.hidden = false; still.hidden = true;
    await video.play();
    state.source = 'camera'; state.fileVideo = false;
    ready('Kamera běží.');
    setAutoStatus(isAuto() ? 'Hledám TV…' : 'Kamera běží. Nastav rohy TV a oblast titulků.', 'warn');
  } catch (e) { setStatus('Kamera nepovolena: ' + e.message); }
}
function stopSources() {
  if (video.srcObject) { video.srcObject.getTracks().forEach(t => t.stop()); video.srcObject = null; }
  video.pause(); video.removeAttribute('src');
}
async function loadFiles(files) {
  files = [...files]; if (!files.length) return;
  stopSources(); state.done = false; document.body.dataset.done = '0';
  const vid = files.find(f => f.type.startsWith('video/'));
  if (vid) {
    video.srcObject = null; video.src = URL.createObjectURL(vid); video.hidden = false; still.hidden = true;
    video.loop = false; video.muted = true;
    await new Promise(r => video.onloadeddata = r);
    state.source = 'filevideo'; state.fileVideo = true;
    ready(`Testovací video: ${vid.name}`);
    setAutoStatus('Video načteno – klepni na Start.');
  } else {
    state.queue = files.filter(f => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name)).map(f => URL.createObjectURL(f));
    state.qi = 0; state.hold = 0;
    await showStill(state.queue[0]);
    state.source = 'image';
    ready(`Testovací obrázky: ${state.queue.length}`);
    setAutoStatus('Soubor načten – klepni na Start.');
  }
}
function showStill(url) {
  return new Promise(r => { still.onload = () => r(); still.src = url; still.hidden = false; video.hidden = true; });
}
function ready(msg) {
  $('#stageHint').hidden = true; $('#btnRun').disabled = false; setStatus(msg); drawOverlay();
}
const isAuto = () => !settings.manual;
function syncMode() {
  document.querySelector('.manual-tools').hidden = isAuto();
  if (isAuto()) setCornerMode(false);
  drawOverlay();
}
// stavový řádek pod tlačítkem Start
function setAutoStatus(text, cls = '') { const el = $('#autoStatus'); el.textContent = text; el.className = 'auto-status ' + cls; }

// ---------- geometrie: obrazovka (0..1) ↔ zdroj ----------
const UNIT = [[0, 0], [1, 0], [1, 1], [0, 1]];
function Hfor(w, h) { return corners ? homography(UNIT, corners.map(([x, y]) => [x * w, y * h])) : null; }
function screenToSrc(u, v, w, h) { const H = Hfor(w, h); return H ? applyH(H, u, v) : [u * w, v * h]; }
function srcToScreen(x, y, w, h) {
  if (!corners) return [x / w, y / h];
  return applyH(homography(corners.map(([a, b]) => [a * w, b * h]), UNIT), x, y);
}
function pointerToSrc(ev) {
  const { ox, oy, dw, dh, r } = contentRect(), s = srcSize();
  return [(ev.clientX - r.left - ox) / dw * s.w, (ev.clientY - r.top - oy) / dh * s.h];
}

function drawOverlay() {
  const dpr = devicePixelRatio || 1, r = stage.getBoundingClientRect();
  overlay.width = r.width * dpr; overlay.height = r.height * dpr;
  const c = overlay.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, r.width, r.height);
  const s = srcSize(); if (!s.w) return;
  const { ox, oy, dw, dh } = contentRect();
  const toDisp = ([x, y]) => [ox + x / s.w * dw, oy + y / s.h * dh];
  if (corners) {
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.setLineDash([6, 4]); c.lineWidth = 2; c.beginPath();
    corners.forEach(([x, y], i) => { const [a, b] = toDisp([x * s.w, y * s.h]); i ? c.lineTo(a, b) : c.moveTo(a, b); });
    c.closePath(); c.stroke(); c.setLineDash([]);
  }
  for (const pt of state.cornerPts) { const [a, b] = toDisp(pt); c.fillStyle = '#ffd34d'; c.beginPath(); c.arc(a, b, 7, 0, 7); c.fill(); }
  const quad = (roi, color, label, map) => {
    const pts = [[roi.x, roi.y], [roi.x + roi.w, roi.y], [roi.x + roi.w, roi.y + roi.h], [roi.x, roi.y + roi.h]]
      .map(([u, v]) => toDisp(map ? map(u, v) : screenToSrc(u, v, s.w, s.h)));
    c.strokeStyle = color; c.lineWidth = 3; c.fillStyle = color + '22'; c.beginPath();
    pts.forEach(([a, b], i) => i ? c.lineTo(a, b) : c.moveTo(a, b)); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = color; c.fillRect(pts[2][0] - 9, pts[2][1] - 9, 18, 18);
    c.font = '600 13px system-ui'; c.fillText(label, pts[0][0] + 4, pts[0][1] - 6);
  };
  if (isAuto()) {
    const a = state.auto; if (!a) return;
    let map = (u, v) => [u * s.w, v * s.h];
    if (a.quad) {
      const Hq = homography(UNIT, a.quad.map(([x, y]) => [x * s.w, y * s.h]));
      map = (u, v) => applyH(Hq, u, v);
      const locked = a.status === 'locked';
      c.strokeStyle = locked ? '#3ddc6e' : '#ffd34d'; c.lineWidth = locked ? 4 : 3; c.setLineDash(locked ? [] : [8, 6]);
      c.beginPath(); a.quad.forEach(([x, y], i) => { const [p, q] = toDisp([x * s.w, y * s.h]); i ? c.lineTo(p, q) : c.moveTo(p, q); });
      c.closePath(); c.stroke(); c.setLineDash([]);
      const [lx, ly] = toDisp([a.quad[0][0] * s.w, a.quad[0][1] * s.h]);
      c.fillStyle = c.strokeStyle; c.font = '700 14px system-ui'; c.fillText(locked ? 'TV ✓' : 'TV?', lx + 4, Math.max(14, ly - 6));
    }
    if (a.rois?.dialog) quad(a.rois.dialog, '#ffd34d', 'Titulky', map);
    if (a.rois?.phone && settings.phoneAuto) quad(a.rois.phone, '#4de0ff', 'Telefon', map);
    return;
  }
  quad(rois.dialog, '#ffd34d', 'Titulky');
  if (rois.phoneOn) quad(rois.phone, '#4de0ff', 'Telefon');
}
new ResizeObserver(drawOverlay).observe(stage);

// tažení/změna velikosti ROI, klepání rohů
let drag = null;
overlay.addEventListener('pointerdown', ev => {
  const s = srcSize(); if (!s.w || isAuto()) return;
  const p = pointerToSrc(ev);
  if (state.cornerMode) {
    state.cornerPts.push(p);
    if (state.cornerPts.length === 4) {
      corners = orderCorners(state.cornerPts).map(([x, y]) => [x / s.w, y / s.h]);
      localStorage.setItem(LS.corners, JSON.stringify(corners));
      state.cornerPts = []; setCornerMode(false); resetCalib();
      setStatus('Perspektiva narovnána. Oblasti jsou teď v souřadnicích obrazovky TV.');
    }
    drawOverlay(); return;
  }
  const [u, v] = srcToScreen(p[0], p[1], s.w, s.h);
  const order = rois.phoneOn ? ['phone', 'dialog'] : ['dialog'];
  for (const k of order) {
    const r = rois[k];
    if (Math.abs(u - (r.x + r.w)) < .05 && Math.abs(v - (r.y + r.h)) < .06) { drag = { k, mode: 'size', u, v, r0: { ...r } }; break; }
    if (u > r.x && u < r.x + r.w && v > r.y && v < r.y + r.h) { drag = { k, mode: 'move', u, v, r0: { ...r } }; break; }
  }
  if (drag) overlay.setPointerCapture(ev.pointerId);
});
overlay.addEventListener('pointermove', ev => {
  if (!drag) return; const s = srcSize(); const p = pointerToSrc(ev);
  const [u, v] = srcToScreen(p[0], p[1], s.w, s.h); const r = rois[drag.k], r0 = drag.r0;
  const cl = (x, a, b) => Math.min(b, Math.max(a, x));
  if (drag.mode === 'move') { r.x = cl(r0.x + u - drag.u, 0, 1 - r.w); r.y = cl(r0.y + v - drag.v, 0, 1 - r.h); }
  else { r.w = cl(r0.w + u - drag.u, .05, 1 - r.x); r.h = cl(r0.h + v - drag.v, .04, 1 - r.y); }
  drawOverlay();
});
overlay.addEventListener('pointerup', () => { if (drag) { drag = null; saveRois(); resetCalib(); } });

function setCornerMode(on) {
  state.cornerMode = on; state.cornerPts = [];
  $('#btnCorners').classList.toggle('active', on); $('#cornerHint').hidden = !on;
}
$('#btnCorners').onclick = () => {
  if (state.cornerMode) { setCornerMode(false); drawOverlay(); return; }
  if (corners && confirm('Zrušit narovnání perspektivy a klepnout rohy znovu?')) {
    corners = null; localStorage.removeItem(LS.corners);
  }
  setCornerMode(true); drawOverlay();
};
$('#btnPhoneRoi').onclick = () => {
  rois.phoneOn = !rois.phoneOn; saveRois(); syncPhoneBtn(); drawOverlay();
};
const syncPhoneBtn = () => $('#btnPhoneRoi').setAttribute('aria-pressed', String(!!rois.phoneOn));
syncPhoneBtn();

// ---------- OCR ----------
let workers = null;
async function getWorkers() {
  if (workers) return workers;
  setStatus('Načítám OCR (poprvé ~7 MB)…');
  const base = new URL('./', location.href).href;
  const mk = async psm => {
    const w = await Tesseract.createWorker('eng', 1, {
      workerPath: base + 'vendor/worker.min.js', corePath: base + 'vendor/core', langPath: base + 'vendor/lang', gzip: true,
    });
    await w.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' });
    return w;
  };
  workers = { dialog: await mk('6'), phone: await mk('4') };
  return workers;
}

const grab = document.createElement('canvas');
const gctx = grab.getContext('2d', { willReadFrequently: true });
function grabFrame() {
  const s = srcSize(); if (!s.w) return null;
  const k = Math.min(1, 1920 / s.w);
  grab.width = Math.round(s.w * k); grab.height = Math.round(s.h * k);
  gctx.drawImage(srcEl(), 0, 0, grab.width, grab.height);
  return gctx.getImageData(0, 0, grab.width, grab.height);
}
function toCanvas(img, target) {
  const cv = target || document.createElement('canvas'); cv.width = img.w; cv.height = img.h;
  cv.getContext('2d').putImageData(new ImageData(toRGBA(img), img.w, img.h), 0, 0); return cv;
}

// Kalibrace: občas (a při nízké jistotě) se vyzkouší všechny kombinace režim × polarita
// a nejlepší podle skóre se používá dál. Rychlé a přizpůsobí se hře/osvětlení.
const trace = [];
const calib = { dialog: { pick: null, age: 0 }, phone: { pick: null, age: 0 } };
const resetCalib = () => { for (const k in calib) calib[k] = { pick: null, age: 0 }; };
async function ocrOnce(frame, key, H, mode, invert, roi = rois[key]) {
  const img = preprocess(frame, roi, H, { mode, invert, scale: +settings.scale, sharpen: !!settings.sharpen, minH: key === 'phone' ? 700 : 0 });
  const cv = toCanvas(img);
  const ws = await getWorkers();
  let { data } = await ws[key].recognize(cv, {}, { text: true, blocks: key === 'phone' });
  let text = data.text || '';
  if (key === 'phone') {
    const letters = t => ((t || '').match(/[A-Za-z]/g) || []).length;
    // PSM 4 občas na celém displeji telefonu nevrátí nic → zkusit PSM 6 (jeden blok textu)
    if (letters(text) < 6) {
      const d2 = (await ws.dialog.recognize(cv, {}, { text: true, blocks: true })).data;
      if (letters(d2.text) > letters(text)) data = d2;
    }
    text = phoneTextFromBlocks(data.blocks) || data.text || '';
  }
  return { text, conf: data.confidence, score: ocrScore(data.confidence, text), cv, mode, invert };
}
// Každý snímek: aktuální volba + jedna rotující alternativa; když alternativa vyjde lépe, přepne se.
// Bez volby (začátek, změna oblasti) se zkusí všechny kombinace naráz.
function candidates() {
  const modes = settings.mode === 'auto' ? ['otsu', 'gray', 'adaptive'] : [settings.mode];
  return modes.flatMap(m => [{ mode: m, invert: false }, { mode: m, invert: true }]);
}
async function ocrRoi(frame, key, H = Hfor(frame.width, frame.height), roi = rois[key]) {
  const c = calib[key], cands = candidates();
  let r;
  if (c.pick && cands.some(x => x.mode === c.pick.mode)) {
    r = await ocrOnce(frame, key, H, c.pick.mode, c.pick.invert, roi);
    const others = cands.filter(x => x.mode !== c.pick.mode || x.invert !== c.pick.invert);
    if (others.length) {
      const alt = others[c.age++ % others.length];
      const x = await ocrOnce(frame, key, H, alt.mode, alt.invert, roi);
      if (x.score > r.score + 3) { r = x; c.pick = alt; }
    }
    // text je vidět, ale čte se špatně → hned zkusit všechny kombinace
    if (r.score < 55 && (r.text.match(/[A-Za-z]/g) || []).length >= 8) {
      for (const cand of cands) {
        if (cand.mode === r.mode && cand.invert === r.invert) continue;
        const x = await ocrOnce(frame, key, H, cand.mode, cand.invert, roi);
        if (x.score > r.score) { r = x; c.pick = cand; }
      }
    }
  } else {
    for (const cand of cands) {
      const x = await ocrOnce(frame, key, H, cand.mode, cand.invert, roi);
      if (!r || x.score > r.score) r = x;
    }
    if (r.score > 0) calib[key] = { pick: { mode: r.mode, invert: r.invert }, age: 0 };
  }
  const dbg = key === 'dialog' ? $('#dbgDialog') : $('#dbgPhone');
  dbg.width = r.cv.width; dbg.height = r.cv.height; dbg.getContext('2d').drawImage(r.cv, 0, 0);
  trace.push({ tick: state.ticks, key, mode: r.mode, inv: r.invert, conf: Math.round(r.conf), score: Math.round(r.score), text: r.text.slice(0, 160) });
  if (trace.length > 400) trace.shift();
  (key === 'dialog' ? $('#rawDialog') : $('#rawPhone')).textContent = `[${r.mode}${r.invert ? '/inv' : ''} · ${Math.round(r.conf)} %] ${r.text}`;
  return r;
}

const small = document.createElement('canvas');
const sctx = small.getContext('2d', { willReadFrequently: true });
function grabSmall() { // zmenšená kopie téhož snímku pro detekci (≤ 800 px)
  const k = Math.min(1, 800 / Math.max(grab.width, grab.height));
  small.width = Math.round(grab.width * k); small.height = Math.round(grab.height * k);
  sctx.drawImage(grab, 0, 0, small.width, small.height);
  return sctx.getImageData(0, 0, small.width, small.height);
}
let detector = null;
const STATUS = { searching: 'Hledám TV…', found: 'TV nalezena – zaměřuji…', locked: 'TV nalezena' };

async function tick() {
  const frame = grabFrame(); if (!frame) return;
  const now = Date.now();
  let H, dRoi, pRoi, phoneOn;
  if (isAuto()) {
    detector ||= await createDetector();
    const a = await detector.process(grabSmall());
    state.auto = a; drawOverlay();
    H = a.quad ? homography(UNIT, a.quad.map(([x, y]) => [x * frame.width, y * frame.height])) : null;
    dRoi = a.rois.dialog;
    // text se nenašel → občas zkusit výchozí pás dole (kdyby hledání textu selhalo na rozmazaném obraze)
    if (!dRoi && state.ticks % 2 === 0) dRoi = DEFAULT_ROIS.dialog;
    pRoi = settings.phoneAuto ? a.rois.phone : null; phoneOn = !!pRoi;
    const what = a.rois.dialog && pRoi ? 'Čtu titulky a telefon' : a.rois.dialog ? 'Čtu titulky' : pRoi ? 'Čtu telefon' : null;
    if (a.status === 'searching') setAutoStatus(what ? `Hledám TV… (zatím čtu celý obraz – ${what.toLowerCase()})` : 'Hledám TV…', 'warn');
    else setAutoStatus(`${STATUS[a.status]}${what ? ' · ' + what : ' · čekám na text'}`, a.status === 'locked' ? 'ok' : 'warn');
  } else {
    H = Hfor(frame.width, frame.height); dRoi = rois.dialog; pRoi = rois.phone; phoneOn = rois.phoneOn;
  }
  if (dRoi) {
    const d = await ocrRoi(frame, 'dialog', H, dRoi);
    const blk = d.score >= settings.minConf ? cleanOcrBlock(d.text) : { text: '' };
    const acc = stabD.push(blk.text);
    if (acc) {
      const r = log.add({ text: acc, speaker: blk.speaker, source: 'dialog' });
      if (r.action === 'added' || r.action === 'updated') { pause.noteNew(now); renderLog(r.entry.id); }
    }
  }
  if (phoneOn) {
    const p = await ocrRoi(frame, 'phone', H, pRoi);
    const ph = p.score >= settings.minConf ? parsePhoneScreen(p.text) : { bubbles: [] };
    for (const b of stabP.push(ph.bubbles)) {
      const r = log.add({ text: b, source: 'phone', sender: ph.sender, threshold: 0.7 });
      if (r.action === 'added') { pause.noteNew(now); renderLog(r.entry.id); }
    }
  }
  state.ticks++;
  if (pause.shouldTrigger(Date.now()) && !$('#summaryDlg').open) doSummary(true);
}

async function advanceTestSource() {
  if (state.source === 'image') {
    if (++state.hold >= +settings.holdTicks) {
      state.hold = 0;
      if (++state.qi >= state.queue.length) return finish();
      await showStill(state.queue[state.qi]);
    }
  } else if (state.source === 'filevideo') {
    // video se krokuje po videoStep s (nezávisí na rychlosti OCR, nic se nepřeskočí)
    if (video.currentTime + 0.01 >= video.duration) return finish();
    await new Promise(r => { video.onseeked = r; video.currentTime = Math.min(video.duration, video.currentTime + +settings.videoStep); });
  }
}
function finish() {
  state.running = false; state.done = true; document.body.dataset.done = '1';
  $('#btnRun').textContent = '▶ Start'; setStatus(`Hotovo – ${log.entries.length} řádků v záznamu.`);
  setAutoStatus(`Hotovo – ${log.entries.length} řádků v záznamu.`, 'ok');
}

let wakeLock = null;
async function run() {
  if (state.running) { state.running = false; $('#btnRun').textContent = '▶ Start'; setStatus('Zastaveno'); setAutoStatus('Zastaveno. Klepni na Start pro pokračování.'); wakeLock?.release?.(); return; }
  if (!state.source) { await startCamera(); if (!state.source) return; }
  if (isAuto()) setAutoStatus('Načítám čtení textu…', 'warn');
  await getWorkers();
  detector?.reset(); state.auto = null;
  state.running = true; $('#btnRun').textContent = '■ Stop'; setStatus('Čtu text…');
  if (isAuto()) setAutoStatus('Hledám TV…', 'warn');
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { }
  while (state.running) {
    const t = performance.now();
    try { await tick(); } catch (e) { console.error(e); setStatus('Chyba OCR: ' + e.message); }
    if (state.source === 'image' || state.source === 'filevideo') await advanceTestSource();
    if (!state.running) break;
    setStatus(`Čtu… ${log.entries.length} řádků · ${Math.round(performance.now() - t)} ms/snímek`);
    await new Promise(r => setTimeout(r, +settings.intervalMs));
  }
}
$('#btnRun').onclick = run;
$('#btnCamera').onclick = startCamera;
$('#fileInput').onchange = e => loadFiles(e.target.files);

// ---------- záznam ----------
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function renderLog(freshId) {
  const ol = $('#log');
  ol.innerHTML = log.entries.slice().reverse().map(e => `<li class="${e.source}${e.id === freshId ? ' fresh' : ''}" data-id="${e.id}">
    <div class="meta">${fmtTime(e.t, t0)} · ${e.source === 'phone' ? '📱 zpráva' : 'dialog'}</div>
    ${e.source === 'phone' ? `<span class="who">${esc(e.sender || '?')}:</span> ` : e.speaker ? `<span class="who">${esc(e.speaker)}:</span> ` : ''}<span class="txt">${esc(e.text)}</span></li>`).join('');
  $('#logCount').textContent = log.entries.length;
}
$('#btnClear').onclick = () => { if (confirm('Smazat celý záznam?')) { log.clear(); resetPipelines(); renderLog(); } };
$('#btnExport').onclick = () => {
  const txt = log.entries.map(e => `[${fmtTime(e.t, t0)}] ${e.source === 'phone' ? `SMS ${e.sender || '?'}` : e.speaker || ''}: ${e.text}`).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
  a.download = `odezirani-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`; a.click();
};

// ---------- pauza a shrnutí ----------
async function doSummary(auto = false) {
  const dlg = $('#summaryDlg'), body = $('#summaryBody');
  const cutoff = Date.now() - settings.windowMin * 60000;
  let entries = log.since(state.lastSummaryT);
  if (!entries.length) entries = log.entries.filter(e => e.t >= cutoff);
  pause.noteSummary(Date.now());
  if (!dlg.open) dlg.showModal();
  if (!entries.length) { body.innerHTML = '<p class="note">Zatím nemám nic přečteného. Zkontroluj oblast titulků.</p>'; return; }
  body.innerHTML = `<p><span class="spinner"></span> ${auto ? 'Automatická pauza – ' : ''}shrnuji ${entries.length} řádků…</p>`;
  const byId = Object.fromEntries(entries.map(e => [e.id, e]));
  try {
    if (settings.apiKey) {
      const r = await summarize({ entries, t0, settings, previousSummary: state.prevSummary });
      state.prevSummary = r.shrnuti; state.lastSummaryT = Date.now();
      body.innerHTML = `<h3>Shrnutí</h3><p id="sumText">${esc(r.shrnuti)}</p>` +
        (r.ukoly.length ? `<h3>Co dál</h3><ul>${r.ukoly.map(u => `<li>${esc(u)}</li>`).join('')}</ul>` : '') +
        (r.zpravy.length ? `<h3>Zprávy</h3>${r.zpravy.map(z => `<div class="tr"><b>${esc(z.od)}:</b> ${esc(z.cs)}${z.co_chce ? `<div class="orig">→ ${esc(z.co_chce)}</div>` : ''}</div>`).join('')}` : '') +
        `<h3>Dialog</h3>${r.preklad.map(p => `<div class="tr">${p.kdo ? `<b>${esc(p.kdo)}:</b> ` : ''}${esc(p.cs)}<div class="orig">${esc(byId[p.id]?.text || '')}</div></div>`).join('')}`;
    } else {
      const r = await fallbackTranslate(entries); state.lastSummaryT = Date.now();
      body.innerHTML = `<p class="note">${r.kind === 'device' ? 'Bez API klíče: jen strojový překlad v zařízení, bez shrnutí.' :
        'Bez API klíče nejde shrnutí ani překlad – ukazuji přečtený originál. Klíč přidáš v Nastavení ⚙︎.'}</p>` +
        `<h3>Dialog</h3>${r.preklad.map(p => `<div class="tr">${p.kdo ? `<b>${esc(p.kdo)}:</b> ` : ''}${esc(p.cs || byId[p.id].text)}${p.cs ? `<div class="orig">${esc(byId[p.id].text)}</div>` : ''}</div>`).join('')}`;
    }
  } catch (e) {
    body.innerHTML = `<p class="note">Shrnutí selhalo: ${esc(e.message)}</p>` +
      entries.map(e => `<div class="tr">${esc(e.speaker || e.sender || '')} ${esc(e.text)}</div>`).join('');
  }
}
$('#btnPause').onclick = () => doSummary(false);
$('#btnCloseSummary').onclick = () => {
  $('#summaryDlg').close();
};

// ---------- nastavení ----------
const form = $('#settingsForm');
$('#btnSettings').onclick = () => {
  for (const [k, v] of Object.entries(settings)) {
    const el = form.elements[k]; if (!el) continue;
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
  }
  $('#settingsDlg').showModal();
};
form.addEventListener('submit', () => {
  for (const k of Object.keys(DEFAULTS)) {
    const el = form.elements[k]; if (!el) continue;
    settings[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value.trim();
  }
  localStorage.setItem(LS.settings, JSON.stringify(settings)); resetPipelines(); resetCalib(); syncMode(); setStatus('Nastavení uloženo');
});
$('#btnResetRoi').onclick = () => { rois = { ...structuredClone(DEFAULT_ROIS), phoneOn: rois.phoneOn }; saveRois(); drawOverlay(); };

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js', { scope: './' });
}

// háček pro testy / ladění
syncMode();
window.odez = { log, state, trace, get detector() { return detector; }, get settings() { return settings; }, get corners() { return corners; } };

