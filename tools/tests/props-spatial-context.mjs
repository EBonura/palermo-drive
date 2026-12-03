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

const { SegmentGrid2D } = await import('../../src/props/spatial-context.js');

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

console.log('props spatial context: ok');
