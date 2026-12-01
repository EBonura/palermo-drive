import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { compileAssets } from '../build/assets.mjs';
import { validatePublicTrafficBodies, validateSpecialTrafficModels, validateTrafficCarBodies } from '../../assets/traffic/car-body-schema.js';

const { code } = compileAssets(fileURLToPath(new URL('../..', import.meta.url)));
const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
const compiled = new URL('../../src/engine/assets/compiled.js', import.meta.url);
registerHooks({
  resolve(id, context, next) { return next(id === 'three' ? three.href : id, context); },
  load(url, context, next) {
    // Verify authored JSON without regenerating the shared artifact on disk.
    return url === compiled.href ? { format: 'module', source: code, shortCircuit: true } : next(url, context);
  },
});
globalThis.location = { search: '' };
const THREE = await import(three.href);
const { entries } = await import(compiled.href);
const { buildModels, buildParkedModels, buildPoliceModels, busGlassGeometry, LIGHTBARS } = await import('../../assets/traffic/models.js');

function invalid(id, validate, mutate, expected) {
  const definition = structuredClone(entries.find(entry => entry.definition.id === id).definition);
  mutate(definition);
  assert.throws(() => validate(definition, (field, error) => assert.fail(`${field}: ${error}`)), expected);
}
invalid('traffic-car-bodies', validateTrafficCarBodies, d => { d.models.smart.doors = 3; }, /models\.smart\.doors/);
invalid('traffic-car-bodies', validateTrafficCarBodies, d => { d.hatchTrim.hubSlots.offset = 0; }, /hatchTrim\.hubSlots/);
invalid('public-traffic-bodies', validatePublicTrafficBodies, d => { d.busDetails.glass[0].vertices[2] = [...d.busDetails.glass[0].vertices[1]]; }, /planar convex quad/);
invalid('public-traffic-bodies', validatePublicTrafficBodies, d => { d.busDetails.occupants.driver.at.push(0); }, /occupants\.driver\.at/);
invalid('public-traffic-bodies', validatePublicTrafficBodies, d => { d.busDetails.plate.pitch[0] = 1; }, /glyphs do not fit/);
invalid('special-traffic-models', validateSpecialTrafficModels, d => { d.sedanKit.parts[0].bounds[0] = -1; }, /sedanKit\.parts\.0/);
invalid('special-traffic-models', validateSpecialTrafficModels, d => { d.sedanKit.lightbar.halfWidth = 0; }, /sedanKit\.lightbar/);

const moving = buildModels(), parked = buildParkedModels(), special = buildPoliceModels();
const glass = busGlassGeometry(), material = new THREE.MeshBasicMaterial();
const near = (a, b) => Math.abs(a - b) < 1e-6;
const close = (actual, expected) => assert.ok(actual.every((v, i) => near(v, expected[i])), `${actual} != ${expected}`);
const hit = (geometry, from, direction) => new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...direction))
  .intersectObject(new THREE.Mesh(geometry, material))[0];
const colorAt = (g, i) => new THREE.Color().fromBufferAttribute(g.attributes.color, i).getHexString();
function surface(g, from, direction, color, tint = 0) {
  const h = hit(g, from, direction);
  assert.ok(h, `missing surface from ${from}`);
  assert.equal(colorAt(g, h.face.a), color, `surface from ${from}`);
  assert.equal(g.attributes.tint.getX(h.face.a), tint);
}
function bounds(g, min, max) {
  g.computeBoundingBox();
  close(g.boundingBox.min.toArray(), min);
  close(g.boundingBox.max.toArray(), max);
}

