// Automatická detekce obrazovky TV v záběru kamery a oblastí s textem uvnitř.
// Čisté funkce nad poli (bez DOM) – běží ve Web Workeru, na hlavním vlákně i v Node (testy).
// Postup: zmenšený šedý snímek → několik prahů → komponenty → konvexní obal → čtyřúhelník →
// skóre (tmavý rámeček kolem jasné plochy, poměr stran ~16:9, velikost, vyplnění) →
// zpřesnění hran po normálách ve vyšším rozlišení → vyhlazení mezi snímky.
import { homography, applyH } from './core.js';

export const UNIT = [[0, 0], [1, 0], [1, 1], [0, 1]];

// ---------- základní operace ----------
export function toGray(src, maxSide = 800) {
  const { data, width: sw, height: sh } = src;
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
  const g = new Float32Array(w * h), n = new Float32Array(w * h);
  const fx = w / sw, fy = h / sh;
  for (let y = 0; y < sh; y++) {
    const oy = Math.min(h - 1, (y * fy) | 0), row = oy * w;
    for (let x = 0, i = y * sw * 4; x < sw; x++, i += 4) {
      const o = row + Math.min(w - 1, (x * fx) | 0);
      g[o] += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]; n[o]++;
    }
  }
  for (let i = 0; i < g.length; i++) g[i] /= n[i] || 1;
  return { g, w, h };
}

export function resizeGray(img, maxSide) {
  const { g, w, h } = img; const k = Math.min(1, maxSide / Math.max(w, h));
  if (k === 1) return img;
  const ow = Math.max(1, Math.round(w * k)), oh = Math.max(1, Math.round(h * k));
  const out = new Float32Array(ow * oh), n = new Float32Array(ow * oh);
  const fx = ow / w, fy = oh / h;
  for (let y = 0; y < h; y++) {
    const row = Math.min(oh - 1, (y * fy) | 0) * ow;
    for (let x = 0; x < w; x++) { const o = row + Math.min(ow - 1, (x * fx) | 0); out[o] += g[y * w + x]; n[o]++; }
  }
  for (let i = 0; i < out.length; i++) out[i] /= n[i] || 1;
  return { g: out, w: ow, h: oh };
}

export function boxBlur(g, w, h, r) {
  if (r < 1) return g;
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), d = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w; let acc = 0;
    for (let x = -r; x <= r; x++) acc += g[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / d;
      acc += g[row + Math.min(w - 1, x + r + 1)] - g[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / d;
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

// binární dilatace/eroze obdélníkovým jádrem (2rx+1)×(2ry+1), oddělitelně přes klouzavý součet
export function morph(bin, w, h, rx, ry, op) {
  const pass = (src, horiz, r) => {
    if (r < 1) return src;
    const out = new Uint8Array(w * h), n = horiz ? w : h, m = horiz ? h : w, full = 2 * r + 1;
    for (let j = 0; j < m; j++) {
      const at = i => horiz ? j * w + i : i * w + j;
      let s = 0;
      for (let i = -r; i <= r; i++) s += src[at(Math.min(n - 1, Math.max(0, i)))];
      for (let i = 0; i < n; i++) {
        out[at(i)] = op === 'dilate' ? (s > 0 ? 1 : 0) : (s === full ? 1 : 0);
        s += src[at(Math.min(n - 1, i + r + 1))] - src[at(Math.max(0, i - r))];
      }
    }
    return out;
  };
  return pass(pass(bin, true, rx), false, ry);
}

// 4-souvislé komponenty; vrací labels (Int32Array, 0 = pozadí) a počet
export function label(bin, w, h) {
  const lab = new Int32Array(w * h), stack = new Int32Array(w * h); let n = 0;
  for (let i = 0; i < bin.length; i++) {
    if (!bin[i] || lab[i]) continue;
    n++; let sp = 0; stack[sp++] = i; lab[i] = n;
    while (sp) {
      const p = stack[--sp], x = p % w;
      if (x > 0 && bin[p - 1] && !lab[p - 1]) { lab[p - 1] = n; stack[sp++] = p - 1; }
      if (x < w - 1 && bin[p + 1] && !lab[p + 1]) { lab[p + 1] = n; stack[sp++] = p + 1; }
      if (p >= w && bin[p - w] && !lab[p - w]) { lab[p - w] = n; stack[sp++] = p - w; }
      if (p < bin.length - w && bin[p + w] && !lab[p + w]) { lab[p + w] = n; stack[sp++] = p + w; }
    }
  }
  return { lab, n };
}

export function grayMorph(g, w, h, r, op) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), mx = op === 'max';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = mx ? -1 : 1e9; const row = y * w;
    for (let k = Math.max(0, x - r), e = Math.min(w - 1, x + r); k <= e; k++) { const q = g[row + k]; if (mx ? q > v : q < v) v = q; }
    tmp[row + x] = v;
  }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    let v = mx ? -1 : 1e9;
    for (let k = Math.max(0, y - r), e = Math.min(h - 1, y + r); k <= e; k++) { const q = tmp[k * w + x]; if (mx ? q > v : q < v) v = q; }
    out[y * w + x] = v;
  }
  return out;
}
function percentile(g, q, step = 3) {
  const s = []; for (let i = 0; i < g.length; i += step) s.push(g[i]);
  s.sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
}
function otsuT(g) {
  const hist = new Float64Array(256);
  for (let i = 0; i < g.length; i++) hist[Math.max(0, Math.min(255, g[i] | 0))]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, t = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue; const wF = g.length - wB; if (!wF) break;
    sB += i * hist[i]; const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; t = i; }
  }
  return t;
}
export function sample(img, x, y) {
  const { g, w, h } = img;
  x = Math.min(w - 1.001, Math.max(0, x - 0.5)); y = Math.min(h - 1.001, Math.max(0, y - 0.5));
  const x0 = x | 0, y0 = y | 0, ax = x - x0, ay = y - y0, i = y0 * w + x0;
  return (g[i] * (1 - ax) + g[i + 1] * ax) * (1 - ay) + (g[i + w] * (1 - ax) + g[i + w + 1] * ax) * ay;
}

