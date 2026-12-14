// tools/release/withbrowser.sh node tools/bench/prop-visibility.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
import { SCENES, PAGE_DRIVER } from '../perf/drives.mjs';

const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  for (const name of ['foroBack', 'viale']) {
    const page = await browser.newPage(), route = SCENES[name];
    const [x,z,u,v] = route.line, at = [x,z,Math.atan2(u-x,v-z)];
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await page.evaluate(PAGE_DRIVER);
    const result = await page.evaluate(async ({ line, v }) => {
      const lean = game.lean, initial = lean.stats().rebuilds;
      let checks = 0, skipped = 0, transitions = 0;
      const last = new WeakMap();
      window.__drv.start(line, v);
      try {
        for (let f = 0; f < 1200; f++) {
          await new Promise(requestAnimationFrame);
          const leaves = lean.debug.leaves();
          const words = leaves.find(o => o._cellLevel)?._cellLevel.words;
          if (!words) continue;
          for (let n = 0; n < leaves.length; n++) {
            const o = leaves[n], row = o._cellLevel;
            const bit = !!(words[n >>> 5] & (1 << (n & 31)));
            if (row && (row.slot !== n || row.words !== words)) throw Error('Stale slot ' + n);
            if (bit !== (!row || o.visible)) throw Error('Wrong visibility for ' + o.name + ' at ' + n);
            if (!bit) skipped++;
            checks++;
            if (row) {
              if (last.has(o) && last.get(o) !== bit) transitions++;
              last.set(o, bit);
            }
          }
        }
      } finally { window.__drv.stop(); }
      return { checks, skipped, transitions, rebuilds: lean.stats().rebuilds - initial, ...window.__drv.status() };
    }, route);
    console.log(name, result);
    assert.ok(result.dist > 50 && result.rebuilds && result.transitions && result.skipped);
    if (name === 'viale') assert.ok(result.z < -1000, 'Did not cross a tile edge');
    await page.close();
  }
} finally { await browser.close(); server.close(); }
