// node tools/tests/planting-mask.mjs. Optional --all surveys every terrain tile.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(path.resolve('tools/build/package.json'));
const { outputFiles } = require('esbuild').buildSync({
  stdin: {
    contents: `export {buildFarTrees} from './src/props/treefar.js';
    export {plantingMask} from './src/props/planting-mask.js';
    export {airClear} from './src/props/air-clear.js';
    export {pairs,inPoly,hooks} from './src/core/core.js';
    export {zoneAt} from './src/city/districts.js';`, resolveDir: process.cwd()
  },
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, format: 'cjs', write: false
});
global.window = { PALERMO_DATA: { bounds: [-10000, -10000, 10000, 10000], heights: {} }, PALERMO_PROPS: {} };
global.location = { search: '' };
global.document = { getElementById: () => null };
const m = {}; new Function('module', outputFiles[0].text)(m);
delete global.document;
const { buildFarTrees, plantingMask, airClear, pairs, inPoly, hooks, zoneAt } = m.exports;
hooks.ground = () => 0;
const mask = plantingMask({
  areas: [
    { k: 'pitch', p: [2, 5, 5, 2, 8, 5, 5, 8] },
    { k: 'water', p: [10, 0, 30, 0, 30, 15, 10, 15], holes: [[12, 2, 16, 2, 16, 6, 12, 6]] }
  ], props: { areas: [{ k: 'fountain', p: [3, 12, 5, 12, 5, 14, 3, 14] }] }
}, 0, 0);
assert.ok(mask(5, 5) && mask(4, 13) && mask(18, 4));
assert.ok(!mask(3, 3) && !mask(5, 8.01) && !mask(14, 4));
assert.equal(plantingMask({ areas: [{ k: 'green' }] }, 0, 0), null);
const air = plantingMask({}, -4500, 500);
assert.ok(air(-4350, 550) && !air(-4350, 534));
assert.ok(airClear(-4350, 534), 'Keep the wider weed setback');
const keys = process.argv.includes('--all') ? readdirSync('world/tiles').filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)) :
  ['7_7', '-5_-13', '-3_-9', '-19_5', '-4_3', '-21_12', '-6_3', '-9_1', '-10_-15'];
let roots = 0, sites = 0;
for (const k of keys) {
  const [i, j] = k.split('_').map(Number), data = JSON.parse(readFileSync('world/tiles/' + k + '.json'));
  global.__treeAudit = [];
  for (const _ of buildFarTrees({ k, i, j, data }, zoneAt)) { }
  const shapes = [...data.areas, ...(data.props?.areas || [])].filter(a => ['water', 'pitch', 'fountain'].includes(a.k)).map(a => ({ p: pairs(a.p), holes: a.holes?.map(h => pairs(h)) }));
  sites += shapes.length;
  for (const [, , x, z] of __treeAudit) {
    roots++;
    if (airClear(x, z, false) || shapes.some(s => inPoly(s.p, x, z) && !s.holes?.some(h => inPoly(h, x, z)))) assert.fail('Blocked root ' + [k, x, z]);
  }
}
console.log({ tiles: keys.length, sites, roots });
assert.ok(roots > 1000 && sites >= 10);
