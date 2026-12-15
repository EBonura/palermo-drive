// tools/release/withbrowser.sh node tools/bench/hillside-floors.mjs [--observe] [--mid]
// Read the emitted street and rear wall quads against the baked ground.
// The 30 cm foundation and one full UV repeat distinguish ground bays
// from party walls, balconies and upper windows. This is a geometry
// diagnostic, not a count of visible shops (a neighbouring wall may hide one).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const require = createRequire(resolve('tools/build/package.json'));
const ids = '-10_1 -12_7 -13_7 -15_8 -16_9 -9_0 -10_0 -12_0 -10_2 -8_6 -7_7 -5_7 -9_-18 -12_-12 -10_-15 -8_-14 -14_-15'.split(' ');
const world = readFileSync('src/city/world.js', 'utf8');
const sampler = world.match(/function gridSampler\([\s\S]*?\n}/)[0];
const bundle = require('esbuild').buildSync({
  stdin: {
    contents: `export { buildBuildingsIter } from './src/buildings/buildings.js';
      export { hooks } from './src/core/core.js'; export ${sampler}`,
    resolveDir: process.cwd(),
  },
  nodePaths: [resolve('tools/build/node_modules')], define: { 'import.meta.url': '"https://localhost"' },
  globalName: 'kit', bundle: true, write: false,
});
const browser = await require('puppeteer-core').launch({ executablePath: process.env.PD_CHROME, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  await page.goto('about:blank?atlas=1');
  await page.addScriptTag({ path: resolve('palermo-data.js') });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const totals = { solids: 0, triangles: 0, bytes: 0, walls: 0, short: 0, buriedRoof: 0 };
  const target = [];
  for (const key of ids) {
    const tile = JSON.parse(readFileSync('world/tiles/' + key + '.json'));
    const result = await page.evaluate((data, mid) => {
      const ground = kit.hooks.ground = kit.gridSampler(data.near);
      let solids = 0, triangles = 0, bytes = 0, walls = 0, short = 0, buriedRoof = 0;
      const target = [];
      function onSolid(flat, holes, top) {
        solids++;
        let max = -Infinity;
        for (let i = 0, j = flat.length-2; i < flat.length; j = i, i += 2) {
          for (let t = 0; t < 1; t += .125) max = Math.max(max,
            ground(flat[i]+(flat[j]-flat[i])*t, flat[i+1]+(flat[j+1]-flat[i+1])*t));
        }
        if (top <= max) buriedRoof++;
      }
      const it = kit.buildBuildingsIter({ skip: new Set(), onSolid }, data, undefined, mid ? { detail: 'off' } : undefined);
      let step;
      do { step = it.next(); } while (!step.done);
      step.value.traverse(o => {
        const g = o.geometry;
        if (!g) return;
        triangles += (g.index?.count ?? g.attributes.position.count) / 3;
        bytes += Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, 0) + (g.index?.array.byteLength || 0);
        const { position: p, normal, uv } = g.attributes;
        if (!g.index || !normal || !uv) return;
        const ix = g.index.array;
        for (let j = 0; j+5 < ix.length; j += 3) {
          const a = ix[j], b = a+1;
          if (ix[j+3] !== a || normal.getY(a) !== 0 || uv.getY(a) !== 0 || uv.getY(a+2) !== 1) continue;
          if (p.getX(a) !== p.getX(a+3) || p.getZ(a) !== p.getZ(a+3) || p.getY(a+2) !== p.getY(a+3)) continue;
          const x = p.getX(a), z = p.getZ(a), dx = p.getX(b)-x, dz = p.getZ(b)-z;
          if (Math.hypot(dx,dz) < 2.2 || Math.abs(ground(x,z)-p.getY(a)-.3) > .05 &&
              Math.abs(ground(x+dx,z+dz)-p.getY(b)-.3) > .05) continue;
          let gap = Infinity;
          for (let t = 0; t <= 1; t += .125) gap = Math.min(gap, p.getY(a+2)-ground(x+t*dx,z+t*dz));
          walls++;
          if (gap < 2) short++;
          // Uphill corner of w81993354 on Via Baracca Francesco.
          if (Math.min(Math.hypot(x+4928.8,z-709.4),Math.hypot(x+dx+4928.8,z+dz-709.4)) < .01) target.push(gap);
        }
      });
      return { solids, triangles, bytes, walls, short, buriedRoof, target };
    }, tile, process.argv.includes('--mid'));
    for (const k of Object.keys(totals)) totals[k] += result[k];
    target.push(...result.target);
  }
  console.log({ ...totals, target });
  if (!process.argv.includes('--observe')) {
    assert.equal(totals.buriedRoof, 0, 'roof envelope crosses terrain');
    assert.ok(target.length && target.every(gap => gap > 2.35), 'Via Baracca door squeezed under a balcony');
    assert.ok(totals.walls > 3000 && totals.short / totals.walls < .03, 'hillside ground floors');
  }
} finally { await browser.close(); }