// ---------- geometrie ----------
export function polyArea(p) {
  let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}
export function convexHull(pts) {
  pts = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop(); return lo.concat(up);
}
// Ze konvexního obalu odebírá vrcholy s nejmenší ztrátou plochy, dokud nezbydou 4.
export function hullToQuad(hull) {
  const p = hull.slice();
  if (p.length < 4) return null;
  const tri = (a, b, c) => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
  while (p.length > 4) {
    let bi = 0, bv = Infinity;
    for (let i = 0; i < p.length; i++) {
      const v = tri(p[(i - 1 + p.length) % p.length], p[i], p[(i + 1) % p.length]);
      if (v < bv) { bv = v; bi = i; }
    }
    p.splice(bi, 1);
  }
  return orderQuad(p);
}
// seřadí na TL, TR, BR, BL (po směru hodin v souřadnicích obrazu)
export function orderQuad(q) {
  const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cy = q.reduce((s, p) => s + p[1], 0) / q.length;
  const s = q.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let k = 0; for (let i = 1; i < 4; i++) if (s[i][0] + s[i][1] < s[k][0] + s[k][1]) k = i;
  return [...s.slice(k), ...s.slice(0, k)].map(p => [p[0], p[1]]);
}
function clipPoly(subject, clip) { // Sutherland–Hodgman, oba konvexní, po směru hodin
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], inp = out; out = [];
    const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (let j = 0; j < inp.length; j++) {
      const P = inp[j], Q = inp[(j + 1) % inp.length], sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
    }
  }
  return out;
}
export function polyIoU(a, b) {
  const A = orderQuadAny(a), B = orderQuadAny(b);
  const inter = polyArea(clipPoly(A, B));
  const u = polyArea(A) + polyArea(B) - inter;
  return u > 0 ? inter / u : 0;
}
function orderQuadAny(p) { // konvexní polygon po směru hodin (y dolů)
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length;
  return p.slice().sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
}
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
function cornerAnglesOk(q) {
  for (let i = 0; i < 4; i++) {
    const a = q[(i + 3) % 4], b = q[i], c = q[(i + 1) % 4];
    const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
    const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(...v1) * Math.hypot(...v2) || 1);
    if (Math.abs(cos) > 0.62) return false; // úhel mimo ~52°–128°
  }
  return true;
}

