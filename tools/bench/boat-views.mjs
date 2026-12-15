// tools/release/withbrowser.sh node tools/bench/boat-views.mjs BUILD
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {

  let savings = 0;
  for (const at of ['1092,-163,-2.61','932,-344,-2.61','685,-555,0','-3033,-10177,-1.07']) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)') && game.scene.children.some(o=>o.userData.boatFleet), { timeout: 90000 });
    await new Promise(r => setTimeout(r, 3500));
    const result = await page.evaluate((air) => {
      const { renderer: r, camera, scene, lean } = game, gl = r.getContext();
      if (air) { camera.position.y += 16; camera.updateMatrixWorld(true); }
      const boats = scene.children.filter(o=>o.userData.boatFleet);
      const sizes = boats.map(o=>[o.name,o.count,o.geometry.index.count/3]);
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
      const a = new Uint8Array(w*h*4), b = new Uint8Array(a.length);
      const before = { draws: 0, triangles: 0 }, after = { ...before };
      const original = r.renderBufferDirect;
      let count;
      r.renderBufferDirect = function(c, s, g, m, o, group) {
        if (count && c === camera && g.attributes.iCol1) {
          count.draws++;
          count.triangles += g.index.count / 3 * o.count;
        }
        return original.apply(this, arguments);
      };
      // Freeze the shadow fade and complete pending bounding work before
      // the comparison. No simulation tick runs between either view.
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = false;
      for (let i = 0; i < 30; i++) r.render(scene, camera);
      const now = performance.now();
      performance.now = () => now;
      const control = new Uint8Array(a.length);
      let changed = 0, max = 0, unstable = 0;
      for (let angle = 0; angle < 8; angle++) {
        camera.rotateY(Math.PI/4);
        count = null;
        r.render(scene, camera);
        for (const pass of [0,1,2]) {
          const old = pass !== 1;
          lean.wholeBoats = old;
          count = pass === 2 ? null : old ? before : after;
          r.render(scene, camera);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pass === 2 ? control : old ? a : b);
        }
        for (let i = 0; i < a.length; i+=4) {
          if (a[i] !== control[i] || a[i+1] !== control[i+1] || a[i+2] !== control[i+2]) { unstable++; continue; }
          const delta = Math.max(Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2]));
          if (delta > 0) changed++;
          max = Math.max(max,delta);
        }
      }
      r.renderBufferDirect = original;
      return { before, after, changed, max, unstable, sizes };
    }, at.startsWith('1092') || at.startsWith('932'));
    console.log(at,JSON.stringify(result));
    assert.deepEqual(errors, []);
    assert.ok(result.before.triangles > 0);
    assert.ok(result.after.triangles <= result.before.triangles && result.after.draws <= result.before.draws);
    assert.equal(result.changed,0);
    assert.ok(result.unstable < 1000);
    savings += result.before.triangles-result.after.triangles;
    await page.close();
  }
  assert.ok(savings>0);
} finally { await browser.close(); server.close(); }
