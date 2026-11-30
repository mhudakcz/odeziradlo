// Jednoduchý statický server pro testy (jen localhost).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webm': 'video/webm', '.mp4': 'video/mp4', '.gz': 'application/gzip', '.webmanifest': 'application/manifest+json', '.wasm': 'application/wasm' };
export function serve(port = 0) {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end('404'); }
      r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(port, '127.0.0.1', () => res({ server: s, url: `http://127.0.0.1:${s.address().port}` }));
  });
}
if (process.argv[1] && process.argv[1].endsWith('serve.mjs')) serve(+process.argv[2] || 8123).then(({ url }) => console.log(url));
