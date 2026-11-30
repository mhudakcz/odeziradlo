// Čistá logika bez DOM – testovatelná ve Vitestu (Node).

export function normalizeText(s) {
  return (s || '')
    .replace(/[\u2018\u2019`´]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[|]/g, 'I')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .trim();
}

// klíč pro porovnání: malá písmena, jen písmena/čísla/mezery
export function compareKey(s) {
  return normalizeText(s).toLowerCase().replace(/[^a-z0-9 ]+/g, '').replace(/\s+/g, ' ').trim();
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Array(b.length + 1);
  let cur = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

export function similarity(a, b) {
  const ka = compareKey(a), kb = compareKey(b);
  const m = Math.max(ka.length, kb.length);
  if (!m) return 1;
  return 1 - levenshtein(ka, kb) / m;
}

// Odhadne, zda je b „rozepsané“ pokračování a (efekt psacího stroje v hrách).
export function isPrefixGrowth(shorter, longer, tol = 0.85) {
  const ks = compareKey(shorter), kl = compareKey(longer);
  if (ks.length < 4 || kl.length <= ks.length) return false;
  const head = kl.slice(0, ks.length);
  return 1 - levenshtein(ks, head) / ks.length >= tol;
}

// Skóre výsledku OCR pro výběr režimu: prázdný text má u Tesseractu falešně vysokou jistotu.
export function ocrScore(conf, text) {
  const letters = ((text || '').match(/[A-Za-z]/g) || []).length;
  return letters >= 8 ? conf : conf * letters / 16;
}

// "NAME: text" → {speaker, text}
export function parseSpeaker(line) {
  const t = normalizeText(line);
  // GTA styl: JMÉNO VELKÝMI + oddělovač (OCR často čte ':' jako '.' nebo "'"), případné smetí před ním
  const caps = t.match(/^(?:.{0,24}?\s)?([A-Z]{3,}(?: [A-Z]{3,})?)\s*[:;.,']\s*([A-Z0-9'"].+)$/);
  if (caps && !/^(I'M|OK|THE)$/.test(caps[1])) return { speaker: titleCase(caps[1]), text: caps[2].trim() };
  // oddělovač se při rozmazání ztratí: "LUCIA We need…"
  const caps2 = t.match(/^(?:.{0,12}?\s)?([A-Z]{3,12})\s+([A-Z][a-z].+)$/);
  if (caps2 && !/^(THE|AND|BUT|YOU|HEY|WOW|WHAT|NO|YES|STOP|WAIT|HELP)$/.test(caps2[1])) return { speaker: titleCase(caps2[1]), text: caps2[2].trim() };
  const m = t.match(/^([A-Z][A-Za-z.'\- ]{0,22}?)\s*[:;]\s*([A-Z0-9'"].+)$/);
  if (m && m[1].trim().split(' ').length <= 3) {
    return { speaker: titleCase(m[1].trim()), text: m[2].trim() };
  }
  return { speaker: null, text: t };
}

function titleCase(s) {
  return s.split(' ').map(w => w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w).join(' ');
}

// Rozumný text? (filtr na šum z OCR)
export function looksLikeText(s, minLen = 4) {
  const t = normalizeText(s);
  if (t.length < minLen) return false;
  const letters = (t.match(/[A-Za-z]/g) || []).length;
  const words = t.split(' ').filter(w => /[A-Za-z]{2,}/.test(w)).length;
  return letters / t.length >= 0.55 && words >= 1;
}

// Odstraní OCR smetí na krajích řádku (okraje dialogového boxu čtené jako I | J { …).
const EDGE_JUNK = /^([^A-Za-z0-9"']+|[IlJ|1]{2,}|[Jl|{}()\[\]])$/;
const SINGLE = /^[IJjlLi1|!\[\](){}]$/;
export function trimLineJunk(line) {
  let tk = normalizeText(line).split(' ').filter(Boolean);
  while (tk.length && EDGE_JUNK.test(tk[0])) tk.shift();
  while (tk.length && EDGE_JUNK.test(tk[tk.length - 1])) tk.pop();
  while (tk.length > 1 && SINGLE.test(tk[0]) && (/^[A-Z]/.test(tk[1]) && tk[1] !== "I'm" && tk[1] !== "I'll" || SINGLE.test(tk[1]))) tk.shift();
  while (tk.length >= 3 && /^[^aA]$/.test(tk[tk.length - 1])) tk.pop();
  tk = tk.map((w, i) => (w === '1' && /^[a-z]{2,}/.test(tk[i + 1] || '')) ? 'I' : w);
  return tk.join(' ').replace(/^[\[\](){}|]+|[\[\](){}|]+$/g, '');
}

// Text ze ROI: odstraní řádky se šumem, spojí do jedné repliky.
// Jmenovka nad textem (krátký řádek bez interpunkce, max 3 slova) → mluvčí.
export function cleanOcrBlock(raw) {
  const lines = (raw || '').split(/\n/).map(trimLineJunk).filter(l => looksLikeText(l, 2));
  if (!lines.length) return { speaker: null, text: '' };
  let speaker = null;
  if (lines.length >= 2) {
    const first = lines[0].replace(/[:;]$/, '').replace(/\s+\S$/, '').replace(/[\[\]|]/g, '').trim();
    if (/^[A-Z][A-Za-z.'\-]*( [A-Z][A-Za-z.'\-]*){0,2}$/.test(first) && first.length <= 22 && !/[.!?,]/.test(first)) {
      speaker = titleCase(first);
      lines.shift();
    } else if (lines[0].length <= 24 && lines[0].split(' ').length <= 4 && lines[1].length > lines[0].length * 1.5) {
      lines.shift(); // nečitelná jmenovka / okraj boxu – zahodit
    }
  }
  const joined = normalizeText(lines.join(' ').replace(/-\s+(?=[a-z])/g, ''));
  const p = parseSpeaker(joined);
  return { speaker: speaker || p.speaker, text: p.text };
}

// Stabilizace: kandidát se přijme, až je stejný (fuzzy) v N po sobě jdoucích snímcích.
export class Stabilizer {
  constructor({ frames = 2, threshold = 0.88 } = {}) {
    this.frames = frames; this.threshold = threshold;
    this.cand = null; this.count = 0; this.best = null;
  }
  push(text) {
    if (!text) { this.cand = null; this.count = 0; return null; }
    if (this.cand && similarity(this.cand, text) >= this.threshold) {
      this.count++;
      // ponech delší/čitelnější variantu
      if (text.length > this.best.length) this.best = text;
      this.cand = text;
    } else {
      this.cand = text; this.best = text; this.count = 1;
    }
    if (this.count === this.frames) return this.best;
    return null;
  }
}

// Záznam dialogu s fuzzy deduplikací vůči posledním řádkům.
export class DialogueLog {
  constructor({ window = 8, threshold = 0.8, now = () => Date.now() } = {}) {
    this.entries = []; this.window = window; this.threshold = threshold; this.now = now; this.seq = 0;
  }
  // vrací {action: 'added'|'updated'|'duplicate', entry}
  add({ text, speaker = null, source = 'dialog', sender = null, threshold = this.threshold }) {
    text = normalizeText(text);
    if (!text) return { action: 'ignored' };
    const recent = this.entries.filter(e => e.source === source).slice(-this.window);
    for (let i = recent.length - 1; i >= 0; i--) {
      const e = recent[i];
      if (similarity(e.text, text) >= threshold) {
        if (text.length > e.text.length + 2) { e.text = text; e.updated = this.now(); }
        return { action: 'duplicate', entry: e };
      }
      // psací stroj: nový text je delší verze posledního řádku
      if (i === recent.length - 1 && isPrefixGrowth(e.text, text)) {
        e.text = text; e.updated = this.now();
        if (speaker && !e.speaker) e.speaker = speaker;
        return { action: 'updated', entry: e };
      }
      // starší delší verze už existuje (rozepsaný snímek po plném)
      if (isPrefixGrowth(text, e.text)) return { action: 'duplicate', entry: e };
    }
    const entry = { id: ++this.seq, t: this.now(), text, speaker, source, sender };
    this.entries.push(entry);
    return { action: 'added', entry };
  }
  since(t) { return this.entries.filter(e => (e.updated || e.t) > t); }
  clear() { this.entries = []; }
  toJSON() { return this.entries; }
}

// Displej herního telefonu: první krátký řádek = kontakt, odstavce = bubliny.
export function parsePhoneScreen(raw) {
  const paras = (raw || '').split(/\n\s*\n/).map(p => p.split('\n').map(normalizeText).filter(l => looksLikeText(l, 2)))
    .filter(p => p.length);
  if (!paras.length) return { sender: null, bubbles: [] };
  let sender = null;
  const first = paras[0][0];
  if (first && first.length <= 24 && !/[.!?]$/.test(first) && first.split(' ').length <= 3) {
    sender = first.replace(/^[<‹(\s]+/, '').trim();
    paras[0].shift();
    if (!paras[0].length) paras.shift();
  }
  // OCR někdy rozdělí jednu bublinu na dva odstavce: pokračování malým písmenem bez konce věty → spojit
  const merged = [];
  for (const p of paras.map(p => normalizeText(p.join(' '))).filter(Boolean)) {
    const prev = merged[merged.length - 1];
    if (prev && !/[.!?)"]$/.test(prev) && /^[a-z]/.test(p)) merged[merged.length - 1] = prev + ' ' + p;
    else merged.push(p);
  }
  const bubbles = merged.filter(b => looksLikeText(b, 3));
  return { sender, bubbles };
}

// Automatická pauza: nic nového X s a od posledního shrnutí přibyl text.
export class PauseDetector {
  constructor({ idleMs = 0 } = {}) { this.idleMs = idleMs; this.lastNew = 0; this.lastSummary = 0; }
  noteNew(t) { this.lastNew = t; }
  noteSummary(t) { this.lastSummary = t; }
  shouldTrigger(t) {
    return this.idleMs > 0 && this.lastNew > this.lastSummary && t - this.lastNew >= this.idleMs;
  }
}

// Homografie: 4 body src → 4 body dst. Vrací 3x3 (řádkově, h33=1).
export function homography(src, dst) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}
export function applyH(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) throw new Error('Singulární homografie');
    for (let r = 0; r < n; r++) if (r !== c) {
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
// seřadí 4 klepnutí na TL, TR, BR, BL
export function orderCorners(pts) {
  const s = pts.map(p => p[0] + p[1]), d = pts.map(p => p[0] - p[1]);
  const tl = pts[s.indexOf(Math.min(...s))], br = pts[s.indexOf(Math.max(...s))];
  const tr = pts[d.indexOf(Math.max(...d))], bl = pts[d.indexOf(Math.min(...d))];
  return [tl, tr, br, bl];
}

export function fmtTime(t, t0) {
  const s = Math.max(0, Math.round((t - t0) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

// Stabilizace více položek naráz (bubliny na telefonu).
export class MultiStabilizer {
  constructor({ frames = 2, threshold = 0.85, maxMiss = 3 } = {}) {
    this.frames = frames; this.threshold = threshold; this.maxMiss = maxMiss; this.pending = []; this.tick = 0;
  }
  push(items) {
    this.tick++; const accepted = [];
    for (const text of items) {
      let p = this.pending.find(q => similarity(q.text, text) >= this.threshold);
      if (!p) { p = { text, count: 0, last: 0, done: false }; this.pending.push(p); }
      if (p.last === this.tick) continue;
      p.count++; p.last = this.tick;
      if (text.length > p.text.length) p.text = text;
      if (!p.done && p.count >= this.frames) { p.done = true; accepted.push(p.text); }
    }
    this.pending = this.pending.filter(p => this.tick - p.last < this.maxMiss || p.done && this.tick - p.last < 50);
    return accepted;
  }
}

// Text displeje telefonu z výstupu Tesseractu (blocks → paragraphs → lines s bbox): odstavce podle mezer mezi řádky.
// Nezávisí na tom, jestli OCR samo odstavce rozdělilo (PSM 6 vrací jeden blok).
export function phoneTextFromBlocks(blocks) {
  const lines = [];
  for (const b of blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || [])
    if (l.text && l.text.trim()) lines.push({ t: l.text.trim(), y0: l.bbox.y0, y1: l.bbox.y1 });
  if (!lines.length) return '';
  lines.sort((a, b) => a.y0 - b.y0);
  const hs = lines.map(l => l.y1 - l.y0).sort((a, b) => a - b), mh = hs[hs.length >> 1] || 1;
  let out = lines[0].t;
  for (let i = 1; i < lines.length; i++) out += (lines[i].y0 - lines[i - 1].y1 > 0.6 * mh ? '\n\n' : '\n') + lines[i].t;
  return out;
}
