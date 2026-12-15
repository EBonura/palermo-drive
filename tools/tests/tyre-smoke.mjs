// tools/release/withbrowser.sh node tools/tests/tyre-smoke.mjs
// Match the original fixed-slot simulation and draw order through several wraps,
// late event bursts and an overfull pool. Measure actual incremental GL uploads.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require = createRequire(resolve('tools/build/package.json'));
const { outputFiles } = require('esbuild').buildSync({
  stdin: { contents: "export * as T from 'three'; export * from './src/player/vehicle-smoke.js';", resolveDir: process.cwd() },
  bundle: true, write: false, globalName: 'api', nodePaths: [resolve('tools/build/node_modules')]
});
const browser = await require('puppeteer-core').launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setContent('<canvas id="view"></canvas>');
  await page.addScriptTag({ content: outputFiles[0].text });
  const stats = await page.evaluate(() => {
    const { T, createTyreSmoke } = api;
    const canvas = document.getElementById('view');
    const renderer = new T.WebGLRenderer({ canvas, antialias: false });
    renderer.setSize(240, 120);
    const camera = new T.PerspectiveCamera(60, 2, .1, 100), scene = new T.Scene();
    const smoke = createTyreSmoke(scene, camera, { h: 60 });
    const pts = scene.children[0], g = pts.geometry, {position, aLife, aSize} = g.attributes;
    const check = (ok, msg) => { if (!ok) throw Error(msg); };
    check(!pts.visible && !g.drawRange.count, 'initial draw');

    // Reference stream with the old three separate attributes.
    const ref = new T.Scene(), rg = new T.BufferGeometry();
    const pos = new Float32Array(56 * 3), vel = new Float32Array(56 * 3);
    const life = new Float32Array(56).fill(1), size = new Float32Array(56);
    rg.setAttribute('position', new T.BufferAttribute(pos, 3));
    rg.setAttribute('aLife', new T.BufferAttribute(life, 1));
    rg.setAttribute('aSize', new T.BufferAttribute(size, 1));
    const rp = new T.Points(rg, pts.material.clone()); rp.frustumCulled = false; ref.add(rp);
    const gl = renderer.getContext(), sub = gl.bufferSubData;
    const budget = () => ({ calls: 0, bytes: 0, points: 0 });
    const old = budget(), packed = budget();
    let usage;
    gl.bufferSubData = function(target, offset, data, start = 0, count = data.length) {
      if (usage && target === gl.ARRAY_BUFFER) {
        usage.bytes += count * data.BYTES_PER_ELEMENT;
        usage.calls++;
      }
      return sub.apply(this, arguments);
    };
    let seed = 725, head = 0, frames = 0, pixels = 0, live = 0, acc = 0;
    const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
    Math.random = rand;
    function emit() {
      const i = head, q = i * 3;
      head = (head + 1) % 56;
      const x = rand() * 2 - 1, z = -3 - rand() * 4, vx = rand() - .5, vz = rand(), sz = .9 + rand();
      const save = seed;
      smoke.puff(x, -.5, z, vx, vz, sz);
      seed = save;
      pos.set([x, -.5, z], q); vel.set([vx, .7 + rand() * .5, vz], q);
      life[i] = 0; size[i] = sz;
    }
    function draw(world, counter, read) {
      usage = counter;
      renderer.render(world, camera);
      usage = null;
      counter.points += renderer.info.render.points;
      if (read) {
        const rgba = new Uint8Array(240 * 120 * 4);
        gl.readPixels(0, 0, 240, 120, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        return rgba;
      }
    }
    for (let f = 0; f < 660; f++) {
      const dt = [1/60, 1/60, 1/90, .024, 1/60, .042][f % 6];
      if ((f >= 40 && f < 255) || (f >= 408 && f < 555)) {
        acc += dt * (f < 255 ? 38 : 12);
        while (acc >= 1) { emit(); acc--; }
      }
      smoke.update(dt);
      for (let i = 0; i < 56; i++) {
        if (life[i] >= 1) continue;
        life[i] += dt / .9;
        if (life[i] >= 1) { life[i] = 1; continue; }
        for (let j = i * 3; j < i * 3 + 3; j++) pos[j] += vel[j] * dt;
        vel[i * 3] *= .97; vel[i * 3 + 2] *= .97;
      }
      const late = f === 9 ? 1 : f === 250 ? 78 : f === 104 || f === 374 ? 10 : 0;
      for (let j = 0; j < late; j++) emit();
      let n = 0;
      for (let i = 0; i < 56; i++) if (life[i] < 1) {
        check(position.getX(n) === pos[3*i] && position.getY(n) === pos[3*i+1] && position.getZ(n) === pos[3*i+2]
          && aLife.getX(n) === life[i] && aSize.getX(n) === size[i], 'slot mismatch at ' + f + '/' + i);
        n++;
      }
      check(g.drawRange.count === n && pts.visible === (n > 0), 'draw prefix at ' + f);
      if (!n) continue;
      live += n;
      for (const a of Object.values(rg.attributes)) a.needsUpdate = true;
      rp.material.uniforms.uScale.value = 120 / (2 * Math.tan(camera.fov * Math.PI / 360));
      const read = f % 13 === 0 || late;
      const before = draw(ref, old, read), after = draw(scene, packed, read);
      if (read) {
        check(before.some((x,i) => i % 4 !== 3 && x), 'blank smoke at ' + f);
        check(before.every((x,i) => x === after[i]), 'render mismatch at ' + f);
        pixels++;
      }
      frames++;
    }
    check(!pts.visible && !g.drawRange.count && gl.getError() === gl.NO_ERROR, 'idle state');
    return {old, packed, live, frames, pixels};
  });
  assert.deepEqual(errors, []);
  assert.equal(stats.old.points, stats.frames * 56);
  assert.equal(stats.packed.points, stats.live);
  assert.equal(stats.old.calls, (stats.frames - 1) * 3);
  assert.equal(stats.packed.calls, stats.frames - 1);
  // Both layouts allocate 1,120 bytes on their first draw (one live puff).
  assert.equal(stats.old.bytes, (stats.frames - 1) * 56 * 20);
  assert.equal(stats.packed.bytes, (stats.live - 1) * 20);
  assert.ok(stats.pixels > 30 && stats.packed.bytes < stats.old.bytes / 2);
  console.log(stats);
} finally { await browser.close(); }
