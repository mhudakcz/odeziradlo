// Web Worker: detekce TV a oblastí textu mimo hlavní vlákno (UI zůstane plynulé).
import { AutoScreen } from './tvdetect.js';
let auto = new AutoScreen();
self.onmessage = e => {
  const { id, cmd, frame, opts } = e.data;
  try {
    if (cmd === 'reset') { auto = new AutoScreen(opts || {}); self.postMessage({ id, ok: true }); return; }
    const r = auto.process(frame, opts || {});
    self.postMessage({ id, ok: true, r });
  } catch (err) { self.postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
