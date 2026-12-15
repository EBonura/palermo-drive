// tools/release/withbrowser.sh node tools/build/marina-smoke.mjs
// Real quay tiles, plus an all-water fixture exercising every marina berth.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(fileURLToPath(new URL('../../', import.meta.url)), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const { hooks } = await import('/src/core/core.js');
    const { yardSet, yardMeshes } = await import('/src/props/yard-props.js');
    const { registerQuays, unregisterQuays, buildQuayMeshes, disposeQuayMeshes } = await import('/src/city/quays.js');
    const check = (ok, label) => { if (!ok) throw new Error(label); };
    function build(it) { let p; do { p = it.next(); } while (!p.done); return p.value; }
    function measure(g) {
      const n = g.attributes.position.count;
      check(g.index && g.index.array.every(i => i < n), 'valid indices');
      let bytes = g.index.array.byteLength;
      for (const a of Object.values(g.attributes)) {
        check(a.count === n && a.array.every(Number.isFinite), 'attribute alignment');
        bytes += a.array.byteLength;
      }
      return { vertices: n, triangles: g.index.count / 3, bytes };
    }
    hooks.ground = () => -3;
    const marina = build(yardSet({ own: [], S: { x0: 0, z0: -4200, x1: 1500, z1: 0 } }, () => false));
    const scene = new T.Scene();
    const { meshes, tris } = yardMeshes(marina, scene, new T.MeshStandardMaterial({ vertexColors: true }));
    check(meshes.length === 2 && meshes.every(m => m.isInstancedMesh), 'two boat batches');
    const [motor, sail] = meshes.map(m => measure(m.geometry));
    check(marina.nBoats === 854 && tris === motor.triangles * meshes[0].count + sail.triangles * meshes[1].count, 'berths and triangle accounting');
    check(tris < 29000 && motor.bytes + sail.bytes < 4800, 'marina budget');
    check(meshes[0].material === meshes[1].material && meshes[0].material.map.image.width === 256, 'shared marina paint');
    const renderer = new T.WebGLRenderer(), camera = new T.PerspectiveCamera(60, 1, .1, 3500);
    camera.position.set(900, 1500, -3200); camera.lookAt(900, 0, -3200);
    renderer.render(scene, camera);
    check(renderer.info.render.calls === 2 && renderer.info.render.triangles === tris, 'instancing');
    scene.clear();
    hooks.ground = () => 0;
    let calls = 0, triangles = 0, bytes = 0, tiles = 0;
    for (let x = 0; x <= 3; x++) for (let z = -1; z >= (x ? -7 : -5); z--) {
      if (x === 3 && z !== -2) continue;
      const data = await fetch('/world/tiles/' + x + '_' + z + '.json').then(r => r.json());
      const key = (200 + x) * 1000 + 200 + z;
      registerQuays(data, key);
      const g = buildQuayMeshes(key);
      check(g && g.children.length <= 3 && buildQuayMeshes(key) === g, 'one batch per surface');
      if (x === 3) check(g.children.length === 2 && !data.quays.w.length, 'no duplicate fixtures at lighthouse');
      calls += g.children.length; tiles++;
      let disposed = 0;
      for (const m of g.children) {
        const size = measure(m.geometry);
        triangles += size.triangles; bytes += size.bytes;
        m.geometry.addEventListener('dispose', () => disposed++);
      }
      if (z === -4 && x === 0) {
        scene.add(g); camera.position.set(90, 8, -1960); camera.lookAt(87, 1, -1940);
        renderer.render(scene, camera);
        check(renderer.info.render.calls === 3, 'trailer lot merged with mooring posts');
      }
      disposeQuayMeshes(key);
      check(disposed === g.children.length && !g.parent, 'dispose tile exactly once');
      unregisterQuays(key);
    }
    // The lighthouse tile adds only a deck and a seaward face.
    check(tiles === 20 && calls <= 56 && triangles < 49000 && bytes < 3200000, 'quay buffer and triangle budget');
    renderer.dispose();
    return { motor, sail, boats: marina.nBoats, tris, tiles, calls, triangles, bytes };
  });
  assert.deepEqual(errors, []);
  console.log('Marina passed', result);
} finally {
  await browser.close(); server.close();
}
