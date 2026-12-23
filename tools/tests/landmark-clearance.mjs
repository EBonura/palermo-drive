// tools/release/withbrowser.sh node tools/tests/landmark-clearance.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { setLandmarkCrest, crestAt, clearsOnFoot, clearsVehicle } from '../../src/walls/clearance.js';
import fs from 'node:fs';
import { measure } from './landmark-profile.mjs';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
// Independent fixture. A long transformed face spans every sample even
// though its corners are outside the strip. A detachable sign must not
// change the clearance, and reversing the wall must reverse the samples.
{
  const { Group, Mesh, BoxGeometry } = await import('../build/node_modules/three/build/three.module.js');
  const group = new Group();
  group.position.set(30, 4, 10);
  const roof = new Mesh(new BoxGeometry(8, 2, 3));
  const tower = new Mesh(new BoxGeometry(1, 10, 3));
  tower.position.x = 1.25;
  const sign = new Mesh(new BoxGeometry(8, 20, 3));
  group.add(roof, tower, sign);
  group.breakables = [{ ranges: [{ geometry: sign.geometry, start: 0, count: sign.geometry.index.count }] }];
  const [forward, reverse] = measure(
    group,
    [
      [28, 10, 32, 10],
      [32, 10, 28, 10],
    ],
    () => 4,
  );
  assert.deepEqual(forward, [100, 100, 100, 100, 100, 500, 500, 500]);
  assert.deepEqual(reverse, forward.slice().reverse());
}
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: `
    export { measure } from "./tools/tests/landmark-profile.mjs"; export { CENTRO_LANDMARKS } from './src/landmarks/landmarks.js'; export { CITY_LANDMARKS } from './src/landmarks/landmarks-city.js';
    export { hooks, groundY } from './src/core/core.js'; export { slice } from './src/core/slice.js';
    export { strike, tickBreakables } from './src/walls/breakables.js';
    export { buildFront } from './src/streetlife/pub-fronts.js';
    export { PUBS } from './src/streetlife/pub-places.js';
    export { buildLater, finishNext } from './src/landmarks/lmc-kit.js';
  `,
    resolveDir: process.cwd(),
  },
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
  nodePaths: [path.resolve('tools/build/node_modules')],
  bundle: true,
  write: false,
  globalName: 'models',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true });