// ---------- detekce obrazovky ----------
// small: šedý snímek (~400 px), vrací kandidáty čtyřúhelníků v jeho pixelech se skóre
export function screenCandidates(small, opts = {}) {
  const { w, h } = small, N = w * h;
  const g = boxBlur(small.g, w, h, 1);
  const img = { g, w, h };
  const p95 = Math.max(40, percentile(g, 0.95));
  const ts = new Set([otsuT(g)]);
  for (const q of opts.quantiles ?? [0.06, 0.15, 0.3, 0.5, 0.7, 0.85]) ts.add(Math.round(percentile(g, q)));
  const minArea = N * (opts.minAreaFrac ?? 0.02);
  const cands = [];
  // a) globální prahy (jasná obrazovka vs. okolí), b) „tmavé čáry“: pixel je výrazně tmavší než
  // šedotónové uzavření okolí → tenký tmavý rámeček TV oddělí obrazovku i od stejně jasné stěny
  const rC = Math.max(3, Math.round(Math.max(w, h) * 0.012));
  const clo = grayMorph(grayMorph(g, w, h, rC, 'max'), w, h, rC, 'min');
  const variants = [...ts].map(t => ({ t, f: i => g[i] > t }));
  for (const tau of opts.ringTaus ?? [0.6, 0.78, 0.88]) variants.push({ t: 'r' + tau, ring: true, f: i => g[i] > tau * clo[i] && clo[i] > 12 });
  for (const { t, f, ring } of variants) {
    let bin = new Uint8Array(N);
    for (let i = 0; i < N; i++) bin[i] = f(i) ? 1 : 0;
    // otevření: pryč šum a tenké mosty; u „tmavých čar“ jen eroze, aby i přerušený rámeček obrazovku oddělil
    bin = ring ? morph(bin, w, h, 1, 1, 'erode') : morph(morph(bin, w, h, 1, 1, 'erode'), w, h, 1, 1, 'dilate');
    const { lab, n } = label(bin, w, h);
    const area = new Int32Array(n + 1);
    for (let i = 0; i < N; i++) area[lab[i]]++;
    const big = []; for (let k = 1; k <= n; k++) if (area[k] >= minArea) big.push(k);
    if (!big.length) continue;
    const idx = new Int32Array(n + 1).fill(-1); big.forEach((k, j) => idx[k] = j);
    const rmin = big.map(() => new Int32Array(h).fill(w)), rmax = big.map(() => new Int32Array(h).fill(-1));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = idx[lab[y * w + x]]; if (j < 0) continue;
      if (x < rmin[j][y]) rmin[j][y] = x; if (x > rmax[j][y]) rmax[j][y] = x;
    }
    big.forEach((k, j) => {
      const pts = []; let span = 0;
      for (let y = 0; y < h; y++) if (rmax[j][y] >= 0) {
        span += rmax[j][y] - rmin[j][y] + 1;
        pts.push([rmin[j][y], y], [rmin[j][y], y + 1], [rmax[j][y] + 1, y], [rmax[j][y] + 1, y + 1]);
      }
      const quad = hullToQuad(convexHull(pts)); if (!quad) return;
      const c = scoreQuad(img, quad, { span, area: area[k], p95 }, opts);
      if (c) cands.push({ ...c, t });
    });
  }
  return cands.sort((a, b) => b.score - a.score);
}

export function scoreQuad(img, quad, { span, area, p95 }, opts = {}) {
  const { w, h } = img, qa = polyArea(quad);
  if (qa < 16) return null;
  if (!cornerAnglesOk(quad)) return null;
  const sizeFrac = Math.sqrt(qa / (w * h));
  const fill = span / qa;
  const top = len(quad[0], quad[1]), bot = len(quad[3], quad[2]), lef = len(quad[0], quad[3]), rig = len(quad[1], quad[2]);
  const ratio = (top + bot) / (lef + rig);
  const aterm = Math.exp(-(Math.log(ratio / (opts.aspect ?? 1.70)) ** 2) / (2 * (opts.aspectSigma ?? 0.28) ** 2));
  const fterm = Math.exp(-(((fill - 1.02) / 0.12) ** 2));
  const e = edgeSupport(img, quad);
  if (e.edgeSides > 1) return null;
  const sorted = e.sides.slice().sort((a, b) => a - b);
  const contrast = 0.6 * (e.sides.reduce((a, b) => a + b, 0) / 4) + 0.4 * sorted[0];
  const bterm = 0.6 + 0.4 * Math.min(1, e.inMean / p95);
  const score = contrast * fterm * aterm * Math.sqrt(sizeFrac) * bterm;
  return { quad, score, contrast, fill, ratio, sizeFrac, sides: e.sides, solidity: area / span };
}

