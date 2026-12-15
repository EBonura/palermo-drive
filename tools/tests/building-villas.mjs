// node tools/tests/building-villas.mjs
import assert from 'node:assert/strict';
import { LID, GROUP_SPAN, LAYERS } from '../../src/buildings/atlas-layers.js';
import { fitVillaFloors, villaBays, isVillaZone } from '../../src/buildings/villa-bays.js';

// The streets at Capo Gallo and Santocanale straddle the west garden
// boundary. Keep the rural hills and named non-residential zones out.
assert.ok(isVillaZone('rural', -4158, -9652));
assert.ok(isVillaZone('rural', -4781, -9309));
for (const name of ['tn','valdesi','mondello','villini']) assert.ok(isVillaZone(name, 0, 0));
for (const [x,z] of [[-5200,-9110],[-4070,-8600],[-3570,-9500],[-4200,-10200]])
  assert.ok(!isVillaZone('rural',x,z));
assert.ok(!isVillaZone('brin', -4158, -9652));
const [first,n] = GROUP_SPAN[LID.villa_windows-200];
assert.deepEqual(LAYERS.slice(first, first+n).map(v=>v.name), ['res_a','res_b','res_c']);
const row = [{lay:'fis_win',n:5}];
villaBays(row,5,false,false,1);
assert.deepEqual(row,[{lay:'villa_windows',n:5}]);

let layouts = 0;
for (const seed of [0, 1, 2, 3, 4, 55, 93]) {
  for (const front of [true, false]) for (const liberty of [true, false]) {
    for (let count = 2; count <= 9; count++) {
      for (const lay of ['blank_g', 'g_door2', 'g_garage', 'g_win', 'fis_door', 'g_lib']) {
        const runs = [{ lay, n: count }];
        const porch = villaBays(runs, count, front, liberty, seed);
        assert.equal(runs.reduce((sum, run) => sum + run.n, 0), count);
        assert.ok(runs.every(r => r.n > 0 && LID[r.lay === 'g_garage' ? 'g_gars' : r.lay === 'blank_g' ? 'g_blank' : r.lay] !== undefined));
        const doors = runs.filter(r => /door|g_lib|g_portone/.test(r.lay));
        if (front) assert.equal(doors.length, 1);
        assert.ok(doors.length <= 1 && doors.every(d => d.n === 1));
        assert.ok(runs.filter(r => r.lay === 'g_garage').reduce((n,r) => n + r.n, 0) <= 1);
        if (porch) assert.ok(front && porch === doors[0] && runs.indexOf(doors[0]) > 0 && runs.at(-1) !== doors[0]);
        layouts++;
      }
    }
  }
}
for (const lay of ['g_sub', 'g_bar', 'g_shop_s', 'g_tabacchi', 'g_bottega']) {
  const runs = [{ lay, n: 1 }, { lay: 'g_door2', n: 2 }];
  const original = structuredClone(runs);
  villaBays(runs, 3, true, false, 7);
  assert.deepEqual(runs, original);
}
for (let height = 3; height < 12; height += .1) for (const slope of [0, .3, 1.5]) {
  const floors = { g0: 3.5, nUp: Math.max(1, Math.round((height-3.5)/3.3)) };
  fitVillaFloors(floors, height, slope);
  if (!floors.nUp) assert.equal(floors.g0, height);
  else {
    assert.ok(floors.g0 >= 2.65 + slope);
    assert.ok((height - floors.g0) / floors.nUp >= 2.45 - 1e-6);
  }
}
console.log(layouts, 'villa layouts, shop preservation and floor clearances passed');
