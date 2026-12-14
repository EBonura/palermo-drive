// tools/release/withbrowser.sh node tools/bench/instance-views.mjs dist-stg [--trees|--crowns|--depth|--fan]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  const mode = process.argv.includes('--trees') ? 'trees' : process.argv.includes('--fan') ? 'fan' : process.argv.includes('--depth') ? 'depth' : process.argv.includes('--crowns') ? 'crowns' : 'whole';
  let saved = 0;
  const spots = mode==='trees'
    ? ['-3178.2,-9188.7,-0.44269','-5746.8,-8104.7,1.7962','1434,243.9,-2.61','1092,-163,-2.61','932,-344,-2.61','-3033,-10177,-1.07']
    : ['1434,243.9,-2.61','17.5,0,0','-3033,-10177,-1.07','-2743,-1678,3','-830,-1830,0','-1660,-3267,0.4726','-504,632,0.5','988.8,-224.4,0'];
  for (const at of spots) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(r => setTimeout(r, 4500));
    const result = await page.evaluate(mode => {
      const whole = mode === 'whole';
      const { renderer: r, camera, scene, lean } = game, gl = r.getContext();
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
      const a = new Uint8Array(w*h*4), b = new Uint8Array(a.length);
      const before = { draws: 0, triangles: 0 }, after = { ...before };
      // Freeze the shadow fade and complete pending bounding work before
      // the comparison. No simulation tick runs between either view.
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = false;
      for (let i = 0; i < 30; i++) r.render(scene, camera);
      const now = performance.now();
      performance.now = () => now;
      const control = new Uint8Array(a.length);
      let changed = 0, max = 0, unstable = 0;
      for (let angle = 0; angle < (mode==='trees' ? 16 : 8); angle++) {
        if (angle===8) {
          camera.position.y+=22;
          camera.rotation.x-=.26;
          camera.updateMatrixWorld();
        }
        camera.rotateY(Math.PI/4);
        lean.wholeVehicles = whole;
        lean.wholeTrees = whole || mode==='trees';
        r.render(scene, camera);
        // Infinity disables only the cylinder rejection. Keep all the
        // same box tests, instance lists, material fades and sort order.
        const bounds = [];
        if (mode === 'crowns') scene.traverse(o => {
          const radii = o.userData.viewBounds?.radii;
          if (radii) bounds.push([radii, radii.slice()]);
        });
        for (const pass of [0,1,2]) {
          const old = pass !== 1;
          if (mode === 'fan') lean.draw.tree = !old; // compare with the per-ray scan
          lean.skipInstanceDepth = mode === 'depth' && old;
          lean.wholeVehicles = old && whole;
          lean.wholeTrees = old && (whole || mode==='trees');
          for (const [radii, values] of bounds) {
            if (old) radii.fill(Infinity);
            else radii.set(values);
          }
          r.render(scene, camera);
          if (pass < 2) {
            const count = old ? before : after;
            count.draws += r.info.render.calls;
            count.triangles += r.info.render.triangles;
          }
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pass === 2 ? control : old ? a : b);
        }
        for (const [radii, values] of bounds) radii.set(values);
        for (let i = 0; i < a.length; i+=4) {
          if (a[i] !== control[i] || a[i+1] !== control[i+1] || a[i+2] !== control[i+2]) { unstable++; continue; }
          const delta = Math.max(Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2]));
          if (delta > 0) changed++;
          max = Math.max(max,delta);
        }
      }
      lean.skipInstanceDepth = lean.wholeVehicles = lean.wholeTrees = false;
      return { before, after, changed, max, unstable };
    }, mode);
    saved += result.before.triangles - result.after.triangles;
    console.log(at, JSON.stringify(result));
    assert.ok(result.after.triangles && result.after.triangles <= result.before.triangles);
    if (mode === 'fan') {
      assert.deepEqual(result.after, result.before);
      assert.equal(result.changed, 0);
    }
    assert.ok(result.max <= 4 && result.unstable < 1000);
    await page.close();
  }
  if (mode === 'trees' || mode === 'depth' || mode === 'crowns') assert.ok(saved > 0);
} finally { await browser.close(); server.close(); }
