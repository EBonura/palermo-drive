// tools/release/withbrowser.sh node tools/tests/texture-memory.mjs --root <dist built with --minify=false>
// The pictures that leave the GPU when nothing near uses them (the old centre's landmarks, the adverts, the supermarkets' signs) and the canvases given back
// after upload (traffic signs, leaves): gone when far, the same picture when back, and after a lost context, and no shader linked for the return.
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const puppeteer = createRequire(path.resolve('tools/build/package.json'))('puppeteer-core');
const { startServer } = await import(path.resolve('tools/build/serve.mjs'));
const at = process.argv.indexOf('--root'), root = path.resolve(at > 0 ? process.argv[at + 1] : 'dist');
const CENTRE = [17, 0], AWAY = [-2722, -9110], FAST = [[-3800, -4350], [-5750, -6700], [2700, 3080], [6200, 3300], [-8250, -9250]];   // (AWAY: Mondello)
const { server, port } = await startServer(root, '');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = false;
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebGL: CONTEXT_LOST/.test(m.text())) errors.push(m.text()); });
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(() => {
    const NAMES = ['centro landmark', 'traffic signs', 'leaves', 'adverts', 'supermarkets'];
    window.__links = 0;
    const link = WebGL2RenderingContext.prototype.linkProgram;
    WebGL2RenderingContext.prototype.linkProgram = function (p) { window.__links++; return link.call(this, p); };
    window.__seen = new Map();   // name -> texture: kept, so a picture is looked at after its meshes have gone
    window.__look = () => {
      const { renderer: R, scene } = window.game, P = R.properties, gl = R.getContext();
      const add = (key, t) => { if (t?.isTexture && NAMES.includes(t.name)) window.__seen.set(t.name + '/' + key, t); };
      scene.traverse(o => { for (const m of [o.material].flat()) {
        if (!m) continue;
        const key = m.map?.name === 'centro landmark' ? o.name : '';
        for (const v of Object.values(m)) add(key, v);
        for (const u of Object.values(P.get(m).uniforms || {})) add(key, u?.value);
      } });
      const out = {}, was = gl.getParameter(gl.FRAMEBUFFER_BINDING), fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      for (const [key, t] of window.__seen) {
        if (!P.get(t).__webglTexture && t.image?.width > 1) R.initTexture(t);   // painted and waiting for its first draw (not in view, or still in the queue after a lost context)
        const h = P.get(t).__webglTexture;
        if (!h || !gl.isTexture(h)) { out[key] = null; continue; }
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, h, 0);
        const { width, height } = t.userData.w ? { width: t.userData.w, height: t.userData.h } : (t.userData.size ??= t.image.width > 1 ? { width: t.image.width, height: t.image.height } : window.__size?.[t.name] || { width: 512, height: 512 });
        const px = new Uint8Array(width * height * 4); gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const lit = px.some(v => v);
        const kept = window.__px ??= new Map(), old = kept.get(key); if (!old && lit) kept.set(key, px);
        let off = 0, most = 0; if (old?.length === px.length) for (let i = 0; i < px.length; i++) { const d = Math.abs(px[i] - old[i]); if (d) { off++; most = Math.max(most, d); } }
        out[key] = lit ? { size: `${width}x${height}`, off: off / px.length, most } : 'blank';
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, was); gl.deleteFramebuffer(fb);
      return out;
    };
    window.__size = { 'traffic signs': { width: 1024, height: 1024 }, leaves: { width: 1024, height: 512 }, adverts: { width: 512, height: 3328 }, supermarkets: { width: 1024, height: 1152 } };
  });
  await page.goto(`http://127.0.0.1:${port}/?help=0&fixres&debug&play&clean&p2p=off&peds=0&lend=1500&at=${CENTRE}&time=11&weather=clear`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.car && !document.querySelector('#loading:not(.gone)'), { timeout: 300000, polling: 250 });
  const settle = async () => {
    await sleep(6000);
    await page.waitForFunction(() => window.game.world.visiblePending() === 0, { timeout: 120000, polling: 250 });
    await sleep(6000);
  };
  const go = async ([x, z]) => {
    await page.evaluate((x, z) => { window.__there = false; window.game.world.teleport(x, z, () => { window.game.placeAt(x, z); window.__there = true; }); }, x, z);
    await page.waitForFunction(() => window.__there, { timeout: 150000, polling: 250 }).catch(() => { throw new Error(`never arrived at ${x}, ${z}`); });
    await settle();
  };
  const look = () => page.evaluate(() => window.__look());
  const loseAndRestore = async () => {
    await page.evaluate(() => { window.__lose = window.game.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
    await sleep(1500);
    await page.evaluate(() => window.__lose.restoreContext());
    await settle();
  };
  const pick = (o, name) => Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith(name + '/')));
  // Compared with the first time each picture was looked at. A canvas painted over several frames has slightly different curve edges from one painted at once (Chrome batches the
  // drawing by frame): Quattro Canti's wall painted while driving in has always differed from the wall painted behind the loading screen, in 0.4% of its values by at most 9 of 255.
  // The supermarkets' signs differ in fewer values but by more: 36 repaints on two builds (23 Dec 2026) gave 0 to 0.0026% of the values, by at most 23 or 69 of 255.
  const same = (now, name, what) => {
    const [maxOff, maxMost] = name === 'supermarkets' ? [0.0001, 80] : [0.005, 32];
    const b = Object.entries(pick(now, name));
    assert.ok(b.length, `${name}: none to compare (${what})`);
    let off = 0, most = 0;
    for (const [k, v] of b) { assert.ok(v?.size, `${k} is missing or blank ${what}`); assert.ok(v.off < maxOff && v.most < maxMost, `${k} differs ${what}: ${JSON.stringify(v)}`); if (v.off) { off++; most = Math.max(most, v.most); } }
    console.log(`ok ${name}: ${b.length} back ${what}${off ? `, ${off} with other curve edges (at most ${most} of 255)` : ', every byte the same'}`);
  };
  const gone = (o, name) => Object.values(pick(o, name)).filter(v => !v).length;

  await settle();
  const first = await look();
  same(first, 'centro landmark', 'at the start');
  await go(AWAY);
  const far = await look(), left = Object.values(pick(far, 'centro landmark')).filter(Boolean).length;
  console.log(`far from the centre: ${gone(far, 'centro landmark')} landmark pictures gone, ${left} kept warm`);
  assert.ok(gone(far, 'centro landmark') > 0, 'the landmarks keep every picture');
  let links = await page.evaluate(() => window.__links);
  await go(CENTRE);
  const back = await look();
  same(back, 'centro landmark', 'after leaving and coming back');
  same(back, 'traffic signs', 'after leaving and coming back');
  console.log('programs linked on the way back:', await page.evaluate(() => window.__links) - links);
  assert.equal(await page.evaluate(() => window.__links), links, 'the way back asked for a new shader');
  await loseAndRestore();
  const lost = await look();
  for (const n of ['centro landmark', 'traffic signs', 'leaves']) same(lost, n, 'after a lost context');
  await go(AWAY); await loseAndRestore(); await go(CENTRE);
  same(await look(), 'centro landmark', 'after a context lost while they were away');

  const live = {};   // adverts and supermarket signs: the first place that shows them
  let place = {};
  for (const p of FAST) {
    await go(p);
    const o = await look();
    for (const n of ['adverts', 'supermarkets']) { const v = Object.values(pick(o, n))[0]; if (!live[n] && v?.size) { live[n] = true; place[n] = p; } }
    if (live.adverts && live.supermarkets) break;
  }
  for (const n of ['adverts', 'supermarkets']) {
    assert.ok(live[n], `no ${n} at any of the places tried`);
    await go(n === 'adverts' ? CENTRE : AWAY);
    await sleep(3000);
    assert.equal(gone(await look(), n), 1, `${n} stay on the GPU with nobody using them`);
    await go(place[n]);
    same(await look(), n, 'after leaving and coming back');
    await loseAndRestore();
    same(await look(), n, 'after a lost context');
  }
  assert.deepEqual(errors, []);
  console.log('texture memory: ok');
} catch (e) { failed = true; console.error(e); } finally { await browser.close(); server.close(); }
process.exit(failed ? 1 : 0);
