// node tools/tests/planting-mask.mjs. Optional --all surveys every terrain tile.
import { speciesFor } from '../../src/props/species.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(path.resolve('tools/build/package.json'));
const { outputFiles } = require('esbuild').buildSync({
  stdin: {
    contents: `export {buildFarTrees} from './src/props/treefar.js';
    export {plantingMask} from './src/props/planting-mask.js';
    export {carriageway,crossingGap} from './src/props/tree-road.js';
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
  ['-6_-19', '7_7', '-5_-13', '-3_-9', '-19_5', '-4_3', '-21_12', '-6_3', '-9_1', '-10_-15'];
let roots = 0, sites = 0, stands = 0;
for (const k of keys) {
  const [i, j] = k.split('_').map(Number), data = JSON.parse(readFileSync('world/tiles/' + k + '.json'));
  global.__treeAudit = [];
  const build = buildFarTrees({ k, i, j, data }, zoneAt);
  let result;
  do result = build.next(); while (!result.done);
  // Compare actual tree roots with structure records independently of
  // the spatial index. A deck may cover several tiles.
  for (const bridge of data.structs || []) {
    if (bridge.k !== 'b') continue;
    const {p,w} = bridge;
    for (let j=2; j<p.length; j+=2) {
      const x=p[j-2], z=p[j-1], dx=p[j]-x, dz=p[j+1]-z, length=Math.hypot(dx,dz);
      if (!length) continue;
      for (const [, ,px,pz] of __treeAudit) {
        const along=Math.min(length,Math.max(0,((px-x)*dx+(pz-z)*dz)/length));
        const distance=Math.hypot(px-x-dx*along/length,pz-z-dz*along/length);
        assert.ok(distance>=w/2+.6-1e-6, bridge.id);
      }
    }
  }
  const geo = result.value?.children[0].geometry;
  assert.equal(geo?.instanceCount ?? 0, __treeAudit.length, k);
  if (geo) {
    stands++;
    // Both Three and the lean renderer must enclose the rotated card,
    // even with the camera looking straight down from flight.
    const { foot, span } = geo.attributes, box = geo.boundingBox, sphere = geo.boundingSphere;
    for (let n = 0; n < geo.instanceCount; n++) {
      const x = foot.getX(n), y = foot.getY(n), z = foot.getZ(n);
      assert.equal(x, Math.fround(__treeAudit[n][2]));
      assert.equal(z, Math.fround(__treeAudit[n][3]));
      const radius = Math.hypot(span.getX(n) / 2, span.getY(n));
      assert.ok(radius > 0 && Math.min(x-box.min.x, y-box.min.y, z-box.min.z,
        box.max.x-x, box.max.y-y, box.max.z-z) >= radius-1e-6, k);
      const c = sphere.center;
      assert.ok(Math.hypot(x-c.x, y-c.y, z-c.z) + radius <= sphere.radius+1e-6, k);
    }
  }
  if (k === '-6_-19') {
    // Viale Regina Elena. Preserve named figs even when their crown
    // dimensions would otherwise select the umbrella pine.
    const mapped = data.props.items.filter(t => t.k === 'tree');
    for (const x of [-2689.2, -2664.3, -2706.7]) {
      const t = mapped.find(t => t.x === x);
      const classify = extra => speciesFor(t.x, t.z, 2, zoneAt(t.x,t.z,'',1e9), {...t,...extra});
      assert.equal(classify(), 'stone');
      assert.equal(classify({sp:'Ficus macrophylla'}), 'ficus');
      assert.equal(classify({ge:'Ficus'}), 'ficus');
      assert.match(classify({kd:'tall'}), /^(wash|canary)$/);
      assert.notEqual(classify({lt:'broadleaved'}), 'stone');
      assert.equal(classify({r:7,h:9}), 'ficus');
      const far = __treeAudit.find(a => a[2] === t.x && a[3] === t.z);
      assert.equal(far?.[1], 'far_stone');
      if (t.r) assert.ok(Math.abs(far[4] * 4.5 - t.r) < 1e-6);
    }
  }
  const shapes = [...data.areas, ...(data.props?.areas || [])].filter(a => ['water', 'pitch', 'fountain'].includes(a.k)).map(a => ({ p: pairs(a.p), holes: a.holes?.map(h => pairs(h)) }));
  sites += shapes.length;
  for (const [, , x, z] of __treeAudit) {
    roots++;
    if (airClear(x, z, false) || shapes.some(s => inPoly(s.p, x, z) && !s.holes?.some(h => inPoly(h, x, z)))) assert.fail('Blocked root ' + [k, x, z]);
  }
}
console.log({ tiles: keys.length, sites, roots, stands });
assert.ok(roots > 1000 && sites >= 10);

const { carriageway, crossingGap } = m.exports;
const foro = JSON.parse(readFileSync('world/tiles/2_0.json'));
const box = [1000, 0, 1500, 500], cw = carriageway(foro.streets.asphalt, null, box);
const cross = crossingGap(foro, cw, box);
assert.ok(cross(1424.253, 229.479), 'Foro Italico crossing at the bus camera');
assert.ok(!cross(1432.74, 227.5), 'keep the date palm on its island');
const slab = (l, t, r, b) => [l, t, r, t, r, b, l, b];
const streets = { asphalt: [[slab(-5, -40, 5, -2)], [slab(-5, 2, 5, 40)]], paving: [[slab(-8, -2, 8, 2), slab(-4, -1, -2, 1)]] };
const tile = { streets, roads: [{ p: [0, -40, 0, 40], k: 'secondary', w: 10 }] };
function check(x) { return crossingGap(tile, carriageway(streets.asphalt, null, [-500, -500, 0, 0]), [-500, -500, 0, 0])(x, 0); }
assert.ok(check(0));
assert.ok(!check(-3), 'pocket in path');
assert.ok(!check(6), 'beyond kerb');
for (const layer of ['median', 'verge', 'raised', 'green']) {
  streets[layer] = [[slab(-1, -1, 1, 1)]];
  assert.ok(!check(0), layer);
  delete streets[layer];
}
tile.roads[0].br = true;
assert.ok(!check(0), 'bridge above a sidewalk');
tile.roads[0].br = false;
streets.asphalt.pop();
assert.ok(!check(0), 'end of a street');

// An orchard track crosses a negative cell boundary, turns and ends.
// Only the planting path should be masked, never the paving repair test.
{
  const road = { k:'track', w:4, p:[-75,-50,-25,-50,-25,-50,-25,-20] };
  const tracks = plantingMask({roads:[road]},-500,-500);
  assert.ok(tracks(-48,-52.7));
  assert.ok(!tracks(-48,-52.9));
  assert.ok(tracks(-25,-18));
  assert.ok(!tracks(-25,-17));
  assert.ok(!tracks(-25,-35,true));
  for (const skip of [{br:true},{tn:true},{k:'path'}])
    assert.equal(plantingMask({roads:[{...road,...skip}]},-500,-500),null);
}
{
  const path = {k:'path',p:[5,20,30,20]};
  const mask = plantingMask({roads:[path],streets:{}},0,0);
  assert.ok(mask(10,21));
  assert.ok(!mask(10,22));
  assert.ok(!mask(10,20,true));
  assert.equal(plantingMask({roads:[path],streets:{paving:[{}]}},0,0),null);
}

// Structural geometry is present even when no ordinary road crosses
// this tile. Retain plantings above tunnels and just past the shoulder.
{
  const bridge = {k:'b',w:10,p:[-48,0,-48,0,-48,50,-24,50]};
  const mask = plantingMask({structs:[bridge]},-500,0);
  assert.ok(mask(-48,25) && mask(-42.5,25) && mask(-34,55.5));
  assert.ok(!mask(-42.3,25) && !mask(-34,55.7) && !mask(-48,25,true));
  assert.equal(plantingMask({structs:[{...bridge,k:'t'}]},-500,0),null);
}
