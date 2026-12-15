// tools/release/withbrowser.sh node tools/tests/newbookclub-street.mjs dist [/tmp/magione] [2|off]
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const index = JSON.parse(readFileSync('assets/peds/lpc/index.json'));
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu']
});
const srv = await startServer(process.argv[2]);
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 932, height: 430, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await page.goto(`http://127.0.0.1:${srv.port}/?debug&play&help=0&p2p=off&weather=clear&at=789,156,1&time=13&workers=${process.argv[4] || 2}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.__missions?.newbookclub?.count() === 20, { timeout: 60000 });
  await page.addStyleTag({ content: 'body>*:not(canvas){visibility:hidden!important}canvas{visibility:visible!important}' });
  const frames = { wide: [4, 5.5, 7, 0, 0, 0], notes: [.25, 2.65, 2.76, 0, .04, 1.65], sign: [1, 1.7, 6, 2.6, 1.4, 2.9], page: [.3, 1.7, 1.6, 2, .55, 1.8] };
  for (const [name, pose] of Object.entries(frames)) {
    const stats = await page.evaluate(async ([x, y, z, tx, ty, tz], { writers, cell, cols }) => {
      const { game: g } = window, h = g.groundY(776, 156), mesh = g.scene.getObjectByName('Newbookclub');
      g.filmCam = cam => { cam.position.set(776 + x, h + y, 156 + z); cam.lookAt(776 + tx, h + ty, 156 + tz); };
      const geo = mesh.geometry, pos = geo.attributes.position;
      const atlasCells = new Set(Object.values(writers).flat());
      const scripted = g.scene.getObjectByName('crowd_scripted').geometry;
      const attr = scripted.attributes.iA, variants = new Set();
      let writersSeen = 0;
      let start = performance.now(), frames = 0, last = pos.version, updates = 0;
      while (performance.now() - start < 550) {
        await new Promise(requestAnimationFrame);
        frames++;
        writersSeen = 0;
        for (let i = 0; i < scripted.instanceCount; i++) {
          const x = attr.getX(i) % 4096, y = attr.getY(i);
          const id = y / cell[1] * cols + x / cell[0];
          if (atlasCells.has(id)) { writersSeen++; variants.add(id); }
        }
        if (pos.version !== last) { updates++; last = pos.version; }
      }
      const bytes = Object.values(geo.attributes).reduce((n, a) => n + a.array.byteLength, geo.index.array.byteLength);
      return { frames, updates, writersSeen, poses: variants.size, tris: geo.index.count / 3, people: window.__missions.newbookclub.count(), bytes, active: mesh.visible, stage: !!g.scene.getObjectByName('dancehall') };
    }, pose, index);
    console.log(name, stats);
    assert.equal(stats.people, 20); assert.ok(stats.active && !stats.stage);
    assert.ok(stats.bytes < 2500 && stats.tris <= 60 && stats.updates === 0);
    assert.equal(stats.writersSeen, 20);
    assert.ok(stats.poses > 20, 'Expected both beats of the writing motion');
    if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '-' + name + '.png' });
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); srv.server.close(); }
