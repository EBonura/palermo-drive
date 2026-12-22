// tools/release/withbrowser.sh node tools/tests/peripheral-landmarks.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ADDITIONS } from '../../src/landmarks/school-additions.js';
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
  const caps = {
    // Triangles, geometry bytes, mesh count, texture pixels (including near detail).
    'Antico Stabilimento Balneare di Mondello': [4444, 260000, 14, 335872],
    "Conca d'Oro": [26500, 2200000, 23, 75776],
    'Forum Palermo': [17500, 1310000, 26, 153600],
    'La Torre': [14500, 1250000, 10, 67584],
  };
  const rows = await p.evaluate(limits => {
    const { CITY_LANDMARKS, buildLater, finishNext, slice } = models;
    const stats = [];
    for (const l of CITY_LANDMARKS) {
      if (!l.school && !(l.name in limits) && !l.name.includes(' shore ')) continue;
      const ctx = { skip: new Set() }, job = l.buildSteps?.(ctx);
      let group;
      for (;;) {
        slice.t0 = performance.now();
        const step = buildLater(() => job ? job.next() : { value: l.build(ctx), done: true });
        if (step.done) { group = step.value; break; }
      }
      do { slice.t0 = performance.now(); } while (finishNext());
      const maps = new Set();
      let tris = 0, bytes = 0, meshes = 0, pixels = 0, rocks = 0, plaster = 0, front = 0, doors = 0;
      group?.traverse(m => {
        if (!m.isMesh) return;
        const g = m.geometry, { position, normal, color, uv } = g.attributes, map = m.material.map;
        meshes++;
        if (map && !maps.has(map)) { pixels += map.image.width * map.image.height; maps.add(map); }
        tris += (g.index?.count ?? position.count) / 3;
        bytes += Object.values(g.attributes).reduce((sum, a) => sum + a.array.byteLength, 0) + (g.index?.array.byteLength || 0);
        if (l.school) {
          if (m.name.includes(':schPlaster')) {
            // Porch piers and plinths also use schPlaster. The railing
            // sections alone run from v=0 to v=1 on all four sides.
            for (let i = 0; i < (g.index?.count ?? position.count); i += 3) {
              const vs = [0, 1, 2].map(j => uv.getY(g.index ? g.index.getX(i + j) : i + j));
              if (vs.includes(0) && vs.includes(1) && vs.every(v => v === 0 || v === 1)) plaster++;
            }
          }
          if (m.name.includes(':schDoor')) doors += (g.index?.count ?? position.count) / 3;
          if (m.name.includes(':schAmbFront')) front += (g.index?.count ?? position.count) / 3;
          if (!position.array.every(Number.isFinite) || !uv.array.every(Number.isFinite)) throw Error('Invalid geometry at ' + l.name);
        }
        if (m.name.includes(':bcScoglio')) {
          rocks++;
          if (!normal.normalized || !(normal.array instanceof Int8Array) || !color.normalized || !(color.array instanceof Uint8Array))
            throw Error('Expected compact normalized shore attributes at ' + l.name);
          if (g.index.count !== position.count || uv.count !== position.count || color.count !== position.count)
            throw Error('Inconsistent shore buffers at ' + l.name);
          for (let i = 0; i < position.count; i++) {
            const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
            if (g.index.array[i] !== i || !(Math.abs(length - 1) < .01)) throw Error('Invalid shore vertex at ' + l.name);
          }
        }
        g.dispose();
      });
      if (l.school) {
        if (plaster !== 8 * l.walls.length) throw Error('Visible and collision wall counts differ at ' + l.name);
        if (l.school.ps && front !== 4) throw Error('Missing ambulance grille or windshield at ' + l.name);
        if (l.school.wall && !doors) throw Error('Missing school entrance at ' + l.name);
      }
      if (l.school || rocks || l.name in limits) stats.push({ name: l.name, tris, bytes, meshes, pixels, rocks, campus: !!l.school, osm: l.school?.osm });
    }
    return stats;
  }, caps);
  for (const [name, cap] of Object.entries(caps)) {
    const row = rows.find(r => r.name === name);
    for (const [i, k] of ['tris', 'bytes', 'meshes', 'pixels'].entries())
      assert(row?.[k] > 0 && row[k] <= cap[i], name + ' ' + k + ' ' + row?.[k]);
  }
  const campuses = rows.filter(r => r.campus);
  // Keep the original limits independent of subsequent school registrations.
  const added = new Set(ADDITIONS.map(o => o.osm));
  function checkBudget(group, count, limits) {
    assert.equal(group.length, count);
    for (const [k, cap] of Object.entries(limits)) {
      const total = group.reduce((sum, r) => sum + r[k], 0);
      assert(total <= cap, count + ' campuses exceed ' + k + ' budget (' + total + ' > ' + cap + ')');
    }
  }
  checkBudget(campuses.filter(r => !added.has(r.osm)), 228, { tris: 320000, bytes: 29500000, meshes: 2094 });
  checkBudget(campuses.filter(r => added.has(r.osm)), 46, { tris: 7600, bytes: 640000, meshes: 290 });
  const coast = rows.filter(r => r.rocks);
  // The shores of 22 Dec 2026 have limits of their own, so the older 31 keep theirs.
  const newer = coast.filter(r => /^(Priola to Vergine Maria rock shore|Isola delle Femmine west shore) /.test(r.name)), older = coast.filter(r => !newer.includes(r));
  const sum = (group, k) => group.reduce((n, r) => n + r[k], 0);
  assert.equal(older.length, 31);
  // Includes the Barcarello walk and flush tree pits (400b1d10), and its changes of 22 Dec.
  assert.equal(sum(older, 'tris'), 435628);
  assert(sum(older, 'bytes') < 38000000);
  assert.equal(newer.length, 10);
  assert.equal(sum(newer, 'tris'), 40317);
  assert(sum(newer, 'bytes') < 3500000);
  const bytes = sum(coast, 'bytes');
  console.log('Checked 274 campuses, four landmarks and', coast.length, 'shore meshes using', bytes, 'shore geometry bytes.');
} finally { await browser.close(); }
