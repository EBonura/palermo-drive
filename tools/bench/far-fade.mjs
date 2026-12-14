// tools/release/withbrowser.sh node tools/bench/far-fade.mjs dist-stg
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
  await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=-1660,-3267,0.4726`);
  await page.waitForFunction(() => window.game?.warm && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
  await page.waitForFunction(() => game.world.visiblePending() === 0, { timeout: 90000 });
  await new Promise(r => setTimeout(r, 4000));
  const result = await page.evaluate(() => {
    const { world, scene } = game;
    const attrs = [];
    scene.traverse(o => { if (o.geometry?.attributes.aFd) attrs.push(o.geometry.attributes.aFd); });
    // Emulate a full upload, then many hidden frames, partial updates and reset.
    const gpu = attrs.map(a => a.array.slice());
    for (const a of attrs) a.clearUpdateRanges();
    let partial = 0, whole = 0, changed = 0;
    function flush() {
      for (const [i, a] of attrs.entries()) {
        if (a.updateRanges.length > 16) throw Error('Repeated updates accumulated while culled');
        if (a.updateRanges.length) whole += a.array.byteLength;
        for (const { start, count } of a.updateRanges) {
          gpu[i].set(a.array.subarray(start, start + count), start);
          partial += count * 4;
        }
        if (gpu[i].some((x, j) => x !== a.array[j])) throw Error('Stale fade value');
        a.clearUpdateRanges();
      }
    }
    const tiles = world.fadeFarDemo(0.001);
    for (let i = 1; i <= 60; i++) world.fadeFarDemoSet(i / 100);
    flush();
    for (const a of attrs) if (a.array.includes(Math.fround(0.6))) changed++;
    world.fadeFarDemoSet(0.6);
    if (attrs.some(a => a.updateRanges.length)) throw Error('Redundant fade');
    world.fadeFarDemo(null);
    flush();
    for (const a of attrs) if (a.array.includes(Math.fround(0.6))) throw Error('Reset missed');
    return { tiles, changed, partial, whole };
  });
  console.log(result);
  assert.ok(result.tiles && result.changed && result.partial > 0 && result.partial < result.whole);
} finally { await browser.close(); server.close(); }
