// tools/release/withbrowser.sh node tools/bench/magione.mjs [hour] [build directory]
// Enter, leave and re-enter the dancehall radius with mobile controls.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from '../build/serve.mjs';
import { inNightHours } from '../../src/core/night-hours.js';

const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const hour = Number(process.argv[2] ?? 21);
const night = inNightHours(hour);
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const srv = await startServer(process.argv[3] || fileURLToPath(new URL('../../', import.meta.url)));
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 932, height: 430, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await page.goto(`http://127.0.0.1:${srv.port}/?debug&play&help=0&p2p=off&weather=clear&at=510,156,1&time=${hour}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car && window.__dancehall, { timeout: 120000 });
  let baseline;
  for (const x of [510, 590, 660, 776, 590, 510, 660]) {
    const sample = await page.evaluate(async x => {
      const { world, placeAt, scene, renderer } = window.game;
      let last = performance.now(), worst = 0;
      const start = last, frame = renderer.info.render.frame;
      placeAt(x, 156, 1);
      world.teleport(x, 156, () => placeAt(x, 156, 1));
      while (last - start < 2500) {
        await new Promise(requestAnimationFrame);
        const now = performance.now();
        worst = Math.max(worst, now - last);
        last = now;
      }
      let lights = 0;
      scene.traverseVisible(o => { if (o.isPointLight) lights++; });
      const { active, crowd } = window.__dancehall.state();
      const groups = scene.getObjectByName('dancehall')?.userData.stacks.children.flatMap(m => m.geometry.groups.map(g => g.count));

      return { x, active, crowd, lights, groups, stage: !!scene.getObjectByName('dancehall'), frames: renderer.info.render.frame - frame,
        programs: renderer.info.programs.length, worstMs: Math.round(worst) };
    }, x);
    console.log(JSON.stringify(sample));
    baseline ??= sample.lights;
    assert.equal(sample.lights, baseline, 'Stage changed the city shader light count');
    assert.equal(sample.active, night && x >= 660);
    assert.equal(sample.stage, sample.active);
    if (sample.active) assert.deepEqual(sample.groups, [480, 48, 24, 24]);
    assert.equal(sample.crowd > 0, sample.active);
    assert.ok(sample.frames > 1);
    assert.deepEqual(errors, []);
  }
} finally {
  await browser.close();
  srv.server.close();
}
