// Bakes the models of the loading screen: assets/ui/loading/<key>.bin for each of the items of ITEM_ART (src/events/item-art.js), for the small WebGL draw in src/loading-tips.js (three.js is not
// there yet while the game loads). Layout: uint32 n (vertices), n x 3 signed normalised int16 positions (centred, scaled to a bounding sphere of radius 1), n x 4 uint8 colours (sRGB, the fourth byte selects material and projection).
// The items are unlit and vertex coloured (MeshBasicMaterial in the game), so the colour is all there is to draw. Run: node tools/loading/bake-items.mjs [key...]  (PD_NM, PD_CHROME as render-items.mjs)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const nm = process.env.PD_NM || path.join(root, 'tools/build/node_modules');
const puppeteer = createRequire(path.join(nm, 'x.js'))('puppeteer-core');
import {bakeSurfaces,surface} from './surfaces.mjs';
await bakeSurfaces(createRequire(path.join(nm,'x.js'))('sharp'));
const only = process.argv.slice(2), mime = { '.js': 'text/javascript', '.html': 'text/html' };
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); const f = u.startsWith('/three/') ? path.join(nm, 'three', u.slice(7)) : path.join(root, u);
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }).end(b); }); }).listen(0);
await new Promise(r => srv.once('listening', r));
fs.writeFileSync(path.join(root, '.bake-items.html'), `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three'; import { ITEM_ART } from '/src/events/item-art.js';
window.keys = Object.keys(ITEM_ART);
window.geo = k => { const g = ITEM_ART[k](); const p = g.attributes.position, c = g.attributes.color; g.computeBoundingBox(); const b = g.boundingBox, ct = b.getCenter(new THREE.Vector3()); g.computeBoundingSphere();
  let R = 0; for (let i = 0; i < p.count; i++) R = Math.max(R, Math.hypot(p.getX(i) - ct.x, p.getY(i) - ct.y, p.getZ(i) - ct.z));
  const pos = [], col = []; for (let i = 0; i < p.count; i++) { pos.push((p.getX(i) - ct.x) / R, (p.getY(i) - ct.y) / R, (p.getZ(i) - ct.z) / R); col.push(c.getX(i), c.getY(i), c.getZ(i)); } return { pos, col, indexed: !!g.index }; };
window.ready = true;</script>`);
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'shell', args: ['--no-sandbox'] });
const page = await browser.newPage(); page.on('pageerror', e => console.error('page:', e.message)); await page.goto(`http://127.0.0.1:${srv.address().port}/.bake-items.html`); await page.waitForFunction('window.ready', { timeout: 30000 });
const keys = await page.evaluate('window.keys'), dir = path.join(root, 'assets/ui/loading'); fs.mkdirSync(dir, { recursive: true });
const srgb = v => { v = Math.min(1, Math.max(0, v)); return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); };
let total = 0;
for (const k of keys) { if (only.length && !only.includes(k)) continue;
  const { pos, col, indexed } = await page.evaluate(k => window.geo(k), k); if (indexed) throw new Error(k + ' is indexed');
  const n = pos.length / 3, buf = Buffer.alloc(4 + n * 6 + n * 4); buf.writeUInt32LE(n, 0);
  for (let i = 0; i < n * 3; i++) buf.writeInt16LE(Math.round(pos[i]*32767), 4 + i * 2);
  for (let i = 0; i < n; i++) { const o = 4 + n * 6 + i * 4; buf[o] = srgb(col[i * 3]); buf[o + 1] = srgb(col[i * 3 + 1]); buf[o + 2] = srgb(col[i * 3 + 2]); buf[o + 3] = surface(k,pos,col,9*Math.floor(i/3)); }
  fs.writeFileSync(path.join(dir, k + '.bin'), buf); total += buf.length; console.log(k, n / 3, 'triangles', (buf.length / 1024).toFixed(0) + ' KB'); }
await browser.close(); srv.close(); fs.rmSync(path.join(root, '.bake-items.html')); console.log('total', (total / 1024).toFixed(0), 'KB');
