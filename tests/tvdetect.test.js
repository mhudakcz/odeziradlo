import { describe, it, expect } from 'vitest';
import { polyArea, polyIoU, convexHull, hullToQuad, orderQuad, detectScreen, ScreenTracker, warpScreen, findTextLines, pickRegions,
  findPhonePanel, AutoScreen, toGray, verifyScreen } from '../app/js/tvdetect.js';
import { homography, applyH } from '../app/js/core.js';

// syntetická „fotka“: místnost, tmavý rámeček TV, jasná obrazovka (perspektiva), volitelně světlé okno a text
function scene({ w = 640, h = 360, quad, wall = 120, screen = 170, bezel = 14, window: win = null, text = true, phone = false }) {
  const data = new Uint8ClampedArray(w * h * 4);
  const Hinv = homography(quad.map(([x, y]) => [x * w, y * h]), [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const cx = quad.reduce((s, p) => s + p[0], 0) / 4 * w, cy = quad.reduce((s, p) => s + p[1], 0) / 4 * h;
  const outer = quad.map(([x, y]) => [cx + (x * w - cx) * 1.06, cy + (y * h - cy) * 1.08]);
  const Ho = homography(outer, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = wall + ((x * 7 + y * 13) % 9) - 4;
    const [u, t] = applyH(Hinv, x + 0.5, y + 0.5), [uo, to] = applyH(Ho, x + 0.5, y + 0.5);
    if (win && x > win[0] * w && x < win[2] * w && y > win[1] * h && y < win[3] * h) v = 245;
    if (uo >= 0 && uo <= 1 && to >= 0 && to <= 1) v = bezel;
    if (u >= 0 && u <= 1 && t >= 0 && t <= 1) {
      v = screen - 40 * t;
      if (text && t > 0.8 && t < 0.86 && u > 0.2 && u < 0.8 && Math.floor(u * 90) % 2 === 0) v = 255; // „písmena“
      if (phone && u > 0.72 && u < 0.92 && t > 0.08 && t < 0.62) {
        v = 235; if (u < 0.735 || u > 0.905 || t < 0.095 || t > 0.605) v = 10; // telefon s rámečkem
        else if (t > 0.2 && t < 0.24 && u > 0.75 && u < 0.88 && Math.floor(u * 160) % 2 === 0) v = 30;
      }
    }
    const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
  }
  return { data, width: w, height: h };
}
const Q = [[0.18, 0.16], [0.84, 0.2], [0.82, 0.8], [0.2, 0.86]];

describe('geometrie', () => {
  it('plocha a IoU čtyřúhelníků', () => {
    const a = [[0, 0], [2, 0], [2, 2], [0, 2]], b = [[1, 0], [3, 0], [3, 2], [1, 2]];
    expect(polyArea(a)).toBe(4);
    expect(polyIoU(a, a)).toBeCloseTo(1, 6);
    expect(polyIoU(a, b)).toBeCloseTo(2 / 6, 6);
    expect(polyIoU(a, [[5, 5], [6, 5], [6, 6], [5, 6]])).toBe(0);
  });
  it('konvexní obal → čtyřúhelník se zaoblenými rohy', () => {
    const pts = [];
    for (let i = 0; i <= 20; i++) pts.push([i, 0], [i, 10], [0, i / 2], [20, i / 2]);
    pts.push([0.3, 0.3], [19.7, 9.7]);
    const q = hullToQuad(convexHull(pts));
    expect(q).toHaveLength(4);
    expect(polyIoU(q, [[0, 0], [20, 0], [20, 10], [0, 10]])).toBeGreaterThan(0.97);
  });
  it('řazení rohů TL, TR, BR, BL', () => {
    expect(orderQuad([[10, 10], [0, 0], [0, 10], [10, 0]])).toEqual([[0, 0], [10, 0], [10, 10], [0, 10]]);
  });
});

describe('detekce obrazovky TV', () => {
  it('najde TV v perspektivě s tmavým rámečkem', () => {
    const d = detectScreen(toGray(scene({ quad: Q })));
    expect(d.quad).not.toBeNull();
    expect(polyIoU(d.quad, Q)).toBeGreaterThan(0.93);
  });
  it('najde TV i když je stejně jasná jako stěna (rozhoduje tmavý rámeček)', () => {
    const d = detectScreen(toGray(scene({ quad: Q, wall: 150, screen: 170 })));
    expect(polyIoU(d.quad, Q)).toBeGreaterThan(0.9);
  });
  it('jasné okno na výšku TV nepřebije', () => {
    const q = [[0.05, 0.25], [0.6, 0.22], [0.62, 0.78], [0.06, 0.8]];
    const d = detectScreen(toGray(scene({ quad: q, window: [0.7, 0.1, 0.95, 0.75] })));
    expect(polyIoU(d.quad, q)).toBeGreaterThan(0.9);
  });
  it('bez TV (prázdná stěna) nic nenajde', () => {
    const w = 320, h = 180, data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) { const v = 100 + (i % 13); data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255; }
    expect(detectScreen(toGray({ data, width: w, height: h })).quad).toBeNull();
  });
  it('ověření známé polohy je levné a drží rohy', () => {
    const g = toGray(scene({ quad: Q }));
    const v = verifyScreen(g, Q);
    expect(v.verified).toBe(true);
    expect(polyIoU(v.quad, Q)).toBeGreaterThan(0.93);
  });
});

describe('sledování mezi snímky', () => {
  it('zamkne se po 2 zásazích, vyhlazuje a jednorázový zákmit ignoruje', () => {
    const t = new ScreenTracker();
    t.push(Q); expect(t.locked).toBe(false);
    t.push(Q.map(([x, y]) => [x + 0.004, y])); expect(t.locked).toBe(true);
    const wrong = [[0.6, 0.6], [0.7, 0.6], [0.7, 0.7], [0.6, 0.7]];
    t.push(wrong); expect(polyIoU(t.quad, Q)).toBeGreaterThan(0.9); // jeden špatný snímek nepřepne
    t.push(Q); expect(polyIoU(t.quad, Q)).toBeGreaterThan(0.95);
  });
  it('po několika snímcích bez TV ji pustí', () => {
    const t = new ScreenTracker({ loseAfter: 3 });
    t.push(Q); t.push(Q); t.push(null); t.push(null); expect(t.quad).not.toBeNull(); t.push(null); expect(t.quad).toBeNull();
  });
});

describe('hledání textu v narovnané obrazovce', () => {
  it('najde titulky dole, ne v prázdné ploše', () => {
    const g = toGray(scene({ quad: Q }));
    const scr = warpScreen(g, Q, 640, 360);
    const f = findTextLines(scr);
    expect(f.lines.length).toBeGreaterThan(0);
    const r = pickRegions(f);
    expect(r.dialog).not.toBeNull();
    expect(r.dialog.y).toBeGreaterThan(0.6);
    expect(r.dialog.y + r.dialog.h).toBeGreaterThan(0.86);
  });
  it('bez textu nevrací žádnou oblast', () => {
    const scr = warpScreen(toGray(scene({ quad: Q, text: false })), Q, 640, 360);
    expect(pickRegions(findTextLines(scr)).dialog).toBeNull();
  });
  it('najde panel herního telefonu (na výšku, tmavý rámeček)', () => {
    const scr = warpScreen(toGray(scene({ quad: Q, phone: true })), Q, 640, 360);
    const p = findPhonePanel(scr);
    expect(p).not.toBeNull();
    expect(p.x).toBeGreaterThan(0.65); expect(p.x + p.w).toBeLessThan(0.97);
  });
  it('AutoScreen: celý krok vrací stav, rohy a oblasti; bez TV čte celý obraz', () => {
    const a = new AutoScreen();
    const f = scene({ quad: Q });
    let r = a.process(f); r = a.process(f);
    expect(r.status).toBe('locked');
    expect(polyIoU(r.quad, Q)).toBeGreaterThan(0.93);
    expect(r.rois.dialog).not.toBeNull();
    const b = new AutoScreen(); const r2 = b.process(f, { noDetect: true });
    expect(r2.quad).toBeNull(); expect(r2.status).toBe('searching');
  });
});
