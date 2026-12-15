// tools/release/withbrowser.sh node tools/tests/shipyard-halls.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

import { industrialHall, industrialUV } from '../../src/buildings/industrial-lod.js';

// Load district style overrides as the game does before streaming.
import '../../src/city/districts.js';

for (const t of ['house', 'school', 'apartments', 'retail']) {
  assert.equal(industrialHall({ t }, 700, 10, 2980, 2340), false);
}
assert.ok(industrialHall({ t: 'warehouse' }, 900, 11, 0, 0));
assert.ok(industrialHall({ id: 'w278800282' }, 7568, 14, 0, 0));
assert.ok(industrialHall({}, 1000, 9, 2980, 2340));
const uv = new Float32Array(12);
for (const length of [1, 9, 37, 227]) {
  industrialUV(uv, 2, length);
  assert.equal(uv[0] + uv[1] + uv[10] + uv[11], 0);
  assert.equal(uv[2], uv[8]);
  assert.equal(uv[4], uv[6]);
  assert.ok(uv[4] >= .5 && Number.isInteger(uv[4]*2));
  // The band crosses the repeat seam once. Both ends land in the
  // glass of adjacent rows of the existing distant wall texture.
  for (const i of [3,5,7,9]) {
    const pixel = (1 - uv[i] % 1)*128 % 64;
    assert.ok(pixel >= 12.8 && pixel <= 51.2);
  }
}
const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: { contents: `
    export { CITY_LANDMARKS } from './src/landmarks/landmarks-city.js';
    export { slice } from './src/core/slice.js';
    export { buildLater, finishNext } from './src/landmarks/lmc-kit.js';
  `, resolveDir: process.cwd() },
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, write: false, globalName: 'models',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true });
try {
  const p = await browser.newPage();
  await p.addScriptTag({ path: path.resolve('palermo-data.js') });
  await p.addScriptTag({ content: outputFiles[0].text });
  const rows = await p.evaluate(() => {
    const { CITY_LANDMARKS, buildLater, finishNext, slice } = models;
    const stats = [];
    for (const l of CITY_LANDMARKS) {
      if (!l.name.startsWith('Cantieri Navali')) continue;
      const ctx = { skip: new Set() }, job = l.buildSteps?.(ctx);
      let group;
      for (;;) {
        slice.t0 = performance.now();
        const step = buildLater(() => job ? job.next() : { value: l.build(ctx), done: true });
        if (step.done) { group = step.value; break; }
      }
      do { slice.t0 = performance.now(); } while (finishNext());
      const maps = new Set();
      let tris = 0, bytes = 0, meshes = 0, pixels = 0, sides = 0;
      group?.traverse(m => {
        if (!m.isMesh) return;
        const g = m.geometry, { position, normal, uv } = g.attributes, map = m.material.map;
        meshes++;
        if (map && !maps.has(map)) { pixels += map.image.width * map.image.height; maps.add(map); }
        tris += (g.index?.count ?? position.count) / 3;
        bytes += Object.values(g.attributes).reduce((sum, a) => sum + a.array.byteLength, 0) + (g.index?.array.byteLength || 0);
        if (!position.array.every(Number.isFinite) || !uv.array.every(Number.isFinite)) throw Error('Invalid geometry');
        if (m.name.endsWith(':onClad')) {
          sides = g.index.count / 6;
          if (map.image.width * map.image.height !== 16384) throw Error('Unexpected cladding size');
          for (let i = 0; i < uv.count; i++) {
            if (Math.abs(normal.getY(i)) > .001) throw Error('Side panel on horizontal face');
            const v = uv.getY(i);
            if (Math.abs(v - .006) > .001 && Math.abs(v - .994) > .001) throw Error('Partial height wall');
          }
        }
      });
      stats.push({ name: l.name, ids: l.skipIds, meshes, tris, bytes, pixels, sides });
    }
    return stats;
  });
  assert.equal(rows.length, 2);
  for (const row of rows) {
    const south = row.name.includes('sud');
    assert.equal(row.sides, south ? 16 : 20);
    assert.ok(row.meshes <= (south ? 3 : 4));
    assert.ok(row.bytes <= (south ? 10528 : 25216));
    assert.ok(row.tris <= (south ? 132 : 300));
    assert.ok(row.pixels <= (south ? 49152 : 34816));
    for (const id of row.ids) assert.ok(industrialHall({ id }, 500, 15, 0, 0));
  }
  console.table(rows.map(({ ids, ...r }) => r));
} finally {
  await browser.close();
}
