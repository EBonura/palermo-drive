import assert from 'node:assert/strict';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const threeUrl = pathToFileURL(path.resolve('tools/build/node_modules/three')).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: `${threeUrl}/build/three.module.js`, shortCircuit: true };
    return next(specifier, context);
  },
});

globalThis.window = { PALERMO_DATA: { bounds: [-10_000, -10_000, 10_000, 10_000] } };
globalThis.document = { getElementById: () => null };

const { SegmentGrid2D, PointGrid2D, buildBuildingIndexIter } = await import('../../src/props/spatial-context.js');
const { distanceToSegment } = await import('../../src/math.js');

assert.equal(distanceToSegment(4, 3, 0, 0, 8, 0), 3);
assert.equal(distanceToSegment(-3, 0, 0, 0, 8, 0), 3, 'points before the segment clamp to its first endpoint');
assert.equal(distanceToSegment(2, 4, 2, 1, 2, 1), 3, 'a degenerate segment is treated as one point');

const grid = new SegmentGrid2D(24);
grid.addSegment(-100, -12, 100, -12, 'west-road');
grid.addSegment(-100, 12, 100, 12, 'east-road');

let accepted = 0;
const nearest = grid.nearest(0, -7, 20, payload => {
  accepted++;
  return payload === 'west-road';
});
assert.equal(nearest.payload, 'west-road');
assert.equal(nearest.d, 5);
assert.equal(accepted, 2, 'each indexed segment is evaluated once across overlapping cells');

assert.equal(grid.anyWithin(0, -7, 4), false);
assert.equal(grid.anyWithin(0, -7, 6), true);
assert.equal(grid.nearest(0, 7, 20)?.payload, 'east-road');

const points = new PointGrid2D(8);
points.add(-8, 0, true);
assert.equal(points.find(0, 0, 8), null, 'radius boundary remains exclusive across a negative cell edge');
assert.equal(points.find(0, 0, 8.01), true);
assert.equal(points.find(0, 0, 7.99), null);
const nearbyPoints = [];
const neighbors = new PointGrid2D(8);
neighbors.add(-8, 0, 'boundary');
neighbors.add(-7.99, 0, 'inside');
neighbors.add(0, 8, 'other-boundary');
assert.equal(neighbors.forEachWithin(0, 0, 8, (_x, _z, value) => nearbyPoints.push(value)), 1);
assert.deepEqual(nearbyPoints, ['inside'], 'radius enumeration is strict and reports each point once');

const buildings = [{
  p: [-100, -100, 100, -100, 100, 0, 0, 0, 0, 100, -100, 100],
  holes: [[-70, 30, -30, 30, -30, 70, -70, 70]],
}];
const buildingIndexIter = buildBuildingIndexIter(buildings);
const buildingIndexResult = buildingIndexIter.next();
assert.equal(buildingIndexResult.done, true);
const buildingIndex = buildingIndexResult.value;
assert.equal(buildingIndex.inB(-50, 50), false, 'courtyard holes remain unoccupied');
assert.equal(buildingIndex.inB(50, 50), false, 'concave footprint notches remain outside');
assert.equal(buildingIndex.inB(-50, 0), true);
assert.equal(buildingIndex.nearWall(50, 50, 60)?.d, 50);
assert.equal(buildingIndex.nearWall(50, 50, 60)?.d, 50, 'repeated cell queries return the same nearest wall');

console.log('props spatial context: ok');
