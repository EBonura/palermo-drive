// tools/release/withbrowser.sh node tools/tests/mall-entrances.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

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
      if (!["Conca d'Oro",'Forum Palermo','La Torre'].includes(l.name)) continue;
      const ctx = { skip: new Set() }, job = l.buildSteps?.(ctx);
      let group;
      for (;;) {
        slice.t0 = performance.now();
        const step = buildLater(() => job ? job.next() : { value: l.build(ctx), done: true });
        if (step.done) { group = step.value; break; }
      }
      do { slice.t0 = performance.now(); } while (finishNext());
      const maps = new Set();
      let tris = 0, bytes = 0, meshes = 0, pixels = 0, doors = 0;
      const supports = [];
      group?.traverse(m => {
        if (!m.isMesh) return;
        const g = m.geometry, { position, uv } = g.attributes, map = m.material.map;
        meshes++;
        if (map && !maps.has(map)) { pixels += map.image.width * map.image.height; maps.add(map); }
        tris += (g.index?.count ?? position.count) / 3;
        bytes += Object.values(g.attributes).reduce((sum, a) => sum + a.array.byteLength, 0) + (g.index?.array.byteLength || 0);
        if (!position.array.every(Number.isFinite) || !uv.array.every(Number.isFinite)) throw Error('Invalid geometry');
        if (m.name.endsWith(':mlShop')) {
          if (map.image.width !== 96 || map.image.height !== 64) throw Error('Wrong doorway texture');
          for (let i = 0; i < position.count; i += 4) {
            const v = [0,1,2,3].map(j => uv.getY(i+j));
            if (Math.min(...v) < .6) {
              if (Math.min(...v) !== 0 || Math.max(...v) !== 1) throw Error('Partial doorway');
              doors++;
            }
          }
        }
        if (l.name === 'Forum Palermo' && m.name.endsWith(':mlSteel')) {
          // Count the wave canopy posts crossing mid-height by their
          // connected faces, excluding the pergola and roof furniture.
          const at = i => position.getY(i);
          for (let k=0; k<g.index.count; k+=3) {
            const face = [0,1,2].map(i => g.index.getX(k+i));
            const lo = face.reduce((a,b) => at(a)<at(b) ? a : b);
            const hi = face.reduce((a,b) => at(a)>at(b) ? a : b);
            if (at(hi)-at(lo) < 9 || position.getX(lo) > 4390 || position.getZ(lo) < 2920 || position.getZ(lo) > 2960) continue;
            if (at(hi) < 30 || at(lo) < 20) throw Error('Inverted canopy column');
            const z = position.getZ(lo);
            if (!supports.some(other => Math.abs(other-z) < 1)) supports.push(z);
          }
        }
      });
      stats.push({ name:l.name, meshes, tris, bytes, pixels, doors, supports: supports.length });
    }
    return stats;
  });
  console.table(rows);
  const caps = {
    "Conca d'Oro": [21,26256,2158216,75776,4],
    "Forum Palermo": [26,17464,1304884,153600,2],
    "La Torre": [10,14342,1234628,67584,3],
  };
  assert.equal(rows.length, 3);
  for (const row of rows) {
    const [meshes,tris,bytes,pixels,doors] = caps[row.name];
    assert.ok(row.meshes <= meshes && row.tris <= tris && row.bytes <= bytes && row.pixels <= pixels);
    assert.equal(row.doors, doors);
    if (row.name === 'Forum Palermo') assert.equal(row.supports, 5);
  }
} finally {
  await browser.close();
}
