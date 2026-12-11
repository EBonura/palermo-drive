// In portrait on a phone the only thing seen, at every moment from the first paint, is the "turn your phone" prompt (the owner, 11 Dec 2026: the new loading screen once showed alone in portrait).
// node tools/loading/portrait-test.mjs [dir=repo root] [full]   Serves dir (a source tree or a built dist); without "full" only src/loading-tips.js runs, so the loading screen stays up.
// Checks, in a touch portrait window, now and a second later, that the topmost element at a grid of points is inside .rot; and that in landscape nothing of .rot is on top. Exit 1 on a failure. PD_NM, PD_CHROME as the other tools here.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), root = path.resolve(process.argv[2] || here), full = process.argv[3] === 'full', nm = process.env.PD_NM || path.join(here, 'tools/build/node_modules');
const puppeteer = createRequire(path.join(nm, 'x.js'))('puppeteer-core');
const T = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.bin': 'application/octet-stream', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { s.writeHead(404).end(); return; } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }).end(b); }); }).listen(0);
await new Promise(r => srv.once('listening', r));
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'shell', args: ['--mute-audio', '--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const check = async (name, w, h, wantRot) => {
  const page = await browser.newPage(); await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  if (!full) { await page.setRequestInterception(true); page.on('request', r => { const u = new URL(r.url()); /\.js$/.test(u.pathname) && !u.pathname.includes('loading-tips') ? r.abort() : r.continue(); }); }
  await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?lang=it`);
  for (const wait of [300, 1500, 4000]) {
    await new Promise(r => setTimeout(r, wait));
    const res = await page.evaluate(() => { const out = []; for (const fx of [.1, .5, .9]) for (const fy of [.1, .5, .9]) { const e = document.elementFromPoint(innerWidth * fx, innerHeight * fy); out.push(!!(e && e.closest('.rot')) + ':' + (e ? (e.id || e.className || e.tagName) : 'none')); } return out; });
    const onTop = res.filter(x => x.startsWith('true')).length, ok = wantRot ? onTop === 9 : onTop === 0;
    console.log(ok ? 'ok  ' : 'FAIL', name, `after ${wait} ms:`, wantRot ? `${onTop}/9 points show the prompt` : `${onTop}/9 points show the prompt (want 0)`, ok ? '' : res.join(' '));
    if (!ok) bad++;
  }
  await page.close();
};
await check('portrait phone', 390, 844, true);
await check('landscape phone', 844, 390, false);
await browser.close(); srv.close(); process.exit(bad ? 1 : 0);
