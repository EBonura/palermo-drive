// tools/release/withbrowser.sh node tools/bench/ground-views.mjs dist-stg [--air] [--strips | --packing | --far]
import { compactUnit16 } from '../../src/render/compact.js';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  const far = process.argv.includes('--far');
  const packing = far || process.argv.includes('--packing');
  const strips = process.argv.includes('--strips');
  const air = process.argv.includes('--air');
  const city = air ? ['1092,-163,-2.61','932,-344,-2.61'] : ['1434,243.9,-2.61','17.5,0,0'];
  for (const at of [...city,'-3033,-10177,-1.07','-2743,-1678,3']) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.stack); });
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    if (packing) await page.evaluateOnNewDocument(`window.pack = ${compactUnit16.toString()}`);
    await page.goto(`http://127.0.0.1:${port}/?play&${packing ? 'keepgeo&terrainfloat&' : strips ? 'keepgeo&' : ''}debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(r => setTimeout(r, 4500));
    const result = await page.evaluate((elevated, strips, packing, far) => {
      const { renderer: r, camera, scene, lean } = game, gl = r.getContext();
      // Fixed elevated camera for repeated bounds comparisons. For actual
      // motion use gpucost.mjs waste --spots foroFlight --cam 0 --metres 530.
      if (elevated) { camera.position.y += 16; camera.updateMatrixWorld(true); }
      // Reconstruct the old row order within each part, leaving skirts in
      // place. Count only tiles whose triangle order actually changed.
      const grids = [];
      if (strips) for (const o of lean.debug.leaves()) {
        if (!o.name.startsWith('terrain_') || !o.userData.leanRuns || o.userData.cut) continue;
        const attr = o.geometry.index, current = attr.array.slice(), prior = current.slice();
        const n = Math.sqrt(o.geometry.attributes.position.count+4)-2;
        if (n !== 101 && n !== 201) continue;
        const { start, count } = o.userData.leanRuns;
        for (let i = 0; i < start.length; i++) {
          const quads = [];
          for (let j = start[i]; j < start[i]+count[i] && current[j+5] < n*n; j+=6) quads.push(j);
          quads.sort((a,b) => current[a]-current[b]);
          let j = start[i];
          for (const k of quads) { prior.set(current.subarray(k,k+6), j); j+=6; }
        }
        if (prior.some((v,i)=>v!==current[i])) grids.push({ attr, current, prior });
      }
      let saved = 0;
      if (packing) for (const o of lean.debug.leaves()) {
        if (far ? !o.name.startsWith('far_') : !o.name.startsWith('terrain_') || o.userData.cut || !o.userData.leanRuns) continue;
        const geometry = o.geometry;
        for (const key of far ? ['color','normal'] : ['color']) {
          const prior = geometry.attributes[key];
          const values = window.pack(prior.array, key === 'normal');
          if (values === prior.array) continue;
          const current = new prior.constructor(values, 3, true);
          saved += prior.array.byteLength - values.byteLength;
          grids.push({ geometry, prior, current, key, attr: geometry.index });
        }
      }
      const data = strips || packing ? [] : lean.debug.leaves().filter(o => /^(hills|far)_/.test(o.name) && o.userData.leanRuns).map(o => {
        const u = o.userData, coarse = o.name.startsWith('far_'), box = u.leanBox;
        const wide = coarse ? null : u.leanSub.slice();
        if (wide) for (let i = 0; i < wide.length; i += 6) { wide[i+4] = box[4]+0.6; wide[i+5] = box[5]; }
        return { u, wide, coarse, runs: u.leanRuns, sub: u.leanSub };
      });
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
      const a = new Uint8Array(w*h*4), b = new Uint8Array(a.length);
      const before = { draws: 0, triangles: 0 }, after = { ...before };
      const original = r.renderBufferDirect;
      let count;
      r.renderBufferDirect = function(c, s, g, m, o, group) {
        if (count && c === camera && (strips || packing ? grids.some(g=>g.attr===o.geometry.index) : (elevated ? /^far_/ : /^(far|hills)_/).test(o.name))) {
          const runs = o.userData.leanRuns;
          if (runs) {
            count.draws += runs.n;
            for (let i = 0; i < runs.n; i++) count.triangles += runs.counts[i]/3;
          } else { count.draws++; count.triangles += g.drawRange.count/3; }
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
          for (const g of grids) {
            if (packing) {
              g.geometry.attributes[g.key] = old ? g.prior : g.current;
              continue;
            }
            g.attr.array.set(old ? g.prior : g.current);
            g.attr.needsUpdate = true;
          }
          for (const d of data) {
            d.u.leanSub = old ? d.wide : d.sub;
            d.u.leanRuns = old && d.coarse ? null : d.runs;
          }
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
      return { before, after, changed, max, unstable, saved, coarse: strips || packing ? new Set(grids.map(g => g.attr)).size : data.filter(d=>d.coarse).length };
    }, air, strips, packing, far);
    assert.deepEqual(errors, []);
    console.log(at, JSON.stringify(result));
    assert.ok(result.coarse && result.after.triangles && result.after.triangles <= result.before.triangles);
    if (packing) assert.ok(result.saved > 0);
    if (far) {
      assert.deepEqual(result.before,result.after);
      assert.ok(result.max <= 1);
    }
    assert.ok(result.max <= 4 && result.unstable < 1000);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
