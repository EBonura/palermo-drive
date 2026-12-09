// Stills at fixed poses, for before/after pictures. ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node shots.mjs --root DIR --out DIR [--flag notreefar] [--phone]
//   poses: liberta (the car on Via Liberta looking down the avenue), favorita (free camera 900 m from the wood), citta (free camera high over the city)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), OUT = path.resolve(arg('out', path.join(HERE, 'shots'))), flag = arg('flag', ''), phone = !!arg('phone', false);
fs.mkdirSync(OUT, { recursive: true });
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const POSES = {
  liberta: 'at=-1660,-3267,0.4726',
  favorita: 'campos=-1000,110,-3650&look=-1750,15,-4300',
  citta: 'campos=-1500,330,-4700&look=0,0,0',
  citta2: 'campos=1500,260,-1200&look=-1000,0,-3500',
};
const only = arg('pose', ''), srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--autoplay-policy=no-user-gesture-required'] });
for (const [name, q] of Object.entries(POSES)) {
  if (only && only !== name) continue;
  const p = await b.newPage(), errs = [];
  await p.setViewport(phone ? { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { width: 1280, height: 720 });
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 300))); p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  await p.goto(base + `?help=0&debug&play&p2p=off&clean${phone ? '&gfx=low' : ''}&${q}${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => !document.getElementById('loading') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
  await wait(3000);
  await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {});
  await wait(6000);
  await p.screenshot({ path: path.join(OUT, name + (phone ? '-phone' : '') + '.jpg'), type: 'jpeg', quality: 88 });
  console.log(name, 'errors', errs.length, errs.slice(0, 3));
  await p.close();
}
await b.close(); srv.server.close(); process.exit(0);