// Podíl bodů na každé hraně, kde jas směrem ven prudce klesne (jasná obrazovka → tmavý rámeček).
export function edgeSupport(img, quad, { R = 2.5, n = 16 } = {}) {
  const { w, h } = img, sides = []; let edgeSides = 0, inSum = 0, inN = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4], L = len(a, b) || 1;
    const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;
    let ok = 0, tot = 0;
    for (let k = 0; k < n; k++) {
      const t = 0.06 + 0.88 * k / (n - 1);
      const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
      const ox = px + nx * (R + 2), oy = py + ny * (R + 2);
      if (ox < 0 || oy < 0 || ox > w - 1 || oy > h - 1) continue;
      tot++;
      let best = -1e9, vin = 0, vout = 0;
      for (let s = -R; s <= R; s += 0.5) {
        const a1 = sample(img, px + nx * (s - 1), py + ny * (s - 1)), b1 = sample(img, px + nx * (s + 1), py + ny * (s + 1));
        if (a1 - b1 > best) { best = a1 - b1; vin = a1; vout = b1; }
      }
      inSum += vin; inN++;
      if (best >= Math.max(8, 0.3 * vin) && vout <= 0.75 * vin) ok++;
    }
    if (tot < n * 0.4) { edgeSides++; sides.push(0.5); } else sides.push(ok / tot);
  }
  return { sides, edgeSides, inMean: inN ? inSum / inN : 0 };
}

// Zpřesnění: na každé hraně hledá po normále místo největšího poklesu jasu směrem ven, pak přímka (TLS) a průsečíky.
export function refineQuad(img, quad) {
  const qa = polyArea(quad), R = Math.max(4, 0.035 * Math.sqrt(qa));
  const lines = [];
  for (let i = 0; i < 4; i++) {
    const a = quad[i], b = quad[(i + 1) % 4], L = len(a, b) || 1;
    const dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, nx = dy, ny = -dx;
    const pts = [];
    const nS = Math.max(12, Math.min(40, Math.round(L / 6)));
    for (let k = 0; k < nS; k++) {
      const t = 0.07 + 0.86 * k / (nS - 1);
      const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
      let best = 0, bs = 0;
      for (let s = -R; s <= R; s += 0.5) {
        const D = sample(img, px + nx * (s - 1.5), py + ny * (s - 1.5)) - sample(img, px + nx * (s + 1.5), py + ny * (s + 1.5));
        if (D > best) { best = D; bs = s; }
      }
      if (best > 10) pts.push([px + nx * bs, py + ny * bs]);
    }
    lines.push(fitLine(pts) || { px: a[0], py: a[1], dx, dy, ok: false });
  }
  const out = [];
  for (let i = 0; i < 4; i++) {
    const p = intersect(lines[(i + 3) % 4], lines[i]); if (!p) return { quad, refined: false };
    out.push(p);
  }
  const q = orderQuad(out);
  if (!cornerAnglesOk(q) || polyIoU(q, quad) < 0.8) return { quad, refined: false };
  return { quad: q, refined: true, lines: lines.map(l => l.ok !== false) };
}
function fitLine(pts) {
  let P = pts;
  for (let it = 0; it < 3; it++) {
    if (P.length < 6) return null;
    const mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of P) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
    const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), dx = Math.cos(th), dy = Math.sin(th);
    const res = P.map(([x, y]) => Math.abs(-(x - mx) * dy + (y - my) * dx));
    const med = res.slice().sort((a, b) => a - b)[res.length >> 1];
    const lim = Math.max(0.8, 2.5 * med);
    const keep = P.filter((_, i) => res[i] <= lim);
    if (it === 2 || keep.length === P.length) return { px: mx, py: my, dx, dy, n: P.length };
    P = keep;
  }
}
function intersect(l1, l2) {
  const det = l1.dx * l2.dy - l1.dy * l2.dx; if (Math.abs(det) < 1e-6) return null;
  const t = ((l2.px - l1.px) * l2.dy - (l2.py - l1.py) * l2.dx) / det;
  return [l1.px + l1.dx * t, l1.py + l1.dy * t];
}

