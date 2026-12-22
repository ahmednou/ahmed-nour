import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const PORT = Number(process.env.MOBILE_E2E_PORT || 4173);
const HOST = '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2'
};

const uploadedMeta = new Map();

function resolveSafePath(urlPathname) {
  const cleanPath = decodeURIComponent(urlPathname.split('?')[0]);
  const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
  const full = path.resolve(ROOT_DIR, rel);
  if (!full.startsWith(ROOT_DIR)) return null;
  if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
    const idx = path.join(full, 'index.html');
    return fs.existsSync(idx) ? idx : null;
  }
  return fs.existsSync(full) && fs.statSync(full).isFile() ? full : null;
}

const server = http.createServer((req, res) => {
  const rawUrl = req.url || '/';
  const pathname = rawUrl.split('?')[0];

  if (req.method === 'PUT' && pathname.startsWith('/__mock_upload__/')) {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const key = pathname.slice('/__mock_upload__/'.length);
      const meta = {
        key,
        size: buf.length,
        isJpeg: buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xd8,
        uploadedAt: Date.now()
      };
      uploadedMeta.set(key, meta);
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, ...meta }));
    });
    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/__mock_upload_meta__/')) {
    const key = pathname.slice('/__mock_upload_meta__/'.length);
    const meta = uploadedMeta.get(key) || null;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ found: Boolean(meta), meta }));
    return;
  }

  if (req.method === 'DELETE' && pathname === '/__mock_upload_meta__') {
    uploadedMeta.clear();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  const filePath = resolveSafePath(rawUrl);
  if (!filePath) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Static test server listening at http://${HOST}:${PORT}`);
});
