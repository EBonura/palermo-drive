// tools/release/withbrowser.sh node tools/bench/bellini-patrol.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=22&weather=clear&at=133,229,-2.6`);
  await page.waitForFunction(() => window.game?.warm && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
  const present = () => page.waitForFunction(() => window.__dancers.patrol()?.parent === game.scene, { timeout: 15000 });
  const inspect = () => page.evaluate(() => {
    const o = window.__dancers.patrol();
    return { id: o.id, geo: o.geometry.id, count: game.scene.children.filter(m => m.name === 'paf_patrol').length,
      ready: game.warm.seen.get(o.material)?.has(game.warm.kind(o)), pos: o.position.toArray() };
  });
  await page.evaluate(() => game.placeAt(78, 121));
  await present();
  const first = await inspect();
  assert.equal(first.count, 1);
  assert.ok(first.ready);
  await page.evaluate(() => game.placeAt(500, 500));
  await page.waitForFunction(() => !window.__dancers.patrol() && !game.scene.getObjectByName('paf_patrol'), { timeout: 15000 });
  await page.evaluate(() => game.placeAt(78, 121));
  await present();
  assert.deepEqual(await inspect(), first);
  console.log('One prepared patrol car leaves and returns with the same model and position.');
} finally { await browser.close(); server.close(); }