// Jeden snímek → nejlepší čtyřúhelník v normalizovaných souřadnicích (0..1) nebo null.
export function detectScreen(frameGray, opts = {}) {
  const minScore = opts.minScore ?? 0.08;
  const hint = opts.hint; // předchozí poloha (normalizovaná) – mírná přednost
  const sides = [opts.detectSide ?? 400];
  if (opts.retrySide !== 0) sides.push(opts.retrySide ?? 720); // tenký rámeček / malá TV: zkusit ještě jemněji
  let best = null, small = null, ncand = 0;
  for (const side of sides) {
    if (best && best.score >= minScore) break;
    if (side > Math.max(frameGray.w, frameGray.h) && small) break;
    small = resizeGray(frameGray, side);
    const cands = screenCandidates(small, opts); ncand = cands.length;
    best = null;
    for (const c of cands.slice(0, 12)) {
      let s = c.score;
      if (hint) { const qn = c.quad.map(([x, y]) => [x / small.w, y / small.h]); s *= 1 + 0.5 * polyIoU(qn, hint); }
      if (!best || s > best.s) best = { ...c, s };
    }
  }
  if (!best || best.score < minScore) return { quad: null, score: best?.score || 0, cands: ncand };
  const kx = frameGray.w / small.w, ky = frameGray.h / small.h;
  const r = refineQuad(frameGray, best.quad.map(([x, y]) => [x * kx, y * ky]));
  return {
    quad: r.quad.map(([x, y]) => [x / frameGray.w, y / frameGray.h]), score: best.score, refined: r.refined,
    info: { contrast: +best.contrast.toFixed(3), ratio: +best.ratio.toFixed(2), fill: +best.fill.toFixed(3), size: +best.sizeFrac.toFixed(3), side: small.w },
    cands: ncand,
  };
}

// ---------- vyhlazení mezi snímky ----------
export class ScreenTracker {
  constructor({ alpha = 0.75, lockHits = 2, loseAfter = 4, switchHits = 2 } = {}) {
    Object.assign(this, { alpha, lockHits, loseAfter, switchHits });
    this.reset();
  }
  reset() { this.quad = null; this.hits = 0; this.miss = 0; this.pending = null; this.pendingHits = 0; }
  get locked() { return !!this.quad && this.hits >= this.lockHits; }
  push(q) {
    if (!q) {
      this.miss++; this.pending = null; this.pendingHits = 0;
      if (this.miss >= this.loseAfter) { this.quad = null; this.hits = 0; }
      return this.quad;
    }
    if (this.quad && polyIoU(q, this.quad) > 0.6) {
      const a = this.alpha;
      this.quad = this.quad.map((p, i) => [p[0] * (1 - a) + q[i][0] * a, p[1] * (1 - a) + q[i][1] * a]);
      this.hits++; this.miss = 0; this.pending = null; this.pendingHits = 0;
      return this.quad;
    }
    if (!this.quad) { this.quad = q; this.hits = 1; this.miss = 0; return this.quad; }
    // jiná poloha: přepnout až po opakovaném potvrzení (odolnost proti zákmitům)
    if (this.pending && polyIoU(q, this.pending) > 0.6) this.pendingHits++; else { this.pending = q; this.pendingHits = 1; }
    this.miss++;
    if (this.pendingHits >= this.switchHits || this.miss >= this.loseAfter) {
      this.quad = q; this.hits = this.pendingHits; this.miss = 0; this.pending = null; this.pendingHits = 0;
    }
    return this.quad;
  }
}

// ---------- narovnání a hledání textu ----------
// Narovná oblast obrazovky (quad v normalizovaných souřadnicích snímku, nebo null = celý snímek) na ow×oh.
export function warpScreen(img, quadN, ow = 640, oh = 360) {
  const { w, h } = img;
  if (!quadN) { oh = Math.round(ow * h / w); }
  const H = quadN ? homography(UNIT, quadN.map(([x, y]) => [x * w, y * h])) : null;
  const out = new Float32Array(ow * oh);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    const u = (x + 0.5) / ow, v = (y + 0.5) / oh;
    const [sx, sy] = H ? applyH(H, u, v) : [u * w, v * h];
    out[y * ow + x] = sample(img, sx, sy);
  }
  return { g: out, w: ow, h: oh };
}

