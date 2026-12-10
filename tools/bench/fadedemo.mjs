// (--mode bld | far | props: low to full buildings, far boxes to low buildings, prop cells coming in)
// Stills of the low-to-full building crossfade at frozen ramp values (the ramp runs 0.4 s in play, too fast to catch): node fadedemo.mjs --out DIR [--at x,z,th] [--phone]
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), phone = !!arg('phone', false);
const at = String(arg('at', '-1660,-3267,0.4726')); fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); await p.setViewport(phone ? { width: 844, height: 390, deviceScaleFactor: 1 } : { width: 1280, height: 720 });
await p.goto(base + `?help=0&debug&play&p2p=off&clean&${arg('q', false) ? arg('q') : 'at=' + at}${phone ? '&gfx=low' : ''}`, { waitUntil: 'domcontentloaded' });
await p.waitForFunction(() => !document.getElementById('loading') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
await wait(3000); await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {}); await wait(5000);
const shot = n => p.screenshot({ path: path.join(OUT, n + '.jpg'), type: 'jpeg', quality: 88 });
const mode = String(arg('mode', 'bld'));
await shot('a0-full');
const A = mode === 'bld' ? [0.001, 0.2, 0.4, 0.6, 0.8] : [0.001, 0.25, 0.5, 0.75];
if (mode === 'bld') { const n = await p.evaluate(() => window.game.world.fadeDemo(0.001)); console.log('tiles faded', n); await wait(1500);
  for (const a of A) { await p.evaluate((a) => window.game.world.fadeDemoSet(a), a); await wait(400); await shot('a' + String(a).replace('.', '')); } }
if (mode === 'far') { const n = await p.evaluate(() => window.game.world.fadeFarDemo(0.001)); console.log('tiles faded', n); await wait(1500);
  for (const a of A) { await p.evaluate((a) => window.game.world.fadeFarDemoSet(a), a); await wait(400); await shot('a' + String(a).replace('.', '')); } }
if (mode === 'props') {
  for (const a of A) {
    const n = await p.evaluate((a) => { window.__fadeFreeze.a = a; let n = 0; window.game.scene.traverse(o => { if (o.isInstancedMesh && o.name.startsWith('prop_') && !o.userData.sib && o.userData.fs !== undefined) { o.userData.fs = 0; n++; } }); return n; }, a);
    await wait(600); await shot('a' + String(a).replace('.', '')); if (a === A[0]) console.log('cells reset', n);
  }
  await p.evaluate(() => { window.__fadeFreeze.a = undefined; }); await wait(1500); await shot('a1');
}
await b.close(); srv.server.close(); process.exit(0);
