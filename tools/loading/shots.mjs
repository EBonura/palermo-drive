// Screenshots and a clip of the loading screen: node tools/loading/shots.mjs <outdir> [variants=abc] [item=sfinciuni]
// Serves the repo on a local port, blocks everything but the page, the tips script, fonts, css and the strip, so the loading screen stays up.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), nm = process.env.PD_NM || path.join(root, 'tools/build/node_modules');
const puppeteer = createRequire(path.join(nm, 'x.js'))('puppeteer-core');
const out = path.resolve(process.argv[2] || 'loading-shots'), vars = process.argv[3] || 'abc', item = process.argv[4] || 'sfinciuni'; fs.mkdirSync(out, { recursive: true });
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }).end(b); }); }).listen(0);
await new Promise(r => srv.once('listening', r)); const port = srv.address().port;
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'shell', args: ['--mute-audio', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--no-sandbox'] });
const VIEWS = { desktop: [1440, 810, 1, false], 'phone-land': [844, 390, 2, true], 'phone-port': [390, 844, 2, true] };
const open = async (v, vw) => { const [w, h, dpr, mob] = VIEWS[vw]; const page = await browser.newPage(); await page.setViewport({ width: w, height: h, deviceScaleFactor: dpr, isMobile: mob, hasTouch: mob }); await page.setRequestInterception(true);
  page.on('request', r => { const u = new URL(r.url()); /\.(js)$/.test(u.pathname) && !u.pathname.includes('loading-tips') ? r.abort() : r.continue(); });
  await page.goto(`http://127.0.0.1:${port}/index.html?item=${item}&lang=it`); await new Promise(r => setTimeout(r, 3200)); return page; };
for (const v of vars) {
  for (const vw of Object.keys(VIEWS)) { const page = await open(v, vw); await page.screenshot({ path: path.join(out, `${v}-${vw}.png`) }); await page.close(); }
  const page = await open(v, 'desktop'), dir = path.join(out, 'f' + v); fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < 90; i++) { await page.evaluate(t => document.getAnimations().forEach(a => { a.pause(); a.currentTime = t; }), i * (1000 / 15) * 1.0 + 0); await page.screenshot({ path: path.join(dir, String(i).padStart(3, '0') + '.png') }); }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '15', '-i', path.join(dir, '%03d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(out, `${v}-clip.mp4`)]); fs.rmSync(dir, { recursive: true }); await page.close();
}
await browser.close(); srv.close();