// Řádky textu: morfologický gradient → práh → vodorovné uzavření → komponenty → filtr (výška, poměr, hustota hran).
export function findTextLines(img, opts = {}) {
  const { g, w, h } = img, N = w * h;
  const mx = new Float32Array(N), mn = new Float32Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = -1, b = 256;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = Math.min(h - 1, Math.max(0, y + dy)) * w;
      for (let dx = -1; dx <= 1; dx++) { const v = g[yy + Math.min(w - 1, Math.max(0, x + dx))]; if (v > a) a = v; if (v < b) b = v; }
    }
    mx[y * w + x] = a; mn[y * w + x] = b;
  }
  const grad = new Float32Array(N); let s = 0, s2 = 0;
  for (let i = 0; i < N; i++) { const v = mx[i] - mn[i]; grad[i] = v; s += v; s2 += v * v; }
  const mean = s / N, sd = Math.sqrt(Math.max(0, s2 / N - mean * mean));
  const T = opts.T ?? Math.max(opts.minT ?? 20, mean + (opts.sdK ?? 0.8) * sd);
  const edge = new Uint8Array(N); for (let i = 0; i < N; i++) edge[i] = grad[i] > T ? 1 : 0;
  // dlouhé tenké rovné hrany (rámečky dialogových oken, telefon, okraje) nejsou písmo – pryč, ať se text nespojí s rámem.
  // Tenké = ve druhém směru krátké; rozmazaný řádek textu je souvislý pás, ale vysoký jako písmo → zůstane.
  const maxRunX = Math.round(w * (opts.maxRunX ?? 0.12)), maxRunY = Math.round(h * (opts.maxRunY ?? 0.09));
  const thinY = Math.round(h * 0.03), thinX = Math.round(w * 0.018);
  // délky běhů s tolerancí krátkých mezer (přerušovaný rámeček po rozmazání/moaré)
  const hr = new Uint16Array(N), vr = new Uint16Array(N), GAP = 3;
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!edge[y * w + x]) { x++; continue; }
      let e = x, last = x;
      while (e < w && e - last <= 1) { if (edge[y * w + e]) last = e; e++; }
      for (let k = x; k <= last; k++) hr[y * w + k] = last - x + 1;
      x = last + 1;
    }
  }
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (!edge[y * w + x]) { y++; continue; }
      let e = y, last = y;
      while (e < h && e - last <= GAP) { if (edge[e * w + x]) last = e; e++; }
      for (let k = y; k <= last; k++) vr[k * w + x] = last - y + 1;
      y = last + 1;
    }
  }
  const kill = new Uint8Array(N);
  for (let i = 0; i < N; i++) if ((hr[i] > maxRunX && vr[i] <= thinY) || (vr[i] > maxRunY && hr[i] <= thinX)) kill[i] = 1;
  for (let i = 0; i < N; i++) if (kill[i]) edge[i] = 0;
  const rx = Math.max(3, Math.round(w * (opts.closeFrac ?? 0.011)));
  let m = morph(edge, w, h, rx, 0, 'dilate'); m = morph(m, w, h, rx, 0, 'erode');
  m = morph(m, w, h, 0, 1, 'erode'); m = morph(m, w, h, 1, 1, 'dilate'); // pryč tenké vodorovné čáry, zpět tvar
  const { lab, n } = label(m, w, h);
  const bx = Array.from({ length: n + 1 }, () => ({ x0: w, y0: h, x1: -1, y1: -1, a: 0 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = lab[y * w + x]; if (!k) continue; const b = bx[k];
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; b.a++;
  }
  const minH = Math.max(4, h * 0.016), maxH = h * 0.13;
  // vícřádkové bloky (řádky slepené přes dotažnice/rámeček) rozdělit podle vodorovného profilu
  const boxes = [];
  for (let k = 1; k <= n; k++) {
    const b = bx[k]; if (b.x1 < 0) continue;
    const bh = b.y1 - b.y0 + 1;
    if (bh < 2.2 * minH || bh > h * 0.6) { boxes.push(b); continue; }
    const prof = new Int32Array(bh); let pm = 0;
    for (let y = b.y0; y <= b.y1; y++) { let c = 0; for (let x = b.x0; x <= b.x1; x++) if (lab[y * w + x] === k) c++; prof[y - b.y0] = c; if (c > pm) pm = c; }
    let start = -1;
    const flush = (y0, y1) => {
      let x0 = w, x1 = -1, a = 0;
      for (let y = y0; y <= y1; y++) for (let x = b.x0; x <= b.x1; x++) if (lab[y * w + x] === k) { a++; if (x < x0) x0 = x; if (x > x1) x1 = x; }
      if (x1 >= 0) boxes.push({ x0, x1, y0, y1, a });
    };
    for (let i = 0; i <= bh; i++) {
      const on = i < bh && prof[i] > 0.12 * pm;
      if (on && start < 0) start = i;
      if (!on && start >= 0) { flush(b.y0 + start, b.y0 + i - 1); start = -1; }
    }
  }
  const lines = [], rej = opts.debug ? [] : null;
  for (const b of boxes) {
    const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
    const R = rej && bw * bh > 60 ? { x: b.x0, y: b.y0, w: bw, h: bh, d: +(b.a / (bw * bh)).toFixed(2) } : null;
    if (R) rej.push(R);
    if (bh < minH || bh > maxH || bw < Math.max(14, bh * 1.6)) { if (R) R.why = 'size'; continue; }
    const dens = b.a / (bw * bh); if (dens < 0.4) { if (R) R.why = 'dens'; continue; }
    // střídání světlá/tmavá v několika řádcích původního obrazu (hystereze) – text má tahy písmen hustě vedle sebe
    let tr = 0;
    for (const f of [0.35, 0.5, 0.65]) {
      const row = Math.round(b.y0 + f * (bh - 1)) * w, n = bw, rad = Math.max(3, bh);
      const pre = new Float64Array(n + 1); let lo = 1e9, hi = -1;
      for (let k = 0; k < n; k++) { const v = g[row + b.x0 + k]; pre[k + 1] = pre[k] + v; if (v < lo) lo = v; if (v > hi) hi = v; }
      const hy = Math.max(4, 0.1 * (hi - lo)); let st = 0;
      for (let k = 0; k < n; k++) {
        const a0 = Math.max(0, k - rad), a1 = Math.min(n, k + rad + 1), avg = (pre[a1] - pre[a0]) / (a1 - a0);
        const v = g[row + b.x0 + k];
        if (v > avg + hy && st !== 1) { if (st) tr++; st = 1; } else if (v < avg - hy && st !== -1) { if (st) tr++; st = -1; }
      }
    }
    const trans = tr / 3 / bw * bh; // přechodů na výšku řádku
    if (R) R.trans = +trans.toFixed(2);
    if (trans < (opts.minTrans ?? 1.2)) { if (R) R.why = 'trans'; continue; }
    lines.push({ x: b.x0, y: b.y0, w: bw, h: bh, dens: +dens.toFixed(2), trans: +trans.toFixed(2) });
  }
  return { lines, T, w, h, rej, maps: opts.debug ? { edge, m } : undefined };
}

// Herní telefon: jasný obdélník na výšku s tmavým rámečkem (stejný princip jako TV, jiný poměr stran).
export function findPhonePanel(scr, opts = {}) {
  const small = resizeGray(scr, 320);
  const c = screenCandidates(small, { aspect: 0.68, aspectSigma: 0.22, minAreaFrac: 0.03, ringTaus: [0.6, 0.78], quantiles: [0.3, 0.5, 0.7, 0.85] })
    .filter(c => c.sizeFrac < 0.75)[0];
  if (!c || c.score < (opts.minScore ?? 0.08)) return null;
  const xs = c.quad.map(p => p[0] / small.w), ys = c.quad.map(p => p[1] / small.h);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, score: c.score };
}

