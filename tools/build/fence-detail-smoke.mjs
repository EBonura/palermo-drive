// Exercise real fence generation, rendering and breakage with a reproducible
// inclined street. Pass --tiles to add the mapped approaches to Monreale,
// Viale Regione Siciliana and Brancaccio on an otherwise flat test surface.
// tools/release/withbrowser.sh node tools/build/fence-detail-smoke.mjs [--tiles]
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(root, '');
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const metrics = await page.evaluate(async replay => {
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    await import('/src/render/shading.js');
    const { beginFade, endFade } = await import('/src/render/lodfade.js');
    const { hooks } = await import('/src/core/core.js');
    const { initFences, buildFences, dropFences, tickFences } = await import('/src/walls/fences.js');
    const { STYLES, PANEL } = await import('/src/walls/fence-panels.js');
    // No game workers in this fixture. Use the synchronous path for the wall material.
    (await import('/src/walls/wall-tex.js')).wallTexture();
    const scene = new T.Scene(), segments = [];
    scene.add(new T.HemisphereLight(0xffffff, 0xcccccc, 2));
    initFences({ scene, wall: { addSeg: (_, s) => segments.push(s), removeTile: () => { segments.length = 0; } } });
    let samples = 0;
    hooks.ground = (x, z) => { samples++; return x * .14 + z * .06; };
    function build(list, key, data) {
      const it = buildFences(list, key, data);
      let step;
      do { step = it.next(); } while (!step.done);
      return step.value;
    }
    const input = STYLES.map((_, s) => ({
      k: s === 3 || s === 4 ? 'g' : 'f', s, h: 1, p: [-2.5, -s * 2, 2.5, -s * 2],
    }));
    const group = build(input, 'fixture');
    check(samples === input.length * 3, 'one terrain lookup per joint');
    const [mesh] = group.children;
    check(group.children.length === 1 && mesh.isInstancedMesh, 'one static panel batch');
    check(mesh.count === STYLES.length * 2 && mesh.count === segments.length, 'two panels per style');
    check(mesh.instanceColor.array instanceof Uint8Array, 'packed appearance per instance');
    const matrix = new T.Matrix4();
    for (const segment of segments) {
      const { i, st } = segment.fn;
      check(mesh.instanceColor.getX(i) === st, 'layer binding');
      mesh.getMatrixAt(i, matrix);
      for (const end of [0, 1]) {
        const v = new T.Vector3((end - .5) * PANEL, 0, 0).applyMatrix4(matrix);
        check(Math.abs(v.x - segment[end * 2]) < .0001 && Math.abs(v.z - segment[end * 2 + 1]) < .0001, 'panel endpoints');
        check(Math.abs(v.y - hooks.ground(v.x, v.z) + .04) < .0001, 'panel follows the slope');
      }
    }
    scene.add(group);
    const camera = new T.PerspectiveCamera(44, 2, .1, 100);
    camera.position.set(1, 2.2, 6); camera.lookAt(0, .5, -2);
    const renderer = new T.WebGLRenderer();
    renderer.setSize(320, 160);
    renderer.render(scene, camera);
    check(renderer.info.render.calls === 1 && renderer.info.render.triangles === mesh.count * 6, 'draw budget');
    const gl = renderer.getContext();
    const pixels = new Uint8Array(320 * 160 * 4);
    gl.readPixels(0, 0, 320, 160, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let painted = 0;
    for (let i = 0; i < pixels.length; i += 4) if (pixels[i] || pixels[i + 1] || pixels[i + 2]) painted++;
    check(painted > 500 && painted < 320 * 160, 'cutout panels are visible');
    const fade = beginFade(group, 1, { value: .55 });
    renderer.render(scene, camera);
    endFade(fade);
    const before = mesh.instanceMatrix.array.slice();
    const car = { vx: 0, vz: -22 };
    const target = segments.find(s => s.fn.st === 4);
    check(!hooks.breakFence(target, 1, 0, 1, { vx: 0, vz: -1 }), 'minor bump');
    check(hooks.breakFence(target, 22, 0, 1, car), 'guard rail impact');
    check(!hooks.breakFence(target, 22, 0, 1, car), 'already broken');
    for (let i = 0; i < mesh.count; i++) {
      const p = i * 16;
      const same = before.subarray(p, p + 16).every((v, j) => v === mesh.instanceMatrix.array[p + j]);
      check(same === (i !== target.fn.i), 'only target collapsed');
    }
    tickFences(.016);
    const debris = scene.getObjectByName('fence_debris_panels');
    check(debris.count === 1 && debris.instanceColor.getX(0) === 4, 'guard rail debris');
    tickFences(1);
    const board = segments.find(s => s.fn.st === 1);
    check(hooks.breakFence(board, 20, 0, 1, car), 'wooden impact');
    tickFences(.016);
    check(debris.count === 2 && debris.instanceColor.getX(1) === 1, 'mixed flying styles');
    renderer.render(scene, camera);
    check(renderer.info.render.calls === 2, 'one extra draw for all moving pieces');
    tickFences(5.1);
    check(debris.count === 1 && debris.instanceColor.getX(0) === 1, 'debris compaction');
    tickFences(1);
    check(!debris.count, 'expired debris');
    scene.remove(group); dropFences('fixture');
    const rebuilt = build(input, 'fixture');
    check(rebuilt.userData.panels === mesh.count - 2 && segments.length === mesh.count - 2, 'persistent gaps');
    dropFences('fixture');
    let released = 0;
    mesh.addEventListener('dispose', () => released++);
    check(mesh.geometry !== rebuilt.children[0].geometry && mesh.geometry !== debris.geometry, 'owned batch buffers');
    mesh.geometry.dispose(); mesh.geometry.dispose();
    check(released === 1, 'world disposal releases instance buffers exactly once');

    const base = { k: 'w', h: .9, fence: true, rail: { s: 2, h: .8 }, p: [0, 4, 5, 4] };
    const wall = build([input[0], base], 'attached');
    const stone = wall.children.find(m => m.geometry?.attributes.aLayer);
    const {position,normal,color} = stone.geometry.attributes;
    check(position.array instanceof Float32Array && normal.normalized && color.normalized, 'packed static wall attributes');
    scene.add(wall);
    renderer.render(scene,camera);
    const mounted = segments.find(s => s.fn?.rails);
    check(mounted && hooks.breakFence(mounted, 20, 0, 1, car), 'attached railing impact');
    const {v0,v1,x,y,z} = mounted.fn;
    for(let i=v0;i<v1;i++)check(Math.hypot(position.getX(i)-x,position.getY(i)-y,position.getZ(i)-z)<.0001,'broken face stayed upright');
    scene.remove(wall);
    const rails = wall.children.find(m => m.isInstancedMesh);
    const attachedIndex = mounted.fn.rails[0].i;
    rails.getMatrixAt(attachedIndex, matrix);
    check(matrix.elements[0] === 0 && rails.instanceMatrix.array[0] !== 0, 'only the attached railing dropped');
    dropFences('attached');
    // Count actual WebGL matrix traffic after the first allocation. The
    // attached wall emits 9 chunks and 8 flakes with disjoint lifetimes.
    const chunks = scene.getObjectByName('wall_debris'), leaves = scene.getObjectByName('hedge_debris');
    let bytes = 0;
    const sub = gl.bufferSubData;
    gl.bufferSubData = function(target, offset, src, start, count) {
      if (src === chunks.instanceMatrix.array || src === leaves.instanceMatrix.array)
        bytes += (count || src.length) * src.BYTES_PER_ELEMENT;
      return sub.apply(this, arguments);
    };
    function frame(dt) {
      tickFences(dt);
      bytes = 0;
      renderer.render(scene, camera);
      const { calls, triangles } = renderer.info.render;
      return [calls, triangles, bytes];
    }
    frame(.016); // allocate the two buffers
    const impact = frame(.016), settling = frame(2.5), idle = frame(4);
    const versions = chunks.instanceMatrix.version + leaves.instanceMatrix.version;
    frame(.016);
    check(versions === chunks.instanceMatrix.version + leaves.instanceMatrix.version, 'idle buffers untouched');
    const hedge = n => {
      const panel = { ...mounted.fn, id: 'brush-' + n, kind: 'hedge', gone: false, rails: null, tile: null };
      check(hooks.breakFence({fn:panel}, 22, 0, 1, {vx:0,vz:-22}), 'hedge impact');
    };
    hedge(0);
    const restart = frame(.016);
    for (let i = 1; i < 33; i++) hedge(i);
    const full = frame(.016);
    tickFences(3);
    hedge(33);
    tickFences(1.8);
    tickFences(.016); // skipped renders must still publish a single current range
    for (const [pool, first, last] of [[chunks, 15, 20], [leaves, 138, 164]]) {
      check(pool.count === last && pool.instanceMatrix.updateRanges.length === 1, 'ring prefix after expiry');
      for (let i = 0; i < last; i++) {
        pool.getMatrixAt(i, matrix);
        check((matrix.determinant() !== 0) === (i >= first), 'expired interior slot across wrap');
      }
    }
    const cleared = frame(6);
    gl.bufferSubData = sub;
    const bursts = { impact, settling, idle, restart, full, cleared };

    // Colliders may be live a slice before the tile has its render mesh.
    const { slice } = await import('/src/core/slice.js');
    const originalBudget = slice.ms;
    slice.ms = -1;
    const it = buildFences([input[1]], 'streaming');
    let part;
    do { part = it.next(); } while (!segments.length && !part.done);
    check(!part.done && !segments[0].fn.tile, 'fixture pauses during assembly');
    check(hooks.breakFence(segments[0], 20, 0, 1, car), 'collision during assembly');
    do { part = it.next(); } while (!part.done);
    slice.ms = originalBudget;
    check(part.value.children[0].instanceMatrix.array[0] === 0, 'destroyed panel not resurrected');
    dropFences('streaming');
    check(renderer.getContext().getError() === 0, 'WebGL error');
    renderer.dispose();

    const stats = { bursts, styles: STYLES.length, tiles: 0, calls: 0, triangles: 0, panels: 0, guardRails: 0, wallBytes: 0, oldBytes: 0 };
    if (replay) {
      hooks.ground = () => 0;
      // The hairpin in -17_10 doubles back in x. Connecting samples in x
      // order once produced 7.2 km of parapet across this 500 m tile.
      const { MONREALE_PARAPETS } = await import('/src/walls/wall-looks-monreale.js');
      const { MESSINA_RAILS } = await import('/src/walls/wall-looks-messina.js');
      const { EXTRA } = await import('/src/walls/wall-looks-sud.js');
      for (const p of [...MONREALE_PARAPETS, ...MESSINA_RAILS]) {
        for (let i = 2; i < p.length; i += 2)
          check(Math.hypot(p[i] - p[i-2], p[i+1] - p[i-1]) <= 3.5, 'wall jump at ' + p[i] + ',' + p[i+1]);
      }
      // Hand-traced lines use longer sections. Check for a reversal
      // along the same line rather than constraining their spacing.
      for (const { name, line: p } of EXTRA) for (let i = 4; i < p.length; i += 2) {
        const ax = p[i-2]-p[i-4], az = p[i-1]-p[i-3], bx = p[i]-p[i-2], bz = p[i+1]-p[i-1];
        check(ax*bx + az*bz >= -.995 * Math.hypot(ax,az) * Math.hypot(bx,bz), 'folded wall at ' + name);
      }
      for (const k of ['-17_10', '-13_7', '-12_7', '-11_7', '-10_7', '-6_-2', '-6_0', '4_5', '4_6', '5_6', '6_6', '7_6', '3_6']) {
        const data = await fetch('/world/tiles/' + k + '.json').then(r => r.json());
        const tile = build(data.fences, k, data);
        if (k === '-17_10') {
          const roads = data.roads.filter(r => r.n === 'Strada statale di Monreale');
          const walls = tile.children.find(m => m.geometry?.attributes.aLayer);
          const pos = walls.geometry.attributes.position;
          let nearest = Infinity;
          for (const {p} of roads) for (let i = 2; i < p.length; i += 2) {
            const x = p[i-2], z = p[i-1], dx = p[i]-x, dz = p[i+1]-z;
            for (let j = 0; j < pos.count; j++) {
              const a = pos.getX(j)-x, b = pos.getZ(j)-z;
              const t = Math.max(0, Math.min(1, (a*dx+b*dz)/(dx*dx+dz*dz)));
              nearest = Math.min(nearest, Math.hypot(a-dx*t,b-dz*t));
            }
          }
          check(nearest > 3 && nearest < 4, 'Monreale parapet missing or in carriageway: ' + nearest);
          stats.monreale = { nearest, tris: walls.geometry.index.count/3, segments: segments.length };
        }
        for(const m of tile.children){
          const g=m.geometry;
          if(!g?.attributes.aLayer)continue;
          for(const [name,a] of Object.entries({...g.attributes,index:g.index})){
            stats.wallBytes+=a.array.byteLength;
            stats.oldBytes+=name==='normal'||name==='color'?4*a.array.length:a.array.byteLength;
          }
        }
        stats.tiles++;
        const batches = tile.children.filter(m => m.isInstancedMesh);
        check(batches.length === 1, 'one batch on ' + k);
        const [m] = batches;
        check(tile.userData.panels === m.count, 'all panels emitted on ' + k);
        stats.calls++; stats.panels += m.count;
        stats.triangles += m.count * m.geometry.index.count / 3;
        stats.guardRails += segments.filter(s => s.fn?.st === 3 || s.fn?.st === 4).length;
        dropFences(k);
      }
    }
    if(replay)check(stats.wallBytes>0 && stats.wallBytes<stats.oldBytes,'wall byte budget');
    return stats;
  }, process.argv.includes('--tiles'));
  assert.deepEqual(errors, []);
  // [draws, triangles, matrix bytes]. Restart must discard old unused slots.
  assert.deepEqual(metrics.bursts, {
    impact: [2, 124, 17 * 64],
    settling: [1, 108, 9 * 64],
    idle: [0, 0, 0],
    restart: [2, 112, 31 * 64],
    full: [2, 2280, 390 * 64],
    cleared: [0, 0, 0],
  });
  console.log('Fence detail passed', metrics);
} finally {
  await browser.close();
  server.close();
}
