// Local development HTTP server for the Asset Baking Laboratory (LAN-capable).
// Strictly allowlisted paths, blocks traversal/dotfiles/.git/.env/backups, sets Vary & Content-Length.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve('.');
const ALLOWED_PREFIXES = [
  'tools/baking/',
  'src/',
  'assets/',
  'tools/build/node_modules/three/',
];
const BLOCKED_FILES = new Set(['src/main.js', 'src/world.js', 'src/ui.js']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.ktx2': 'image/ktx2',
  '.pdg': 'application/octet-stream',
  '.pdt': 'application/octet-stream',
  '.pdp': 'application/octet-stream',
  '.bin': 'application/octet-stream',
};

export function resolveSafeLabPath(reqUrl, rootDir = ROOT) {
  let rawPath;
  try {
    rawPath = decodeURIComponent(new URL(reqUrl, 'http://127.0.0.1').pathname);
  } catch {
    return null;
  }
  if (rawPath === '/') rawPath = '/tools/baking/lab.html';
  if (rawPath.includes('\0') || rawPath.includes('..') || rawPath.includes('\\')) return null;

  const rel = rawPath.replace(/^\/+/, '');
  const segments = rel.split('/');
  if (segments.some(s => !s || s.startsWith('.'))) return null;
  if (/^(backup|dist|node_modules)$/i.test(segments[0])) return null;
  if (BLOCKED_FILES.has(rel)) return null;
  if (!ALLOWED_PREFIXES.some(p => rel === p || rel.startsWith(p))) return null;

  const resolved = path.resolve(rootDir, rel);
  if (!resolved.startsWith(rootDir + path.sep)) return null;
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) return null;

  const realRoot = fs.realpathSync(rootDir);
  const realTarget = fs.realpathSync(resolved);
  if (!realTarget.startsWith(realRoot + path.sep)) return null;
  return realTarget;
}

export function createLabServer() {
  return http.createServer((req, res) => {
    if (req.url === '/favicon.ico') { res.writeHead(204); res.end(); return; }
    const filePath = resolveSafeLabPath(req.url);
    if (!filePath) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const accept = req.headers['accept-encoding'] || '';
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Vary': 'Accept-Encoding',
      'Access-Control-Allow-Origin': '*',
    };

    if ((ext === '.pdg' || ext === '.pdp') && /\bbr\b/.test(accept) && fs.existsSync(`${filePath}.br`)) {
      const body = fs.readFileSync(`${filePath}.br`);
      headers['Content-Encoding'] = 'br';
      headers['Content-Length'] = body.byteLength;
      res.writeHead(200, headers);
      res.end(body);
      return;
    }
    if ((ext === '.pdg' || ext === '.pdp') && /\bgzip\b/.test(accept) && fs.existsSync(`${filePath}.gz`)) {
      const body = fs.readFileSync(`${filePath}.gz`);
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = body.byteLength;
      res.writeHead(200, headers);
      res.end(body);
      return;
    }

    let body = fs.readFileSync(filePath);
    if ((ext === '.html' || ext === '.js' || ext === '.json') && /\bgzip\b/.test(accept)) {
      body = zlib.gzipSync(body, { level: 6 });
      headers['Content-Encoding'] = 'gzip';
    }
    headers['Content-Length'] = body.byteLength;
    res.writeHead(200, headers);
    res.end(body);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const PORT = parseInt(process.argv[2] || '8095', 10);
  const server = createLabServer();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[serve-lab] http://127.0.0.1:${PORT}/tools/baking/lab.html (LAN: http://0.0.0.0:${PORT})`);
  });
}
