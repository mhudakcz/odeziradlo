import { describe, it, expect } from 'vitest';
import { extractGray, autoInvert, otsu, preprocess } from '../app/js/imageproc.js';
import { homography } from '../app/js/core.js';

function img(w, h, f) { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y), i = (y * w + x) * 4; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } return { data: d, width: w, height: h }; }

describe('předzpracování', () => {
  it('narovnání: šikmý čtyřúhelník se vyřízne do obdélníku', () => {
    // bílý čtyřúhelník na černém; po narovnání podle jeho rohů má být výsledek celý bílý
    const quad = [[20, 10], [180, 30], [170, 110], [30, 90]];
    const inside = (x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const [a, b] = quad[i], [c, d] = quad[(i + 1) % 4]; s += Math.sign((c - a) * (y - b) - (d - b) * (x - a)); } return Math.abs(s) === 4; };
    const src = img(200, 120, (x, y) => inside(x, y) ? 255 : 0);
    const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], quad);
    const out = extractGray(src, { x: .1, y: .1, w: .8, h: .8 }, H, 1);
    const mean = out.g.reduce((a, b) => a + b, 0) / out.g.length;
    expect(mean).toBeGreaterThan(250);
  });
  it('autoInvert otočí tmavé pozadí', () => {
    const o = { g: Float32Array.from([10, 10, 10, 250]), w: 2, h: 2 }; autoInvert(o); expect(o.g[0]).toBe(245); expect(o.inverted).toBe(true);
  });
  it('otsu dá jen 0/255', () => {
    const o = { g: Float32Array.from([10, 20, 200, 220]), w: 2, h: 2 }; otsu(o); expect([...o.g]).toEqual([0, 0, 255, 255]);
  });
  it('malá oblast se zvětší (minH)', () => {
    const src = img(400, 300, () => 128);
    const out = preprocess(src, { x: .5, y: .1, w: .2, h: .5 }, null, { minH: 700 });
    expect(out.h).toBeGreaterThanOrEqual(690);
  });
});
