import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  return next(specifier === 'three' ? three.href : specifier, context);
} });
globalThis.location = { search: '' };
const THREE = await import(three.href);
const models = await import('../../assets/traffic/models.js');
const bodies = { ...models.buildModels(), ...models.buildPoliceModels() };
const glass = models.busGlassGeometry();
const opaque = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });
const hit = (geometry, from, direction) => new THREE.Raycaster(new THREE.Vector3(...from), new THREE.Vector3(...direction))
  .intersectObject(new THREE.Mesh(geometry, opaque));
for (const name of ['bus', 'teamBus']) {
  const body = bodies[name];
  body.computeBoundingBox();
  assert.ok(Math.abs(body.boundingBox.max.z - 5.981) < 0.00001);
  assert.ok(Math.abs(body.boundingBox.min.z + 5.981) < 0.00001);
  for (const [from, direction] of [[[-3, 2.1, 4.64], [1, 0, 0]], [[-3, 2.1, -0.22], [1, 0, 0]],
    [[-3, 2.1, -5.0], [1, 0, 0]], [[-3, 1.8, -2.3], [1, 0, 0]],
    [[3, 1.8, -2], [-1, 0, 0]], [[0.65, 1.9, 8], [0, 0, -1]]]) {
    const g = hit(glass, from, direction)[0], b = hit(body, from, direction)[0];
    assert.ok(g, `${name}: missing glass at ${from}`);
    assert.ok(!b || b.distance - g.distance > 0.03,
      `${name}: opaque overlap at ${from}: glass=${g.distance}, body=${b?.distance}`);
    if (from[0] === 0.65) assert.ok(b && b.distance - g.distance < 1.2, `${name}: driver visible through windshield`);
  }
  const frame = hit(body, [-3, 1.8, 4.41], [1, 0, 0])[0];
  assert.ok(frame && frame.distance < 1.75, `${name}: front door frame`);
  for (const z of [4.64, 5.06]) assert.ok(hit(body, [-3, 1.9, z], [1, 0, 0])[0], `${name}: boarding arrow at ${z}`);
  for (const z of [-0.22, 0.37, -5.0, -4.45]) assert.ok(hit(body, [-3, 1.82, z], [1, 0, 0])[0], `${name}: no-entry symbol at ${z}`);
  console.log(name, 'opaque triangles', body.attributes.position.count / 3);
}
assert.equal(glass.attributes.position.count / 3, 24);
console.log('glass triangles', glass.attributes.position.count / 3, 'openings and driver verified');
