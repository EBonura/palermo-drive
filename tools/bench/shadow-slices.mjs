// tools/release/withbrowser.sh node tools/bench/shadow-slices.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  let original = 0, balanced = 0;
  for (const at of ['1434,243.9,-2.61', '-830,-1830,0', '17.5,0,0', '-2743,-1678,3', '24.9,488.6,-2.01']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(resolve => setTimeout(resolve, 4500));
    const result = await page.evaluate(() => {
      const { renderer: r, camera, scene, lean } = game;
      const gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      const now = performance.now(), clock = performance.now, draw = r.renderBufferDirect;
      if (lean.linearShadows !== false) throw Error('Missing shadow schedule switch');
      performance.now = () => now;
      function refresh(linear) {
        lean.linearShadows = linear;
        // Request a refresh without moving the actual sun or camera.
        const start = lean.stats().refreshes;
        lean.debug.pose.x += 32;
        const calls = [], frames = [];
        let tris = 0;
        r.renderBufferDirect = function (cam, sc, g, m, o, group) {
          if (m.isMeshDepthMaterial) {
            const n = Math.min((g.index || g.attributes.position).count, g.drawRange.count, group?.count ?? Infinity);
            const count = n * (o.isInstancedMesh ? o.count : 1);
            calls.push([o.id, g.id, group?.start, count].join('/'));
            tris += count / 3;
          }
          return draw.apply(this, arguments);
        };
        while (lean.stats().refreshes === start && frames.length < 8) {
          tris = 0;
          r.render(scene, camera);
          frames.push(tris);
        }
        if (lean.stats().refreshes !== start + 1 || !calls.length) throw Error('Missing depth refresh');
        const image = new Uint8Array(w*h*4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, image);
        return { image, calls: calls.sort().join(','), frames };
      }
      try {
        for (let i = 0; i < 30; i++) r.render(scene, camera);
        const a = refresh(true), b = refresh(false), c = refresh(true);
        let changed = 0, unstable = 0;
        for (let i = 0; i < a.image.length; i++) {
          if (a.image[i] !== c.image[i]) unstable++;
          else if (a.image[i] !== b.image[i]) changed++;
        }
        return { before: a.frames, after: b.frames, same: a.calls === b.calls && b.calls === c.calls, changed, unstable };
      } finally {
        r.renderBufferDirect = draw;
        performance.now = clock;
        lean.linearShadows = false;
      }
    });
    console.log(at, JSON.stringify(result));
    assert.equal(result.before.length, 6);
    assert.equal(result.after.length, result.before.length);
    assert.ok(result.same && !result.changed && !result.unstable);
    original += Math.max(...result.before);
    balanced += Math.max(...result.after);
    await page.close();
  }
  assert.ok(balanced < original);
} finally { await browser.close(); server.close(); }