for (const [name, x, y, low, z] of [['panda', 0.94, 1.55, 0.022074936, 1.865], ['punto', 0.965, 1.48, 0.022836139, 2.07],
  ['smart', 0.9, 1.55, 0.020552525, 1.385]]) {
  for (const g of [moving[name], parked[name]]) bounds(g, [-x, low, -z], [x, y, z]);
}
assert.equal(glass.attributes.position.count, 72);
for (const value of glass.attributes.tint.array) assert.equal(value, 0);
for (const [name, body] of Object.entries({ bus: moving.bus, teamBus: special.teamBus })) {
  bounds(body, [-1.5, 0.02447174, -5.981], [1.5, 3.4, 5.981]);
  for (const [from, direction] of [[[-3, 2.1, 4.64], [1, 0, 0]], [[-3, 2.1, -0.22], [1, 0, 0]],
    [[-3, 2.1, -5.0], [1, 0, 0]], [[3, 1.8, -2], [-1, 0, 0]],
    [[0.65, 1.9, 8], [0, 0, -1]], [[0, 1.9, -8], [0, 0, 1]]]) {
    const window = hit(glass, from, direction), opaque = hit(body, from, direction);
    assert.ok(window && (!opaque || opaque.distance - window.distance > 0.03), `${name}: separate glass at ${from}`);
  }
  surface(body, [0.65, 1.9, 8], [0, 0, -1], 'c79a74'); // driver
  for (const [s, z, shirt] of [[-1, -2.3, '9a1b1b'], [1, -2.75, 'd9d4c6'], [-1, 1.7, '4a6f8c'], [1, 3.05, '6a5a45']]) {
    surface(body, [0, 1.6, z], [s, 0, 0], shirt);
  }
  surface(body, [0, 1.65, -1.63], [1, 0, 0], '37445f'); // seat back
  surface(body, [0, 1.8, 0.95], [1, 0, 0], 'd8b04a'); // rail
  surface(body, [-3, 1.8, 4.41], [1, 0, 0], '222326'); // front door frame
  for (const z of [4.64, 5.06]) assert.ok(hit(body, [-3, 1.9, z], [1, 0, 0]), `${name}: boarding arrow`);
  for (const z of [-0.22, 0.37, -5.0, -4.45]) assert.ok(hit(body, [-3, 1.82, z], [1, 0, 0]), `${name}: no-entry symbol`);
  const { position } = body.attributes;
  for (const z of [-3.4, 3.7]) for (const s of [-1, 1]) {
    const tyre = [];
    for (let i = 0; i < position.count; i++) {
      if (position.getX(i) * s > 0 && Math.abs(position.getZ(i) - z) < 0.51 && colorAt(body, i) === '151517') {
        tyre.push(new THREE.Vector3().fromBufferAttribute(position, i));
      }
    }
    assert.ok(tyre.length >= 108);
    const box = new THREE.Box3().setFromPoints(tyre);
    close(box.min.toArray(), [s < 0 ? -1.26 : 0.96, 0.02447174, z - 0.5]);
    close(box.max.toArray(), [s < 0 ? -0.96 : 1.26, 0.97552826, z + 0.5]);
    close(hit(body, [s * 3, 0.5, z], [-s, 0, 0]).point.toArray(), [s * 1.288, 0.5, z]); // hub cap
    surface(body, [s * 3, 0.7, z], [-s, 0, 0], '222326'); // outer hub slots
  }
  assert.equal(body.attributes.wheelPivot.itemSize, 4);
  assert.ok(body.attributes.wheelPivot.array.some((value, i) => i % 4 === 2 && value === 1));
  console.log(`${name}: ${position.count / 3} opaque triangles + ${glass.attributes.position.count / 3} glass triangles`);
}
surface(moving.bus, [3, 0.6, 1], [-1, 0, 0], 'ffffff', 1);
surface(special.teamBus, [3, 0.6, 1], [-1, 0, 0], '141214');

assert.deepEqual(Object.keys(special), ['polizia', 'carab', 'apePol', 'monopattino', 'teamBus']);
assert.deepEqual(Object.keys(LIGHTBARS), ['polizia', 'carab', 'apePol']);
assert.deepEqual(LIGHTBARS.polizia, LIGHTBARS.carab);
close([LIGHTBARS.polizia.x, LIGHTBARS.polizia.y, LIGHTBARS.polizia.z], [0.32, 1.62, 0]);
for (const [name, livery] of [['polizia', '1b3f94'], ['carab', 'b3202a']]) {
  const g = special[name];
  bounds(g, [-1.01, 0.02359734, -2.29], [1.01, 1.6, 2.29]);
  for (const s of [-1, 1]) {
    surface(g, [s * 2, 0.67, -0.45], [-s, 0, 0], livery);
    surface(g, [s * 2, 0.83, 0.28], [-s, 0, 0], '222326');
    surface(g, [s * 0.12, 0.866, 3], [0, 0, -1], '2f62ff');
    surface(g, [s * 0.58, 0.395, -3], [0, 0, 1], '9a1b1b');
  }
  surface(g, [0, 2, 1.2], [0, -1, 0], livery);
  surface(g, [0.35, 2, 1.2], [0, -1, 0], 'ffffff', 1);
  surface(g, [0, 2, -0.567], [0, -1, 0], '222326');
  console.log(`${name}: ${g.attributes.position.count / 3} triangles`);
}
console.log('Traffic authoring schema, silhouettes, bus glass/interior/wheels and sedan kit passed.');
