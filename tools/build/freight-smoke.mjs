// tools/release/withbrowser.sh node tools/build/freight-smoke.mjs
// Use the existing ?yardrow model sheet, real port builders and fuel sites.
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
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs?yardrow=0,0`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const { hooks } = await import('/src/core/core.js');
    const { yardSet, yardMeshes } = await import('/src/props/yard-props.js');
    const { buildPortYard } = await import('/src/city/port-yard.js');
    const { fuelSet } = await import('/src/props/fuel-props.js');
    const { FUEL_SITES } = await import('/src/props/fuel-sites.js');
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
    const scene = new T.Scene(), parent = new T.Group();
    scene.add(parent, new T.HemisphereLight(0xffffff, 0xcccccc, 2));
    const row = build(yardSet({ own: [], S: { x0: -1, z0: -1, x1: 200, z1: 200 } }, () => false));
    const yard = measure(row.yard), { meshes, tris } = yardMeshes(row, parent, new T.MeshStandardMaterial());
    check(meshes.length === 1 && tris === yard.triangles && tris < 700 && yard.bytes < 46000, 'freight draw and buffer budget');
    const map = meshes[0].material.map;
    check(map.image.width === 512 && map.image.height === 256, 'one small atlas');

    let onTile;
    const port = buildPortYard({ scene, world: { onTile(fn) { onTile = fn; return () => { onTile = null; }; } } });
    const cranes = port.root.children.filter(m => m.material.map === map);
    const kinds = new Set(cranes.map(m => m.geometry));
    check(cranes.length === 9 && kinds.size === 5, 'shared crane templates');
    for (const g of kinds) check(measure(g).triangles <= 650, 'crane budget');
    const first = cranes[0];
    hooks.ground = () => 5;
    onTile('full', { i: Math.floor(first.position.x / 500), j: Math.floor(first.position.z / 500) });
    check(Math.abs(first.position.y - 4.7) < .0001, 'terrain reseating');

    const renderer = new T.WebGLRenderer(), camera = new T.PerspectiveCamera(42, 1, .1, 160);
    renderer.setSize(230, 230);
    camera.position.set(8, 4, 81); camera.lookAt(0, 2, 72);
    renderer.render(scene, camera);
    check(renderer.info.render.calls === 1, 'one yard draw');
    camera.position.copy(first.position).add(new T.Vector3(30, 16, 40));
    camera.lookAt(first.position.x, 30, first.position.z);
    renderer.render(scene, camera);
    check(renderer.info.render.calls && !renderer.getContext().getError(), 'crane render');
    port.dispose(); check(!onTile && !port.root.parent, 'port teardown');
    renderer.dispose();

    // Exercise generated stacks, rotations and the fence clearance grid.
    const p = [2100,2100,2220,2100,2220,2160,2100,2160];
    const anchors = [];
    const env = {
      S: { x0: 2000, z0: 2000, x1: 2500, z1: 2500, bdata: [{ p, t: 'industrial', c: 3 }],
        fences: [{ k: 'w', p: [2092,2000,2092,2250] }] },
      bl: [{ outer: [[2100,2100],[2220,2100],[2220,2160],[2100,2160]] }], own: [0],
      occAdd: (x, z) => anchors.push([x,z]), occHit: () => false, inBounds: () => true,
      inB: () => false, nearWall: () => false, nearRoad: () => null, asphalt: () => false, fall: () => 0, gy: () => 5,
    };
    const actual = build(yardSet(env, () => true));
    check(actual?.nYard && anchors.every(([x]) => Math.abs(x - 2092) >= 1.3), 'fence exclusion');
    measure(actual.yard);
    actual.yard.computeBoundingBox();
    check(actual.yard.boundingBox.max.y > 10, 'stacked containers');
    const fuel = build(fuelSet({
      S: { x0: -10000, z0: -10000, x1: 10000, z1: 10000 }, gy: () => 0, occAdd() {},
    }, [], () => false));
    check(fuel.n === FUEL_SITES.length && measure(fuel.geo).triangles > 0, 'shared MB fuel compatibility');
    return { yard, crane: measure(first.geometry), templates: kinds.size, stations: fuel.n, placements: anchors.length };
  });
  assert.deepEqual(errors, []);
  console.log('Freight passed', result);
} finally {
  await browser.close(); server.close();
}
