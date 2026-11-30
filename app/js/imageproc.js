// Předzpracování obrazu pro OCR. Čisté funkce nad poli (testovatelné v Node).
import { applyH } from './core.js';

// Vyřízne ROI a (volitelně) narovná perspektivu.
// src: {data:RGBA, width, height}; roi: {x,y,w,h} v souřadnicích 0..1 (narovnané obrazovky)
// H: homografie z normalizované obrazovky (0..1) do pixelů zdroje, nebo null.
export function extractGray(src, roi, H, scale = 2, maxW = 1800) {
  const { data, width: sw, height: sh } = src;
  // velikost ROI ve zdrojových pixelech (odhad z rohů)
  const map = H
    ? (u, v) => applyH(H, u, v)
    : (u, v) => [u * sw, v * sh];
  const p00 = map(roi.x, roi.y), p10 = map(roi.x + roi.w, roi.y), p01 = map(roi.x, roi.y + roi.h);
  const srcW = Math.hypot(p10[0] - p00[0], p10[1] - p00[1]);
  const srcH = Math.hypot(p01[0] - p00[0], p01[1] - p00[1]);
  let s = scale;
  if (srcW * s > maxW) s = maxW / srcW;
  const ow = Math.max(8, Math.round(srcW * s)), oh = Math.max(8, Math.round(srcH * s));
  const out = new Float32Array(ow * oh);
  for (let y = 0; y < oh; y++) {
    const v = roi.y + (y + 0.5) / oh * roi.h;
    for (let x = 0; x < ow; x++) {
      const u = roi.x + (x + 0.5) / ow * roi.w;
      let [fx, fy] = map(u, v);
      fx -= 0.5; fy -= 0.5;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const ax = fx - x0, ay = fy - y0;
      let acc = 0;
      for (let k = 0; k < 4; k++) {
        const xx = Math.min(sw - 1, Math.max(0, x0 + (k & 1)));
        const yy = Math.min(sh - 1, Math.max(0, y0 + (k >> 1)));
        const wgt = ((k & 1) ? ax : 1 - ax) * ((k >> 1) ? ay : 1 - ay);
        const i = (yy * sw + xx) * 4;
        acc += wgt * (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      }
      out[y * ow + x] = acc;
    }
  }
  return { g: out, w: ow, h: oh };
}

function boxBlur(g, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let acc = 0; const row = y * w;
    for (let x = -r; x <= r; x++) acc += g[row + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = acc / (2 * r + 1);
      acc += g[row + Math.min(w - 1, x + r + 1)] - g[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = -r; y <= r; y++) acc += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / (2 * r + 1);
      acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
  return out;
}

// Roztažení kontrastu (percentily) – kompenzuje odlesk a nerovnoměrné světlo.
export function stretch(img, lo = 0.02, hi = 0.98) {
  const { g } = img; const hist = new Uint32Array(256);
  for (let i = 0; i < g.length; i++) hist[Math.max(0, Math.min(255, g[i] | 0))]++;
  let c = 0, a = 0, b = 255;
  for (let i = 0; i < 256; i++) { c += hist[i]; if (c >= g.length * lo) { a = i; break; } }
  c = 0;
  for (let i = 255; i >= 0; i--) { c += hist[i]; if (c >= g.length * (1 - hi)) { b = i; break; } }
  const k = 255 / Math.max(1, b - a);
  for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, (g[i] - a) * k));
  return img;
}

// Odečtení pozadí (velké rozmazání) – vyrovná gradient odlesku.
export function flattenBackground(img, radiusFrac = 0.08) {
  const { g, w, h } = img;
  const r = Math.max(8, Math.round(Math.min(w, h) * radiusFrac));
  const bg = boxBlur(g, w, h, r);
  for (let i = 0; i < g.length; i++) g[i] = 128 + (g[i] - bg[i]);
  return img;
}

export function unsharp(img, r = 2, amount = 1.0) {
  const { g, w, h } = img; const b = boxBlur(g, w, h, r);
  for (let i = 0; i < g.length; i++) g[i] = Math.max(0, Math.min(255, g[i] + amount * (g[i] - b[i])));
  return img;
}

export function denoise(img, r = 1) { img.g = boxBlur(img.g, img.w, img.h, r); return img; }

// Text má být tmavý na světlém. invert: true | false | 'auto' (odhad podle mediánu).
export function autoInvert(img, invert = 'auto') {
  const { g } = img;
  let inv = invert;
  if (invert === 'auto') {
    const sample = [];
    for (let i = 0; i < g.length; i += 7) sample.push(g[i]);
    sample.sort((a, b) => a - b);
    inv = sample[sample.length >> 1] < 128;
  }
  if (inv) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];
  img.inverted = inv;
  return img;
}

export function otsu(img) {
  const { g } = img; const hist = new Float64Array(256);
  for (let i = 0; i < g.length; i++) hist[Math.max(0, Math.min(255, g[i] | 0))]++;
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sB = 0, wB = 0, best = 0, t = 127;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue; const wF = g.length - wB; if (!wF) break;
    sB += i * hist[i]; const mB = sB / wB, mF = (sum - sB) / wF;
    const v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; t = i; }
  }
  for (let i = 0; i < g.length; i++) g[i] = g[i] > t ? 255 : 0;
  return img;
}

// Adaptivní práh (Bradley přes box blur), okno podle výšky ROI (≈ 2–3 výšky písma).
export function adaptiveThreshold(img, winFrac = 0.14, k = 0.10) {
  const { g, w, h } = img;
  const r = Math.max(6, Math.round(Math.min(h * winFrac, w * 0.1)));
  const mean = boxBlur(g, w, h, r);
  for (let i = 0; i < g.length; i++) g[i] = g[i] < mean[i] * (1 - k) ? 0 : 255;
  return img;
}

// Celý řetězec. mode: 'adaptive' | 'otsu' | 'gray'; invert: true | false | 'auto'
// minW/minH: malé oblasti (telefon v dálce) se zvětší, aby písmo mělo pro OCR aspoň ~25 px.
export function preprocess(src, roi, H, opts = {}) {
  const { mode = 'otsu', scale = 2, sharpen = true, invert = 'auto', minW = 1200, minH = 0 } = opts;
  const est = extractSize(src, roi, H);
  let s = Math.max(scale, minW / est.w, minH / est.h);
  s = Math.min(s, 1800 / est.w, 6);
  let img = extractGray(src, roi, H, s, 1800);
  autoInvert(img, invert);
  denoise(img, 1);
  if (sharpen) unsharp(img, 2, 1.2);
  if (mode === 'adaptive') { stretch(img); adaptiveThreshold(img); }
  else { flattenBackground(img); stretch(img); if (mode === 'otsu') otsu(img); }
  return img;
}

export function extractSize(src, roi, H) {
  const map = H ? (u, v) => applyH(H, u, v) : (u, v) => [u * src.width, v * src.height];
  const p00 = map(roi.x, roi.y), p10 = map(roi.x + roi.w, roi.y), p01 = map(roi.x, roi.y + roi.h);
  return { w: Math.hypot(p10[0] - p00[0], p10[1] - p00[1]), h: Math.hypot(p01[0] - p00[0], p01[1] - p00[1]) };
}

export function toRGBA(img) {
  const { g, w, h } = img; const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < g.length; i++) { const v = g[i]; out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v; out[i * 4 + 3] = 255; }
  return out;
}
