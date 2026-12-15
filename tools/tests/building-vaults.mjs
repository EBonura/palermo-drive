// node tools/tests/building-vaults.mjs
import assert from 'node:assert/strict';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { indRoof } from '../../src/buildings/ind-roofs.js';

const eps = 1e-7;
function roof(pts, kind, axis) {
  const walls = [], panes = [], slopes = [];
  function face(points, layer, nx, nz) {
    assert.ok(points.flat().every(Number.isFinite));
    assert.ok(Math.abs(Math.hypot(nx, nz) - 1) < eps);
    assert.equal(layer, 'sheet');
    const [a, b, c] = points;
    assert.ok(Math.abs((b[3] - a[3]) * (c[4] - a[4]) - (b[4] - a[4]) * (c[3] - a[3])) > eps);
    (a[4] > .69 ? panes : walls).push({ points, nx, nz });
  }
  const gb = {
    q(a, b, c, d, nx, ny, nz, layer) { face([a, b, c, d], layer, nx, nz); },
    t(a, b, c, nx, ny, nz, layer) { face([a, b, c], layer, nx, nz); },
    tUp(a, b, c, layer) {
      assert.equal(layer, 'roof');
      const twiceArea = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]));
      assert.ok(twiceArea > 0);
      slopes.push([a, b, c]);
    },
  };
  indRoof(gb, THREE, pts, 7, [kind, axis, 5, 1], 'roof', new THREE.Color(), 'sheet');
  return { walls, panes, slopes };
}

// Two five-metre vaults. Verify every raised roof edge ends on an
// infill triangle, even when the footprint winding changes.
for (const reversed of [false, true]) {
  const rect = [[0, 0], [20, 0], [20, 10], [0, 10]];
  const { walls, slopes, panes } = roof(reversed ? rect.reverse() : rect, 'vault', 'long');
  assert.equal(panes.length, 0);
  assert.equal(walls.length, 12);
  assert.equal(slopes.length, 16);
  for (const { points, nx } of walls) {
    assert.ok(points.every(([x]) => x === (nx > 0 ? 20 : 0)));
  }
  for (const [x, y, z] of slopes.flat()) {
    if (y > 7) assert.ok(walls.some(w => w.points.some(p => p[0] === x && p[1] === y && p[2] === z)));
  }
}

// The 10 m tooth intersects two wings separated by a 4 m courtyard.
const wings = [[0, 0], [20, 0], [20, 3], [7, 3], [7, 7], [20, 7], [20, 10], [0, 10]];
const { panes } = roof(wings, 'saw', 'short');
assert.equal(panes.length, 7);
for (const { points: [a, b] } of panes) {
  if (a[0] > 7) assert.ok(b[2] <= 3 || a[2] >= 7);
}
console.log('Vault gables, winding, UVs and inset sawtooth glazing passed');