try {
  const p = await browser.newPage();
  await p.addScriptTag({ path: path.resolve('palermo-data.js') });
  await p.addScriptTag({ content: outputFiles[0].text });
  const keys = await p.evaluate(() => {
    const keys = new Set();
    for (const l of [...models.CITY_LANDMARKS, ...models.CENTRO_LANDMARKS]) {
      if (!l.walls?.some((w) => w.railHeight === undefined && !w.pond && w.aboveGround === undefined))
        continue;
      const r = Math.max(l.radius || 0, 80);
      for (let i = Math.floor((l.x - r) / 500); i <= Math.floor((l.x + r) / 500); i++)
        for (let j = Math.floor((l.z - r) / 500); j <= Math.floor((l.z + r) / 500); j++)
          keys.add(i + '_' + j);
    }
    return [...keys];
  });
  const tiles = {};
  for (const key of keys) {
    const file = 'world/tiles/' + key + '.json';
    if (fs.existsSync(file)) tiles[key] = JSON.parse(fs.readFileSync(file)).near;
  }
  const { rows, stats } = await p.evaluate((tiles) => {
    const { CITY_LANDMARKS, CENTRO_LANDMARKS, hooks, buildLater, finishNext, slice } = models;
    hooks.ground = (x, z) => {
      const g = tiles[Math.floor(x / 500) + '_' + Math.floor(z / 500)];
      if (!g) return;
      const fx = Math.max(0, Math.min(g.nx - 1.001, (x - g.x0) / g.s)),
        fz = Math.max(0, Math.min(g.nz - 1.001, (z - g.z0) / g.s));
      const n = g.nx,
        k = Math.floor(fz) * n + Math.floor(fx),
        a = fx % 1,
        b = fz % 1,
        h = g.h;
      return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b;
    };
    const out = [],
      stats = { sites: 0, segments: 0, fuel: 0, pubs: 0 };
    const hit = (f) => {
      if (!f.ranges.length) throw Error('No geometry ' + f.kind);
      models.strike(f, { vx: 0, vz: 12 }, 0, -1, 12);
      models.tickBreakables(0.23);
      for (const part of f.motion[0].runs) {
        const { ids, p, data, n } = part;
        if (!ids.length || !ids.some((id, i) => Math.abs(p.getY(id) - data[i * 6 + 1]) > 0.01))
          throw Error('static ' + f.kind);
        if (ids.some((id) => !Number.isFinite(n.getX(id) + p.getX(id) + p.getY(id) + p.getZ(id))))
          throw Error('invalid ' + f.kind);
      }
      models.tickBreakables(4);
      if (f.motion || f.edges.some((s) => s[0] !== 1e7)) throw Error('stale ' + f.kind);
      stats[f.kind] = (stats[f.kind] || 0) + 1;
    };
    for (const { front } of models.PUBS) {
      if (!front) continue;
      const pub = models.buildFront(front);
      const entries = new Set(),
        grid = { addSeg: (s) => entries.add(s), removeSeg: (s) => entries.delete(s) };
      pub.group.rotation.y = 0.7;
      pub.group.position.set(30, 8, 50);
      pub.showFurniture(grid, true);
      if (entries.size) stats.pubs++;
      for (const line of entries) hit(line.fn);
      pub.showFurniture(grid, false);
      if (entries.size) throw Error('unloaded venue retains furniture');
      pub.dispose();
    }
    for (const l of [...CITY_LANDMARKS, ...CENTRO_LANDMARKS]) {
      stats.sites++;
      stats.segments += l.walls?.length || 0;
      if (l.name.startsWith('Distributore ')) {
        stats.fuel++;
        if (!l.walls.every((s) => s.railHeight > 0 && s.railHeight < 10)) throw Error(l.name);
        continue;
      }
      const fixtureOnly = !l.walls?.some(
        (w) => w.railHeight === undefined && !w.pond && w.aboveGround === undefined,
      );
      if (
        fixtureOnly &&
        !/^(Piazza Mondello|Bar davanti a Lettere|Mondello lamps|Mondello harbour and tower)/.test(l.name)
      )
        continue;
      const source =
        l.name === 'Porta Nuova (passage)' ? CENTRO_LANDMARKS.find((c) => c.name === 'Porta Nuova') : l;
      const ctx = { skip: new Set() },
        job = source.buildSteps?.(ctx);
      let group;
      for (;;) {
        slice.t0 = performance.now();
        const step = buildLater(() => (job ? job.next() : { value: source.build(ctx), done: true }));
        if (step.done) {
          group = step.value;
          break;
        }
      }
      do {
        slice.t0 = performance.now();
      } while (finishNext());

      // The full boulders of a shore are built only near the camera (src/landmarks/riprap.js), where the walls are met: build them for the measure.
      group?.traverse((m) => {
        if (!m.userData.lazy) return;
        const steps = m.userData.lazy.build();
        let step;
        do {
          slice.t0 = performance.now();
          step = steps.next();
        } while (!step.done);
        m.geometry = step.value;
      });
      if (!fixtureOnly) out.push([l.name, models.measure(group, l.walls, models.groundY)]);
      group?.traverse((m) => m.geometry?.dispose());
      for (const f of group?.breakables || []) hit(f);
    }
    return { rows: out, stats };
  }, tiles);
  console.log(stats);
  for (const k of ['fuel', 'lamp', 'bench', 'parasol', 'table', 'chair', 'planter']) assert(stats[k] > 0, k);
  const sites = new Map(rows);
  // Independently known geometry. Both wings of the cloister, the low
  // well and the instanced palm trunks must resolve to distinct heights.
  const cloister = sites.get('San Giovanni degli Eremiti');
  assert(Math.min(...cloister[1]) > 500);
  assert(Math.max(...cloister.slice(2, 6).flat()) < 200);
  assert(Math.min(...cloister.slice(6).flat()) > 900);
  assert(Math.max(...sites.get('Palazzo Arcivescovile di Monreale').flat()) < 3000);
  const entries = [];
  let sections = 0,
    samples = 0,
    empty = 0,
    variable = 0;
  for (const [name, walls] of rows) {
    const profiles = walls.map((bins) => {
      if (!bins) return null;
      sections++;
      samples += bins.length;
      empty += bins.filter((x) => !x).length;
      // Only split at genuinely empty spans. Ordinary roofline changes
      // keep the original grid segment, avoiding seams during wall slides.
      function pack(values) {
        const high = Math.max(...values);
        const profile = values.every((x) => x === high) ? high : [high, ...values];
        if (Array.isArray(profile)) variable++;
        const seg = [0, 0, 1, 0];
        setLandmarkCrest(seg, profile, 5, 6);
        for (let i = 0; i < values.length; i++) {
          const t = (i + 0.5) / values.length,
            expected = 5 + t + values[i] / 100;
          assert(Math.abs(crestAt(seg, t, 0) - expected) < 1e-6 && seg.top >= expected, name);
          assert(clearsVehicle(seg, t, 0, expected + 0.04), name);
          assert(!clearsVehicle(seg, t, 0, expected - 0.01), name);
          assert(clearsOnFoot(seg, t, 0, 5 + t, values[i] / 100 + 0.04), name);
          assert(!clearsOnFoot(seg, t, 0, 5 + t, values[i] / 100), name);
        }
        assert(Math.abs(crestAt(seg, 1, 0) - 6 - values.at(-1) / 100) < 1e-6, name);
        return profile;
      }
      assert(
        bins.every((x) => Number.isInteger(x) && x >= 0 && x < 10000),
        name,
      );
      if (bins.includes(0)) {
        const runs = [];
        for (let j = 0; j < bins.length;) {
          if (!bins[j]) {
            j++;
            continue;
          }
          const start = j;
          while (bins[j]) j++;
          runs.push([start / bins.length, j / bins.length, pack(bins.slice(start, j))]);
        }
        return { runs };
      }
      return pack(bins);
    });
    entries.push('  ' + JSON.stringify(name) + ': ' + JSON.stringify(profiles));
  }
  assert.equal(new Set(rows.map((r) => r[0])).size, rows.length);
  assert(empty / samples < 0.005);
  const file = 'src/walls/landmark-heights.js';
  const output =
    '// Generated by tools/tests/landmark-clearance.mjs --write. See setLandmarkCrest.\nexport const landmarkHeights = {\n' +
    entries.join(',\n') +
    '\n};\n';
  if (process.argv.includes('--write')) fs.writeFileSync(file, output);
  else assert.equal(fs.readFileSync(file, 'utf8') === output, true, 'Regenerate measured landmark profiles');
  console.log({ models: rows.length, sections, variable, samples, empty });
} finally {
  await browser.close();
}
