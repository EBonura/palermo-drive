// node tools/tests/building-coast.mjs
import assert from 'node:assert/strict';
import { hipSlopes } from '../../src/buildings/roofs.js';
import { LID, GROUP_SPAN, UPGRP } from '../../src/buildings/atlas-layers.js';

// Both first-floor tiles can share a strip. The ground-floor twin window
// and explicit walls can still address the original layer.
assert.equal(LID.fis_a, LID.fis_win + 1);
assert.deepEqual(GROUP_SPAN[LID.fis_up - 200], [LID.fis_win, 2]);
assert.equal(UPGRP.fis_win, 'fis_up');
assert.equal(UPGRP.fis_a, 'fis_up');
assert.equal(UPGRP.fis_door, undefined);

let count = 0;
for (const [w, d] of [[6, 6], [11, 5], [24, 8], [8, 3]]) {
  for (const theta of [0, .19, Math.PI / 2, 3.8, 5.37]) {
    for (const [x, z] of [[0, 0], [-7529, -9153], [4820, 2192]]) {
      const ax = Math.cos(theta), az = Math.sin(theta);
      const point = (u, v) => [x + u * ax - v * az, z + u * az + v * ax];
      const ring = [point(0, 0), point(w, 0), point(w, d), point(0, d)];
      const u0 = x * ax + z * az, vm = z * ax - x * az + d / 2;
      const ridge = { ua: u0 + d / 2, ub: u0 + w - d / 2, vm };
      const tris = [], eave = 8, rise = d * .21;
      hipSlopes({ tUp(a, b, c) { tris.push([a, b, c]); } }, ring, ridge, ax, az, eave, rise, 1, null, 1);
      assert.equal(tris.length, w === d ? 4 : 6);
      let area = 0;
      for (const [a, b, c] of tris) {
        assert.ok([a, b, c].flat().every(Number.isFinite));
        assert.equal(a[1], eave);
        assert.equal(c[1], eave + rise);
        const uv = Math.abs((b[3] - a[3]) * (c[4] - a[4]) - (c[3] - a[3]) * (b[4] - a[4])) / 2;
        assert.ok(uv > 0, 'short hip collapsed to a stripe');
        assert.ok(Math.abs(c[4] - Math.hypot(rise, d / 2) * 1.15 / 3) < 1e-8);
        area += uv;
      }
      // The pitch and the 3 m tile scale must be consistent across all faces.
      const expected = 2 * w * Math.hypot(rise, d / 2) * 1.15 / 9;
      assert.ok(Math.abs(area - expected) < 1e-8);
      count++;
    }
  }
}
console.log('Fishing village groups and ' + count + ' hipped roof projections passed');
