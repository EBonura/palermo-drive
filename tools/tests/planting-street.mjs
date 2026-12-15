// tools/release/withbrowser.sh node tools/tests/planting-street.mjs dist [/tmp/capture-prefix]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu']
});
const srv = await startServer(process.argv[2]);
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewport({ width: 1040, height: 520, hasTouch: true, isMobile: true });
  await page.evaluateOnNewDocument(() => {
    let seed = 4731;
    Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    window.__treeAudit = [];
  });
  await page.goto(`http://127.0.0.1:${srv.port}/?time=13&weather=clear&clean&help=0&play&debug&cloud=off&p2p=off&at=3735,3892,1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.world, { timeout: 60000 });
  await page.evaluate(() => {
    const y = game.groundY(3740, 3880);
    game.filmCam = c => { c.position.set(3770, y + 96, 3974); c.lookAt(3740, y, 3872); };
  });
  // Tree audit entries are emitted throughout a multi-frame job. Wait for
  // phase 3, when the tile has installed all its instances and colliders.
  const ready = key => page.waitForFunction(k => window.__props?.jobs.get(k)?.phase === 3,
    { timeout: 60000 }, key);
  await ready(207207);
  await new Promise(resolve => setTimeout(resolve, 1400));
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '-pitch.png' });
  const roots = await page.evaluate(() => __treeAudit.filter(a => a[0] === 207207));
  const patches = JSON.parse(readFileSync('world/tiles/7_7.json')).areas.filter(a => a.k === 'pitch');
  function inside(x, z, p) {
    let hit = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const a = p[i], b = p[i + 1], c = p[j], d = p[j + 1];
      if ((b > z) !== (d > z) && x < a + (c - a) * (z - b) / (d - b)) hit = !hit;
    }
    return hit;
  }
  for (const tier of ['far', 'near']) {
    const trees = roots.filter(a => a[1].startsWith('far_') === (tier === 'far'));
    const collisions = trees.filter(([, , x, z]) => patches.some(q => inside(x, z, q.p)));
    console.log({ tier, trees: trees.length, collisions: collisions.length });
    assert.ok(trees.length > 0);
    assert.equal(collisions.length, 0);
  }
  // Repeat the Foro Italico bus approach which originally had a palm
  // in the lane. The date palm on the traffic island should stay put.
  await page.goto(`http://127.0.0.1:${srv.port}/?time=13&weather=clear&clean&help=0&play&debug&cloud=off&p2p=off&at=1434,243.9,-2.61`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.world, { timeout: 60000 });
  await ready(202200);
  const { palms, colliders } = await page.evaluate(() => {
    game.setOnFoot(false);
    game.vehicle.takeStreetVehicle('autobus');
    game.vehicle.camState.mode = 1;
    const palms = __treeAudit.filter(a => a[1].includes('palm') && Math.hypot(a[2] - 1434, a[3] - 243.9) < 28);
    const colliders = __props.jobs.get(202200).colls.filter(c => c.im && c.model.startsWith('palm') &&
      Math.hypot(c.x - 1434, c.z - 243.9) < 28).map(c => [c.model, c.x, c.z]);
    return { palms, colliders };
  });
  await new Promise(resolve => setTimeout(resolve, 800));
  if (process.argv[3]) await page.screenshot({ path: process.argv[3] + '-bus.png' });
  assert.ok(!palms.some(a => Math.hypot(a[2] - 1424.253, a[3] - 229.479) < 1));
  assert.ok(palms.some(a => Math.hypot(a[2] - 1432.74, a[3] - 227.5) < 1));
  assert.ok(!colliders.some(([, x, z]) => Math.hypot(x - 1424.253, z - 229.479) < 1));
  assert.ok(colliders.some(([model, x, z]) => model.startsWith('palm_date') && Math.hypot(x - 1432.74, z - 227.5) < 1));
  assert.deepEqual(errors, []);
} finally { await browser.close(); srv.server.close(); }
