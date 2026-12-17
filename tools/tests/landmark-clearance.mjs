// tools/release/withbrowser.sh node tools/tests/landmark-clearance.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: `
    export { CENTRO_LANDMARKS } from './src/landmarks/landmarks.js'; export { CITY_LANDMARKS } from './src/landmarks/landmarks-city.js';
    export { hooks } from './src/core/core.js'; export { slice } from './src/core/slice.js';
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
  const { rows, stats } = await p.evaluate(() => {
    const { CITY_LANDMARKS, CENTRO_LANDMARKS, hooks, buildLater, finishNext, slice } = models;
    hooks.ground = () => 0;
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
      const fixtureOnly = !l.walls?.length || l.dropWalls?.length || l.school;
      if (fixtureOnly && !/^(Bar davanti a Lettere|Mondello lamps|Mondello harbour and tower)/.test(l.name))
        continue;
      const ctx = { skip: new Set() },
        job = l.buildSteps?.(ctx);
      let group;
      for (;;) {
        slice.t0 = performance.now();
        const step = buildLater(() => (job ? job.next() : { value: l.build(ctx), done: true }));
        if (step.done) {
          group = step.value;
          break;
        }
      }
      do {
        slice.t0 = performance.now();
      } while (finishNext());

      let high = 0;
      group?.traverse((m) => {
        if (!m.isMesh) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) high = Math.max(high, pos.getY(i));
        m.geometry.dispose();
      });
      for (const f of group?.breakables || []) hit(f);
      if (fixtureOnly) continue;
      out.push([l.name, l.walls.length, Math.ceil(high * 100) / 100]);
    }
    return { rows: out, stats };
  });
  console.log(stats);
  for (const k of ['fuel', 'lamp', 'bench', 'parasol', 'table', 'chair', 'planter']) assert(stats[k] > 0, k);
  const heights = {};
  for (const [name, count, high] of rows) {
    assert(Number.isFinite(high) && high > 0, name);
    if (high < 23.8) heights[name] = high;
  }
  const file = 'src/walls/landmark-heights.js';
  const output =
    '// Generated on level ground by tools/tests/landmark-clearance.mjs --write. Metres above footing.\nexport const landmarkHeights = ' +
    JSON.stringify(heights, null, 2) +
    ';\n';
  const fs = await import('node:fs');
  if (process.argv.includes('--write')) fs.writeFileSync(file, output);
  else assert.equal(fs.readFileSync(file, 'utf8'), output, 'Regenerate measured landmark heights');
  console.log(rows.length, 'models measured,', Object.keys(heights).length, 'below legacy flight cutoff');
} finally {
  await browser.close();
}
