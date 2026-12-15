// tools/release/withbrowser.sh node tools/build/bridge-index-smoke.mjs
// Check bridge, tunnel and slip road geometry in one headless browser.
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
    const T = await import('three'), B = await import('/src/roads/bridges.js'), { TEX, streetsIter } = await import('/src/roads/streets.js');
    TEX.asphalt = Object.assign(new T.Texture(), { metres: 8 });
    const root = new T.Group(), ground = () => 0;
    B.initStructs({ wallGrid: null, ground, hasTile: () => true, exact: ground });
    B.setStructRoot(root);
    const tiles = ['-6_-1', '-6_0', '-6_-5', '-6_-4', '-6_2', '11_6', '-14_-16', '4_5', '-3_3', '-2_-1'];
    for (const k of tiles) B.registerStructs(await (await fetch('/world/tiles/' + k + '.json')).json(), k);
    for (const k of tiles) B.onTileFull(k);
    let tris = 0, bytes = 0, meshes = 0, indexed = 0, conc = 0, lamps = 0;
    const digest = [];
    root.traverse(m => {
      if (!m.isMesh) return;
      const g = m.geometry, { position, aConc } = g.attributes;
      const n = g.index?.count ?? position.count;
      if (g.index) { indexed++; bytes += g.index.array.byteLength; }
      if (aConc) conc++;
      if (m.material.isMeshBasicMaterial) lamps++;
      meshes++; tris += n / 3;
      for (const a of Object.values(g.attributes)) {
        if (a.count !== position.count || !a.array.every(Number.isFinite)) throw Error('invalid geometry');
        bytes += a.array.byteLength;
        const expanded = new Float32Array(n * a.itemSize);
        for (let i = 0; i < n; i++) {
          const v = g.index ? g.index.getX(i) : i;
          if (v >= a.count) throw Error('index out of bounds');
          for (let j = 0; j < a.itemSize; j++) expanded[i * a.itemSize + j] = a.array[v * a.itemSize + j];
        }
        digest.push(crypto.subtle.digest('SHA-256', expanded));
      }
    });
    const values = await Promise.all(digest);
    const hash = await crypto.subtle.digest('SHA-256', Uint8Array.from(values.flatMap(d => [...new Uint8Array(d)])));
    for (const k of tiles) B.onTileDrop(k);
    // Over the Oreto the deck crosses Via Altofonte twice. Check the
    // actual pier feet against the lower street, not just the route picker.
    const key = '-7_8', tile = await (await fetch('/world/tiles/' + key + '.json')).json();
    const road = tile.roads.find(r => r.n === 'Via Altofonte' && r.p.length > 50);
    B.registerStructs(tile, key);
    B.onTileFull(key);
    const bridge = root.getObjectByName('struct_b35172970'), feet = [];
    bridge.traverse(m => {
      if (!m.geometry?.attributes.aConc) return;
      const a = m.geometry.attributes.position;
      for (let j = 0; j < a.count; j++) if (a.getY(j) < 1) feet.push([a.getX(j), a.getZ(j)]);
    });
    const street = new T.Group(), ray = new T.Raycaster();
    TEX.yard = TEX.asphalt;
    for (const _ of streetsIter(tile.streets, street, { layers: ['asphalt'], curbs: false, ground, drape: 18, chunk: 0 })) {}
    ray.ray.direction.set(0, -1, 0);
    for (const [x, z] of [[-3315.14, 4155.61], [-3279.89, 4249.27]]) {
      let clearance = Infinity;
      const p = road.p;
      for (let i = 2; i < p.length; i += 2) {
        const dx = p[i]-p[i-2], dz = p[i+1]-p[i-1], l = Math.hypot(dx, dz);
        for (let d = 0; d < l; d += .5) {
          const u = p[i-2]+d*dx/l, v = p[i-1]+d*dz/l;
          if (Math.hypot(u-x, v-z) > 7) continue;
          for (const off of [-2.5, 0, 2.5]) {
            ray.ray.origin.set(u + off * dz / l, 1, v - off * dx / l);
            if (!ray.intersectObject(street).length) throw Error('Via Altofonte asphalt gap');
          }
          for (const [fx, fz] of feet) clearance = Math.min(clearance, Math.hypot(u - fx, v - fz));
        }
      }
      if (!(clearance > road.w/2 && clearance < 20)) throw Error('Via Altofonte pier clearance ' + clearance);
    }
    B.onTileDrop(key);
    return { tris, bytes, meshes, indexed, conc, lamps, hash: [...new Uint8Array(hash)].map(x => x.toString(16).padStart(2, '0')).join('') };
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.equal(result.meshes, result.indexed);
  assert.ok(result.conc > 0 && result.lamps > 0 && result.tris > 20000);
  assert.ok(result.bytes < result.tris * 115, "unexpected bytes per triangle");
} finally {
  await browser.close();
  server.close();
}
