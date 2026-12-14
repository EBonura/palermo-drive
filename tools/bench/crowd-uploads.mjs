// tools/release/withbrowser.sh node tools/bench/crowd-uploads.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  for (const at of ['78,121,-2.6', '-1267.1,-2500,0.4726']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=22&weather=rain&at=${at}`);
    await page.waitForFunction(() => window.game?.pedestrians && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(r => setTimeout(r, 3500));
    const result = await page.evaluate(async () => {
      const gl = game.renderer.getContext();
      const geo = game.scene.getObjectByName('crowd_scripted').geometry;
      const shadow = game.scene.getObjectByName('crowd_scripted_shadows').geometry;
      const attrs = new Map(['iPos', 'iA', 'iB'].map(k => [geo.attributes[k].array, geo.attributes[k]]));
      const original = gl.bufferSubData;
      let checks = 0, full = 0, sent = 0, error = '';
      gl.bufferSubData = function (target, offset, array, first, length) {
        const res = original.apply(this, arguments);
        const attr = attrs.get(array);
        if (attr && checks < 36) {
          const need = geo.instanceCount * attr.itemSize;
          if (offset || first || length !== need || shadow.instanceCount > geo.instanceCount) error = `expected ${need}, got ${length}`;
          const live = new Uint32Array(need), cpu = new Uint32Array(array.buffer, array.byteOffset, need);
          gl.getBufferSubData(target, 0, live);
          if (live.some((word, i) => word !== cpu[i])) error = 'GPU data differs';
          full += array.byteLength;
          sent += 4 * length;
          checks++;
        }
        return res;
      };
      try {
        for (let i = 0; i < 100 && checks < 36; i++) await new Promise(requestAnimationFrame);
      } finally { gl.bufferSubData = original; }
      return { checks, full, sent, error };
    });
    console.log(at, result);
    assert.equal(result.error, '');
    assert.ok(result.checks && result.sent > 0 && result.sent < result.full);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
