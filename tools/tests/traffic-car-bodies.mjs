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
const { buildModels, buildParkedModels, busSignGeometry, apePick, carrettoModel, carrettoDecalGeometry, buildPoliceModels, makePoliceDecal, LIGHTBARS } =
  await import('../../assets/traffic/models.js');
const THREE = await import(three.href);

const hash = data => createHash('sha256').update(data).digest('hex');
const attributes = geometry => Object.fromEntries(Object.entries(geometry.attributes).map(([key, { array, itemSize }]) => [
  key, [itemSize, hash(new Uint8Array(array.buffer, array.byteOffset, array.byteLength))],
]));
function snapshot(models) {
  return Object.fromEntries(Object.entries(models).map(([name, geometry]) => {
    geometry.computeBoundingBox();
    return [name, { bounds: geometry.boundingBox, buffers: attributes(geometry) }];
  }));
}

// The original pre-extraction fingerprint was 5dc3a960a898205482fb26391d37650bba3b8e6912f0d27019a7a5c2d4e751b6.
// This snapshot includes the intentional exterior detail changes; bounds and visible
// surfaces are checked separately by traffic-civil-details and public-traffic-exterior.
const fingerprint = hash(JSON.stringify({
  traffic: snapshot(buildModels()),
  parked: snapshot(buildParkedModels()),
  police: snapshot(buildPoliceModels()),
  LIGHTBARS,
}));
assert.equal(fingerprint, '70deef27684fd094317fa4cdce79f2abd210660759ee1d55a184e9e6b0e55d6c');
const busSigns = busSignGeometry();
// The front and both sides retain their UV orientation and instance shader inputs.
assert.equal(hash(JSON.stringify(attributes(busSigns))), 'dc62435efcf8ecd7138dfdddfa3c651e7e024571103e0b9d604f0612130e8b77');
busSigns.dispose();
// The standing cart shares the traffic geometry, and the painted boards keep their UVs and normals.
for (const [geometry, expected] of [
  [carrettoModel(), '81ff93cd21406ccc529bb573852dbd7d3583bd41c6f2e2bfd4327018f82a4f4c'],
  [carrettoDecalGeometry(), '037aec41f8c83bd8400d5335cc421804cc011b83cbc421fd63bd911f72c8115a'],
  [apePick('tarp').geometry(), 'dcb4b5e026cd8c977bbf19121e942586da61bcd3737e7264f21d8eddae58687d'],
]) {
  assert.equal(hash(JSON.stringify(attributes(geometry))), expected);
  geometry.dispose();
}

const commands = [];
const context = new Proxy({}, {
  set(_, name, value) { commands.push([name, value]); return true; },
  get(_, name) { return (...args) => commands.push([name, ...args]); },
});
const canvas = { getContext: type => { commands.push(['context', type]); return context; } };
globalThis.document = { createElement: name => { commands.push(['element', name]); return canvas; } };
const model = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial(), 12);
const decal = makePoliceDecal(model, 12);
const { count, frustumCulled, material: { roughness, side, map: { colorSpace } } } = decal;
const decalFingerprint = hash(JSON.stringify({
  attributes: attributes(decal.geometry), count, frustumCulled, roughness, side, colorSpace,
  sharesMatrix: decal.instanceMatrix === model.instanceMatrix, commands, canvasSize: [canvas.width, canvas.height],
}));
// Captured before moving the decal profile to the special traffic catalog.
assert.equal(decalFingerprint, 'ad61bb917cffbf9f7273a9e79112e201d9984a35510475e5f20586fcd911936b');
console.log('Traffic and parked geometry match the updated snapshot; destination displays, police lightbars and decal drawing commands retain their baseline.');
