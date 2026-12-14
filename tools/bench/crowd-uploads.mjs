// tools/release/withbrowser.sh node tools/bench/crowd-uploads.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  for (const at of ['78,121,-2.6', '-1267.1,-2500,0.4726', '788,172,-2.513274']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=22&dancehall=on&weather=rain&at=${at}`);
    await page.waitForFunction(() => window.game?.pedestrians && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(r => setTimeout(r, 3500));
    const result = await page.evaluate(async () => {
      const gl = game.renderer.getContext();
      const geo = game.scene.getObjectByName('crowd_scripted').geometry;
      const shadow = game.scene.getObjectByName('crowd_scripted_shadows').geometry;
      const attrs = new Map(['iPos', 'iA', 'iB'].map(k => [geo.attributes[k].array, geo.attributes[k]]));
      const original = gl.bufferSubData;
      const buffers = new Map();
      let checks = 0, full = 0, sent = 0, error = '', ready = false;
      // Identify the backing buffers even for attributes that never change.
      for (const attr of attrs.values()) attr.needsUpdate = true;
      gl.bufferSubData = function (target, offset, array, first = 0, length = array.length) {
        const res = original.apply(this, arguments);
        const attr = attrs.get(array);
        if (attr) {
          buffers.set(attr, gl.getParameter(gl.ARRAY_BUFFER_BINDING));
          if (offset !== first * 4 || first % attr.itemSize || !length || length % attr.itemSize || first + length > array.length)
            error = 'invalid row range';
          if (ready) sent += 4 * length;
        }
        return res;
      };
      try {
        for (let i = 0; i < 48; i++) {
          await new Promise(requestAnimationFrame);
          if (buffers.size !== attrs.size || !geo.instanceCount) continue;
          if (!ready) { ready = true; continue; }
          if (shadow.instanceCount > geo.instanceCount) error = 'shadow range exceeds sprite range';
          const previous = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
          for (const [attr, buffer] of buffers) {
            const need = geo.instanceCount * attr.itemSize;
            const live = new Uint32Array(need), cpu = new Uint32Array(attr.array.buffer, attr.array.byteOffset, need);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.getBufferSubData(gl.ARRAY_BUFFER, 0, live);
            if (live.some((word, j) => word !== cpu[j])) error = 'GPU data differs';
            full += need * 4;
            checks++;
          }
          gl.bindBuffer(gl.ARRAY_BUFFER, previous);
        }
      } finally { gl.bufferSubData = original; }
      return { checks, full, sent, error, crowd: window.__dancehall?.state().crowd };
    });
    console.log(at, result);
    assert.equal(result.error, '');
    assert.ok(result.checks >= 36 && result.sent > 0);
    if (at.startsWith('788,')) {
      assert.equal(result.crowd, 320);
      assert.ok(result.sent < result.full, 'No savings over full live-prefix uploads');
    }
    await page.close();
  }
} finally { await browser.close(); server.close(); }
