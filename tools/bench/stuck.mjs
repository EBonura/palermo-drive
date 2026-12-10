// A parked phone at a place for 30 s: no crossfade may stay alive, no tile may show no building level, no mesh may sit at a partial dither.
// ~/.cache/palermo-drive/stg-wt/tools/release/withbrowser.sh node stuck.mjs [--lat 38.153 --lon 13.322] [--secs 30] [--flag nofade] [--drive]
import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), flag = arg('flag', ''), secs = +arg('secs', 30), lat = +arg('lat', 38.153), lon = +arg('lon', 13.322), desktop = !!arg('desktop', false);
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e.message).slice(0, 200)));
await p.setViewport(desktop ? { width: 1280, height: 720 } : { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const tmp = await b.newPage(); await tmp.goto(base + '?help=0&p2p=off&clean', { waitUntil: 'domcontentloaded' });
const [x, z] = await tmp.evaluate(async (lat, lon, base) => (await import(base + 'src/core/core.js')).proj(lat, lon), lat, lon, base); await tmp.close();
console.log('at', x.toFixed(0), z.toFixed(0));
await p.goto(base + `?help=0&debug&play&p2p=off&clean${desktop ? '' : '&gfx=low'}&at=${x.toFixed(1)},${z.toFixed(1)},0.5${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForFunction(() => !document.getElementById('loading') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
await wait(3000); await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {});
let bad = 0, pAge = 0; const age = new Map(), bareAge = new Map();
const WP = arg('drive', false) ? [[0, 0], [600, 0], [0, 0], [0, 1200], [0, 0], [-1500, 0], [0, 0]] : [], home = await p.evaluate(() => [window.game.car.x, window.game.car.z]);
let wi = 0;
for (let s = 0; s < (WP.length ? WP.length * 8 : secs); s++) {
  if (WP.length && s % 8 === 0) { const [dx, dz] = WP[wi++]; await p.evaluate((x, z) => { const c = window.game.car; c.x = x; c.z = z; c.vx = c.vz = 0; if ('speed' in c) c.speed = 0; }, home[0] + dx, home[1] + dz); console.log('-> waypoint', dx, dz); }
  const r = await p.evaluate(() => {
    const G = window.game, c = G.camera.position, a = G.world.audit(c.x, c.z, 1400), part = [];
    G.scene.traverse(o => { if (o.userData && (o.userData.fs === 2 || o.userData.fs === 3)) part.push((o.name || o.parent?.name || '?') + ':' + o.userData.fs + ':' + o.userData.fa.toFixed(2)); });
    return { bare: a.bare, fades: a.fades, partial: part.length, partialNames: [...new Set(part.map(q => q.split(':')[0]))].slice(0, 6), pos: [c.x | 0, c.z | 0], tiles: a.tiles };
  });
  if (s % 5 === 0 || r.bare.length) console.log(s + 's', JSON.stringify(r));
  const seen = new Set(r.fades.map(f => f[0] + f[1])); for (const k of seen) age.set(k, (age.get(k) || 0) + 1); for (const k of [...age.keys()]) if (!seen.has(k)) age.delete(k);
  const bk = new Set(r.bare.map(q => q[0])); for (const k of bk) bareAge.set(k, (bareAge.get(k) || 0) + 1); for (const k of [...bareAge.keys()]) if (!bk.has(k)) bareAge.delete(k);
  const old = [...age.entries()].filter(([, n]) => n > 3), bareOld = [...bareAge.entries()].filter(([, n]) => n > 3);
  if (old.length || bareOld.length || (!WP.length && s > 3 && (pAge = r.partial ? pAge + 1 : 0) > 6)) { bad++; console.log('ASSERT', s + 's', 'fades older than 3 s', JSON.stringify(old), 'tiles with no building level for 3 s', JSON.stringify(bareOld)); }
  await wait(1000);
}
await p.screenshot({ path: path.resolve(arg('out', '/private/tmp/claude-501/s/790155976573/scratchpad/stuck.jpg')), type: 'jpeg', quality: 85 });
console.log(bad ? 'FAIL stuck/bare samples: ' + bad : 'OK'); await b.close(); srv.server.close(); process.exit(bad ? 1 : 0);
