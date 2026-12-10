// Shader programs that first appear after the loading screen, while driving: when, which, what drew them. node progs.mjs [--flag nofade] [--desktop] [--secs 40]
import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const A = process.argv, i = A.indexOf('--' + k); if (i < 0) return d; const v = A[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
const ROOT = path.resolve(arg('root', path.resolve(HERE, '../..'))), flag = arg('flag', ''), secs = +arg('secs', 40), lat = +arg('lat', 38.153), lon = +arg('lon', 13.322), desktop = !!arg('desktop', false);
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const wait = ms => new Promise(r => setTimeout(r, ms));
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const p = await b.newPage(); p.on('pageerror', e => console.log('[pageerror]', String(e.message).slice(0, 200)));
await p.setViewport(desktop ? { width: 1280, height: 720 } : { width: 844, height: 390, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const tmp = await b.newPage(); await tmp.goto(base + '?help=0&p2p=off&clean', { waitUntil: 'domcontentloaded' });
const [x, z] = await tmp.evaluate(async (lat, lon, base) => (await import(base + 'src/core/core.js')).proj(lat, lon), lat, lon, base); await tmp.close();
await p.goto(base + `?help=0&debug&play&p2p=off&clean${desktop ? '' : '&gfx=low'}&at=${x.toFixed(1)},${z.toFixed(1)},0.5${flag ? '&' + flag : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForFunction(() => !document.getElementById('loading') && window.game?.car && window.game.world.manifest, { timeout: 240000, polling: 250 });
await p.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 240000, polling: 500 }).catch(() => {});
await wait(4000);
await p.evaluate(() => {   // watch every frame: programs that were not there before, the material and mesh that has them now, how long the frame took
  const G = window.game, R = G.renderer, known = new Set(R.info.programs.map(q => q.cacheKey)), log = (window.__pl = []); let last = performance.now();
  window.__pk = { par: R.extensions.has('KHR_parallel_shader_compile'), n0: known.size };
  const tick = () => {
    const now = performance.now(), ft = now - last; last = now;
    const fresh = R.info.programs.filter(q => !known.has(q.cacheKey));
    if (fresh.length) {
      for (const q of fresh) known.add(q.cacheKey);
      const who = [];
      G.scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { const pr = R.properties.get(m), cp = pr && pr.currentProgram; if (cp && fresh.some(q => q.cacheKey === cp.cacheKey)) who.push((o.name || o.parent?.name || '?') + ' | ' + m.type + (m.defines && m.defines.LODFADE !== undefined ? ' LODFADE' : '') + (m.name ? ' ' + m.name : '')); } });
      log.push({ t: +(now / 1000).toFixed(1), frameMs: +ft.toFixed(0), n: fresh.length, names: fresh.map(q => q.name).slice(0, 3), who: [...new Set(who)].slice(0, 4) });
    }
    requestAnimationFrame(tick);
  }; requestAnimationFrame(tick);
});
await p.keyboard.down('ArrowUp');
for (let s = 0; s < secs; s++) { await wait(1000); if (s % 10 === 9) { await p.keyboard.up('ArrowUp'); await p.keyboard.down('ArrowUp'); } }
await p.keyboard.up('ArrowUp');
const r = await p.evaluate(() => ({ log: window.__pl, pk: window.__pk, total: window.game.renderer.info.programs.length, pos: [window.game.car.x | 0, window.game.car.z | 0], fadeN: window.game.world.stat?.fadeN }));
console.log(JSON.stringify({ flag, desktop, parallelCompile: r.pk.par, programsAtStart: r.pk.n0, programsNow: r.total, newDuringDrive: r.log.reduce((a, e) => a + e.n, 0), pos: r.pos }));
for (const e of r.log) console.log(JSON.stringify(e));
await b.close(); srv.server.close(); process.exit(0);
