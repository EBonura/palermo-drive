import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === 'three' ? three.href : specifier, context);
  },
});
globalThis.location = { search: '' };
const { buildModels, buildParkedModels } = await import('../../assets/traffic/models.js');
const { buildPoliceModels, LIGHTBARS } = await import('../../assets/traffic/police-models.js');

const hash = data => createHash('sha256').update(data).digest('hex');
function snapshot(models) {
  return Object.fromEntries(Object.entries(models).map(([name, geometry]) => {
    geometry.computeBoundingBox();
    const buffers = Object.fromEntries(Object.entries(geometry.attributes).map(([key, { array, itemSize }]) => [
      key, [itemSize, hash(Buffer.from(array.buffer, array.byteOffset, array.byteLength))],
    ]));
    return [name, { bounds: geometry.boundingBox, buffers }];
  }));
}

// Captured before extraction using the same traffic, parked and police entry points.
const fingerprint = hash(JSON.stringify({
  traffic: snapshot(buildModels()),
  parked: snapshot(buildParkedModels()),
  police: snapshot(buildPoliceModels()),
  LIGHTBARS,
}));
assert.equal(fingerprint, '5dc3a960a898205482fb26391d37650bba3b8e6912f0d27019a7a5c2d4e751b6');
console.log('Traffic, parked and police geometry, bounds and lightbar anchors match the baseline.');