// Seskupí řádky do bloků a vybere oblast titulků (dole) a telefonu (vpravo, výš). Výstup v 0..1 obrazovky.
export function pickRegions(found, opts = {}) {
  const { lines, w, h } = found;
  const L = lines.slice().sort((a, b) => a.y - b.y);
  const blocks = [];
  for (const l of L) {
    let tgt = null;
    for (const b of blocks) {
      const lh = Math.max(l.h, b.lh);
      const xOver = Math.min(b.x1, l.x + l.w) - Math.max(b.x0, l.x);
      const vGap = l.y - b.y1, sameRow = Math.min(b.y1, l.y + l.h) - Math.max(b.y0, l.y) > 0.5 * l.h;
      if ((xOver > -lh && vGap < 1.9 * lh && vGap > -lh) || (sameRow && xOver > -3 * lh && l.y < b.y1)) { tgt = b; break; }
    }
    if (!tgt) blocks.push({ x0: l.x, y0: l.y, x1: l.x + l.w, y1: l.y + l.h, lh: l.h, n: 1, lines: [l] });
    else {
      tgt.x0 = Math.min(tgt.x0, l.x); tgt.y0 = Math.min(tgt.y0, l.y); tgt.x1 = Math.max(tgt.x1, l.x + l.w); tgt.y1 = Math.max(tgt.y1, l.y + l.h);
      tgt.lh = Math.max(tgt.lh, l.h); tgt.n++; tgt.lines.push(l);
    }
  }
  const cx = b => (b.x0 + b.x1) / 2 / w, cy = b => (b.y0 + b.y1) / 2 / h;
  const panel = found.phonePanel || null;
  const inPanel = b => panel && cx(b) > panel.x && cx(b) < panel.x + panel.w && cy(b) > panel.y && cy(b) < panel.y + panel.h;
  const isPhone = b => inPanel(b) || (!panel && cx(b) > 0.58 && (b.x1 - b.x0) / w < 0.42 && b.y0 / h < 0.5 && b.n >= 2);
  const phoneBlocks = blocks.filter(isPhone);
  const phone = phoneBlocks.sort((a, b) => b.n - a.n)[0] || null;
  const dialog = blocks.filter(b => !isPhone(b) && cy(b) > (opts.dialogMinY ?? 0.5));
  const pad = (b, px, pyTop, pyBot) => {
    const x0 = Math.max(0, b.x0 - px), y0 = Math.max(0, b.y0 - pyTop), x1 = Math.min(w, b.x1 + px), y1 = Math.min(h, b.y1 + pyBot);
    return { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
  };
  let dRoi = null;
  if (dialog.length) {
    const u = dialog.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), lh: Math.max(a.lh, b.lh) }));
    // titulky i dialogová okna bývají vodorovně na střed → rozšířit souměrně (useknutý řádek se tak nepřečte napůl)
    if (opts.symmetric !== false) { const x0 = Math.min(u.x0, w - u.x1), x1 = Math.max(u.x1, w - u.x0); u.x0 = x0; u.x1 = x1; }
    dRoi = pad(u, 1.2 * u.lh, 0.8 * u.lh, 1.8 * u.lh);
  }
  let pRoi = null;
  if (panel && phoneBlocks.length) { // celý displej telefonu (bez rámečku), ať se přečte i hlavička s odesílatelem
    const ix = panel.w * 0.03, iy = panel.h * 0.02;
    pRoi = { x: panel.x + ix, y: panel.y + iy, w: panel.w - 2 * ix, h: panel.h - 2 * iy };
  } else if (phone) pRoi = pad(phone, 1.0 * phone.lh, 2.2 * phone.lh, 1.0 * phone.lh);
  return { dialog: dRoi, phone: pRoi, blocks: blocks.map(b => ({ x: b.x0 / w, y: b.y0 / h, w: (b.x1 - b.x0) / w, h: (b.y1 - b.y0) / h, n: b.n })) };
}

