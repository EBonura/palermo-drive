// tools/release/withbrowser.sh node tools/bench/traffic-uploads.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  for (const at of ['78,121,-2.6', '1434,243.9,-2.61']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.pedestrians && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(r => setTimeout(r, 3500));
    const result = await page.evaluate(async () => {
      const gl = game.renderer.getContext();
      const attrs = new Map();
      game.scene.traverse(m => {
        if (m.name.startsWith('traffic_') && m.instanceColor && m.userData.owner)
          attrs.set(m.instanceColor.array, m);
      });
      const original = gl.bufferSubData;
      let checks = 0, full = 0, sent = 0, error = '';
      gl.bufferSubData = function (target, offset, array, first, length) {
        const res = original.apply(this, arguments);
        const mesh = attrs.get(array);
        if (mesh && checks < 36) {
          const need = mesh.count * 3;
          if (offset !== first * 4 || first % 3 || !length || length % 3 || first + length > array.length)
            error = 'invalid slot range';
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
        for (let i = 0; i < 100 && checks < 36; i++) {
          // Simulate owner changes at both ends without moving the vehicles.
          for (const mesh of attrs.values()) {
            if (!mesh.count) continue;
            const n = i % 2 ? mesh.count - 1 : 0;
            mesh.userData.owner[n] = -1;
            mesh.instanceColor.array[n * 3] = -1;
          }
          await new Promise(requestAnimationFrame);
        }
      } finally { gl.bufferSubData = original; }
      return { checks, full, sent, error };
    });
    console.log(at, result);
    assert.equal(result.error, '');
    assert.ok(result.checks && result.sent > 0 && result.sent < result.full);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
