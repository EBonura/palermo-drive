// Bakes the turntables of the loading screen: one transparent WebP strip of FRAMES views per item (assets/ui/loading/<key>.webp), from ITEM_ART in src/events/item-art.js.
// The loading screen cannot afford three.js (the bundle is what it waits for), so it shows a strip with a CSS animation instead. Run: node tools/loading/render-items.mjs [key...]
// Needs puppeteer-core, sharp and three from tools/build (npm ci there) and PD_CHROME (chrome-headless-shell).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const nm = process.env.PD_NM || path.join(root, 'tools/build/node_modules');
const req = createRequire(path.join(nm, 'x.js')); const puppeteer = req('puppeteer-core'); const sharp = req('sharp');
export const FRAMES = 48, SIZE = 224;
const only = process.argv.slice(2);
const mime = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = u.startsWith('/three/') ? path.join(nm, 'three', u.slice(7)) : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }).end(b); }); }).listen(0);
await new Promise(r => srv.once('listening', r)); const port = srv.address().port;
const page_html = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><body style="margin:0;background:transparent"><script type="module">
import * as THREE from 'three'; import { ITEM_ART } from '/src/events/item-art.js';
const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(${SIZE}, ${SIZE}); r.setClearColor(0, 0);
const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
window.keys = Object.keys(ITEM_ART);
window.frames = (k, n, el) => { const g = ITEM_ART[k](); g.computeBoundingBox(); g.computeBoundingSphere(); const c = g.boundingBox.getCenter(new THREE.Vector3()), R = g.boundingSphere.radius;
  const sc = new THREE.Scene(); sc.add(new THREE.Mesh(g, mat)); const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50), d = R / Math.sin(THREE.MathUtils.degToRad(15)) * 0.98, out = [];
  for (let i = 0; i < n; i++) { const az = i / n * Math.PI * 2 + 0.5; cam.position.set(c.x + Math.sin(az) * Math.cos(el) * d, c.y + Math.sin(el) * d, c.z + Math.cos(az) * Math.cos(el) * d); cam.lookAt(c); r.render(sc, cam); out.push(r.domElement.toDataURL('image/png')); }
  g.dispose(); return out; };
window.ready = true;</script>`;
fs.writeFileSync(path.join(root, '.render-items.html'), page_html);
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'shell', args: ['--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] });
const page = await browser.newPage(); page.on('pageerror', e => console.error('page:', e.message)); await page.goto(`http://127.0.0.1:${port}/.render-items.html`); await page.waitForFunction('window.ready', { timeout: 30000 });
const keys = await page.evaluate('window.keys'); const dir = path.join(root, 'assets/ui/loading'); fs.mkdirSync(dir, { recursive: true });
for (const k of keys) { if (only.length && !only.includes(k)) continue;
  const urls = await page.evaluate((k, n, el) => window.frames(k, n, el), k, FRAMES, 0.38);
  const bufs = urls.map(u => Buffer.from(u.split(',')[1], 'base64'));
  const strip = await sharp({ create: { width: SIZE * FRAMES, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite(bufs.map((input, i) => ({ input, left: i * SIZE, top: 0 }))).webp({ quality: 80, alphaQuality: 80, effort: 6 }).toBuffer();
  fs.writeFileSync(path.join(dir, k + '.webp'), strip); console.log(k, (strip.length / 1024).toFixed(0) + ' KB'); }
await browser.close(); srv.close(); fs.rmSync(path.join(root, '.render-items.html'));
