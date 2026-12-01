import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileAssets } from '../build/assets.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const { code } = compileAssets(root);
const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
const compiled = new URL('../../src/engine/assets/compiled.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(three.href, context);
    if (specifier.endsWith('/engine/assets/compiled.js') && context.parentURL?.includes('exterior=updated')) {
      return next(`${compiled.href}?exterior=updated`, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === `${compiled.href}?exterior=updated`) return { format: 'module', source: code, shortCircuit: true };
    return next(url, context);
  },
});
globalThis.location = { search: '' };
const THREE = await import(three.href);
const updated = await import('../../assets/traffic/models.js?exterior=updated');
const after = { ...updated.buildModels(), ...updated.buildPoliceModels() };

function checkBounds(geometry, min, max, name) {
  geometry.computeBoundingBox();
  for (const [actual, expected] of [[geometry.boundingBox.min.toArray(), min], [geometry.boundingBox.max.toArray(), max]]) {
    actual.forEach((value, index) => assert.ok(Math.abs(value - expected[index]) < 0.00001, `${name} bounds`));
  }
}
for (const [name, x, y0, y1, z, previousVertices] of [
  ['bus', 1.5, 0.02447174, 3.4, 5.981, 2268],
  ['teamBus', 1.5, 0.02447174, 3.4, 5.981, 2700],
  ['van', 1.04, 0.02435855, 1.92, 2.265, 1284],
  ['taxi', 1.01, 0.02359734, 1.63, 2.29, 1572],
]) {
  const geometry = after[name];
  checkBounds(geometry, [-x, y0, -z], [x, y1, z], name);
  const expectedAttributes = name === 'bus' || name === 'teamBus'
    ? ['color', 'normal', 'position', 'tint', 'wheelPivot'] : ['color', 'normal', 'position', 'tint'];
  assert.deepEqual(Object.keys(geometry.attributes).sort(), expectedAttributes);
  assert.ok(geometry.attributes.position.count > previousVertices, `${name} exterior detail`);
}
const hash = data => createHash('sha256').update(data).digest('hex');
const attributes = geometry => Object.fromEntries(Object.entries(geometry.attributes).map(([key, { array, itemSize }]) => [
  key, [itemSize, hash(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))],
]));
assert.equal(hash(JSON.stringify(attributes(updated.busSignGeometry()))), 'dc62435efcf8ecd7138dfdddfa3c651e7e024571103e0b9d604f0612130e8b77');

const material = new THREE.MeshBasicMaterial();
function surfaceColor(geometry, origin, direction) {
  const mesh = new THREE.Mesh(geometry, material);
  const hit = new THREE.Raycaster(new THREE.Vector3(...origin), new THREE.Vector3(...direction)).intersectObject(mesh)[0];
  assert.ok(hit, `missing surface at ${origin}`);
  const colors = geometry.attributes.color;
  return new THREE.Color(colors.getX(hit.face.a), colors.getY(hit.face.a), colors.getZ(hit.face.a)).getHexString();
}
assert.equal(surfaceColor(after.bus, [-3, 1.8, 4.41], [1, 0, 0]), '222326', 'front door frame');
for (const z of [4.64, 5.06]) assert.equal(surfaceColor(after.bus, [-3, 1.9, z], [1, 0, 0]), 'f1eedd', 'boarding arrow');
for (const z of [-0.22, 0.37, -5.0, -4.45]) assert.equal(surfaceColor(after.bus, [-3, 1.82, z], [1, 0, 0]), 'd52b32', 'no-entry marking');
assert.equal(surfaceColor(after.teamBus, [-3, 1.8, 4.41], [1, 0, 0]), '222326', 'team bus inherits door frame');
assert.equal(surfaceColor(after.van, [2, 1.78, -1.5], [-1, 0, 0]), '222326', 'van cargo panel edge');
assert.equal(surfaceColor(after.taxi, [2, 0.79, 0.3], [-1, 0, 0]), '222326', 'taxi door handle');
assert.equal(surfaceColor(after.bus, [3, 0.5, -3.4], [-1, 0, 0]), '222326', 'bus wheel hub cap');
assert.equal(surfaceColor(after.bus, [1, 1.09, 7], [0, 0, -1]), 'f1eedd', 'bus front marker lamp');
assert.equal(surfaceColor(after.van, [2, 0.32, -1.3], [-1, 0, 0]), '222326', 'van wheel hub cap');

const parkedAfter = updated.buildParkedModels().van;
checkBounds(parkedAfter, [-1.04, 0.02435855, -2.265], [1.04, 1.92, 2.265], 'parked van');
assert.ok(parkedAfter.attributes.position.count > 1020);
assert.equal(surfaceColor(parkedAfter, [-2, 0.32, -1.3], [1, 0, 0]), '222326', 'parked van wheel hub cap');
console.log('Public traffic exterior geometry, visible details, bounds, signs and shared variants passed.');
