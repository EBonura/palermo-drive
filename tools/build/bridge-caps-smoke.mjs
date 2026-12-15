// tools/release/withbrowser.sh node tools/build/bridge-caps-smoke.mjs
// Check open cutting caps at the overlapping Palermo–Sciacca ramps.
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
    const root = new T.Group(), ground = () => 82;
    B.initStructs({ wallGrid: null, ground, hasTile: () => true, exact: ground });
    B.setStructRoot(root);
    const tiles = ['-6_6'];
    for (const k of tiles) B.registerStructs(await (await fetch('/world/tiles/' + k + '.json')).json(), k);
    for (const k of tiles) B.onTileFull(k);
    const caps = [];
    root.getObjectByName('struct_b50637371').traverse(o => {
      if (!o.geometry?.attributes.aConc) return;
      const pos = o.geometry.attributes.position;
      const point = i => [pos.getX(i), pos.getY(i), pos.getZ(i)];
      // End caps are 50 cm wide and vertical. Their upper inside corner
      // must coincide with the top edge of a longitudinal wall face.
      const ends = new Set(), corners = [];
      for (let i = 0; i < pos.count; i += 4) {
        const a = point(i), b = point(i + 1), c = point(i + 2), d = point(i + 3);
        if (Math.abs(Math.hypot(a[0] - b[0], a[2] - b[2]) - 0.5) < 0.001 && c[1] > b[1]) {
          corners.push(d);
        } else {
          ends.add(String(c)); ends.add(String(d));
        }
      }
      for (const d of corners) caps.push({ d, joined: ends.has(String(d)) });
    });
    return caps;
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(result.filter(cap => !cap.joined), [], 'Detached end caps in the roadway');
  assert.equal(result.length, 6, 'Keep the six connected end caps');
  console.log('Palermo–Sciacca cutting: six connected wall ends and no orphan caps');
} finally { server.close(); await browser.close(); }
