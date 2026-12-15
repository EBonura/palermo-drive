import assert from 'node:assert/strict';
import { createMarkingGeometries, crossingHasPaint, generateMarkingBatches, MARKING_CATALOG, goreChevron, paintedSpan, paintRoadStrip, paintZebraCrossing } from '../../src/signage/markings.js';

const roads = [{
  k: 'residential', w: 8, l: 2, o: 0, pk: 'pq',
  p: [0, 0, 0, 20, 1, 40],
}];
const crossings = [{ x: 0.5, z: 20, cr: 'marked' }, { x: 0.5, z: 8, cr: 'unmarked' }];
const signals = [{ x: 0.5, z: 20 }];
const arrows = [{ x: 0, z: 10, heading: 0, direction: 'straight' }, { x: 0, z: 30, th: 0, direction: 'left' }];
const groundY = (x, z) => x * 0.01 + z * 0.02;
const input = { roads, crossings, signals, arrows };

assert.deepEqual(Object.keys(MARKING_CATALOG).sort(), ['directionalArrow', 'laneLine', 'parkingBay', 'stopLine', 'zebraCrossing']);
assert.throws(() => generateMarkingBatches(input), /groundY/);
const batches = generateMarkingBatches(input, { groundY });
const repeated = generateMarkingBatches(input, { groundY });
assert.deepEqual(batches, repeated, 'same road inputs and elevation callback produce deterministic batches');
for (const kind of Object.keys(MARKING_CATALOG)) {
  assert.ok(batches[kind] instanceof Float32Array, `${kind} is a typed triangle batch`);
  assert.equal(batches[kind].length % 9, 0, `${kind} contains complete triangles`);
  assert.ok(batches[kind].length > 0, `${kind} has generated geometry`);
}
assert.ok([...batches.zebraCrossing].some((value, i) => i % 3 === 1 && value > 0.2), 'markings sample the supplied surface height');

class FakeAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; } }
class FakeGeometry {
  attributes = {};
  setAttribute(name, attribute) { this.attributes[name] = attribute; }
  computeBoundingBox() { this.hasBox = true; }
  computeBoundingSphere() { this.hasSphere = true; }
}
const geometries = createMarkingGeometries({ BufferGeometry: FakeGeometry, Float32BufferAttribute: FakeAttribute }, batches);
assert.equal(geometries.size, 5);
for (const [kind, geometry] of geometries) {
  assert.ok(geometry.attributes.position.array === batches[kind]);
  assert.equal(geometry.attributes.normal.itemSize, 3);
  assert.ok(geometry.hasBox && geometry.hasSphere);
}
assert.throws(() => createMarkingGeometries({}, batches), /Three.js/);
assert.equal(crossingHasPaint(null), false);
assert.equal(crossingHasPaint({ 'crossing:markings': 'no' }), false);
assert.equal(crossingHasPaint({ cr: 'traffic_signals', markings: 'zebra' }), true);
const dupCrossings = generateMarkingBatches({
  roads,
  crossings: [{ x: 0.5, z: 20, cr: 'marked' }, { x: 0.6, z: 20.4, cr: 'marked' }],
}, { groundY });
assert.equal(dupCrossings.zebraCrossing.length, batches.zebraCrossing.length, 'duplicate crossings at the same spot do not stack overlapping stripes');
for (const [direction, sign] of [['left', 1], ['right', -1]]) {
  const arrow = generateMarkingBatches({ arrows: [{ x: 0, z: 0, heading: 0, direction }] }, { groundY });
  const points = arrow.directionalArrow;
  // The head is emitted after the shaft. With +Z south, east is left when facing +Z.
  assert.ok(Array.from(points.slice(18)).filter((_, index) => index % 3 === 0)
    .reduce((sum, value) => sum + value, 0) * sign > 0);
}

const zebra = { x: 0, z: 0, tx: 0, tz: 2, e1: 3, e2: 2 };
const polygons = [];
const paintable = (x, z) => x < 1.4 && (Math.abs(x + 1) > 0.3 || z < 0.25);
paintZebraCrossing(zebra, { groundY, paintable, emit: (corners, bar) => polygons.push({ corners, bar }) });
assert.ok(polygons.length > 0);
assert.ok(polygons.every(({ corners }) => corners.every(([x, y, z]) =>
  paintable(x, z) && Math.abs(y - (groundY(x, z) + 0.025)) < 1e-8)));
assert.ok(polygons.some(({ corners }) => corners[1][2] < 0), 'an obstacle clips affected bars without discarding the crossing');
assert.ok(polygons.some(({ corners }) => Math.abs(corners[1][2] - corners[0][2] - 3.2) < 1e-8),
  'an unobstructed bar on a linear grade uses one quad');
assert.equal(paintZebraCrossing(zebra, { groundY, paintable: () => false, emit: assert.fail }), 0);
let linearQuads = 0;
paintRoadStrip(0, 0, 0, 2, 0.15, groundY, 0.035, corners => {
  linearQuads++;
  for (const [x, y, z] of corners) assert.equal(y, groundY(x, z) + 0.035);
  const [a, b, c] = corners;
  assert.ok((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0);
});
assert.equal(linearQuads, 1, 'linear grade strip emits a single quad');
const crestY = (_x, z) => Math.sin(z * Math.PI / 6) * 0.18;
const crestQuads = [];
paintRoadStrip(0, 0, 0, 6, 0.15, crestY, 0.035, corners => crestQuads.push(corners));
assert.ok(crestQuads.length >= 4, 'nonlinear sloped strip subdivides to follow road crests without dipping below asphalt');
for (const corners of crestQuads) {
  for (const [x, y, z] of corners) assert.ok(Math.abs(y - (crestY(x, z) + 0.035)) < 1e-8);
  const [a, b, c] = corners;
  assert.ok((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0);
}

const main = { x0: 0, z0: 0, x1: 0, z1: 40, hw: 4 };
const gore = goreChevron(10, 25, 1, 4, main, 3, () => true);
assert.ok(gore.ax > 4 && gore.bx < 7 && gore.mx > gore.ax && gore.mx < gore.bx);
assert.ok(gore.mz < 25 && gore.az === gore.bz, 'apex faces the join');
const reversed = goreChevron(10, 25, 1, 4, { ...main, z0: 40, z1: 0 }, 3, () => true);
assert.deepEqual(reversed, gore, 'way direction independent');
assert.equal(goreChevron(10, 25, 1, 4, main, 3, x => x < 6), null, 'no isolated wing on a median');
assert.equal(goreChevron(10, 45, 1, 4, main, 3, () => true), null, 'no extension beyond a bend');
assert.equal(paintedSpan(0, 5, 3, 5, (x,z) => z < 5.1), false, 'check both paint edges');
assert.equal(paintedSpan(0, 5, 3, 5, x => Math.abs(x-1.5) > .3), false, 'no bridging islands');
assert.equal(paintedSpan(0, 5, 6, 5, () => true), false, 'no bridging skipped bars');

console.log('Signage markings passed: deterministic road paint, signals, crossings, arrows, parking, terrain projection and batched geometry.');
