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
    const T = await import('three'), B = await import('/src/roads/bridges.js'), { TEX } = await import('/src/roads/streets.js');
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
