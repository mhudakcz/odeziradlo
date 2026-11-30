// Detektor TV mimo hlavní vlákno (Web Worker s ES moduly); když worker nejde, běží přímo zde.
import { AutoScreen } from './tvdetect.js';

export async function createDetector(opts = {}) {
  let worker = null;
  try {
    worker = new Worker(new URL('./detect.worker.js', import.meta.url), { type: 'module' });
    const ok = await call(worker, { cmd: 'reset', opts }, 4000);
    if (!ok) throw new Error('worker neodpověděl');
  } catch (e) {
    worker?.terminate?.(); worker = null;
    console.warn('Detekce TV běží na hlavním vlákně:', e.message);
  }
  if (!worker) {
    let auto = new AutoScreen(opts);
    return { mode: 'main', process: async f => auto.process(f), reset: () => { auto = new AutoScreen(opts); } };
  }
  return {
    mode: 'worker',
    process: async f => {
      const frame = { data: f.data, width: f.width, height: f.height };
      const res = await call(worker, { cmd: 'process', frame }, 10000, [f.data.buffer]);
      return res;
    },
    reset: () => { call(worker, { cmd: 'reset', opts }, 4000); },
  };
}

let seq = 0;
function call(worker, msg, timeoutMs, transfer = []) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => { worker.removeEventListener('message', on); reject(new Error('časový limit detekce')); }, timeoutMs);
    const on = e => {
      if (e.data?.id !== id) return;
      clearTimeout(t); worker.removeEventListener('message', on);
      e.data.ok ? resolve(e.data.r ?? true) : reject(new Error(e.data.error));
    };
    worker.addEventListener('message', on);
    worker.addEventListener('error', ev => { clearTimeout(t); reject(new Error(ev.message || 'chyba workeru')); }, { once: true });
    worker.postMessage({ id, ...msg }, transfer);
  });
}