// ---------- celý automatický krok (stav: sledování TV) ----------
export class AutoScreen {
  constructor(opts = {}) { this.opts = opts; this.tracker = new ScreenTracker(opts.tracker); this.n = 0; }
  reset() { this.tracker.reset(); this.n = 0; }
  // frame: {data RGBA, width, height} (doporučeno ~800 px delší strana)
  process(frame, opts = {}) {
    const t0 = now();
    const gray = toGray(frame, this.opts.maxSide ?? 800);
    let det = { quad: null };
    if (!opts.noDetect) {
      // TV už je zaměřená: jen ověřit hrany a zpřesnit (levné); plné hledání jen občas nebo při ztrátě
      const tq = this.tracker.locked ? this.tracker.quad : null;
      if (tq && this.n % (this.opts.fullEvery ?? 6) !== 0) det = verifyScreen(gray, tq, this.opts);
      if (!det.quad) det = detectScreen(gray, { ...this.opts, hint: this.tracker.quad });
    }
    const t1 = now();
    const quad = opts.noDetect ? null : this.tracker.push(det.quad);
    const status = this.tracker.locked ? 'locked' : quad ? 'found' : 'searching';
    const scr = warpScreen(gray, quad, 640, 360);
    const tl = findTextLines(scr, this.opts.text);
    tl.phonePanel = this.opts.phone === false ? null : findPhonePanel(scr);
    const rois = pickRegions(tl, this.opts.regions);
    this.n++;
    return { status, quad, raw: det.quad, score: det.score, info: det.info, verified: !!det.verified, rois, lines: tl.lines.length,
      ms: { detect: Math.round(t1 - t0), text: Math.round(now() - t1) } };
  }
}

// Ověření známé polohy: podpora hran na zmenšeném snímku + zpřesnění. Vrací {quad|null}.
export function verifyScreen(frameGray, quadN, opts = {}) {
  const small = resizeGray(frameGray, opts.detectSide ?? 400);
  const q = quadN.map(([x, y]) => [x * small.w, y * small.h]);
  const e = edgeSupport(small, q);
  const sorted = e.sides.slice().sort((a, b) => a - b);
  const contrast = 0.6 * (e.sides.reduce((a, b) => a + b, 0) / 4) + 0.4 * sorted[0];
  if (contrast < (opts.verifyMin ?? 0.3)) return { quad: null, score: contrast };
  const r = refineQuad(frameGray, quadN.map(([x, y]) => [x * frameGray.w, y * frameGray.h]));
  return { quad: r.quad.map(([x, y]) => [x / frameGray.w, y / frameGray.h]), score: contrast, verified: true, refined: r.refined };
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
