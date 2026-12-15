// node tools/tests/canopies.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href;
registerHooks({ resolve(s, c, next) { return s === 'three' ? {url, shortCircuit:true} : next(s, c); } });
globalThis.document = { getElementById: () => null };
globalThis.window = { PALERMO_DATA:{ bounds:[-10000,-10000,10000,10000] } };
const T = await import('three');
const { hooks } = await import('../../src/core/core.js');
const { buildCanopies } = await import('../../src/buildings/canopies.js');
hooks.ground = () => 0;
for (const ring of [
  [[0,0], [16,0], [16,9], [0,9]],
  [[0,0], [16,0], [16,5], [6,5], [6,12], [0,12]],
]) {
  for (const path of [ring, ring.toReversed()]) {
    const mesh = buildCanopies([{id:'shed', p:[...path, path[0]].flat()}], []);
    const { index, attributes:{position, normal} } = mesh.geometry;
    const point = i => new T.Vector3().fromBufferAttribute(position, index.getX(i));
    for (let i = 0; i < index.count; i += 3) {
      const face = T.Triangle.getNormal(point(i), point(i+1), point(i+2), new T.Vector3());
      assert.ok(face.dot(new T.Vector3().fromBufferAttribute(normal, index.getX(i))) > .999);
    }
    const hit = (y, dy) => new T.Raycaster(new T.Vector3(3,y,2),new T.Vector3(0,dy,0)).intersectObject(mesh)[0];
    assert.ok(Math.abs(hit(10,-1).point.y-5.4) < 1e-4);
    assert.ok(Math.abs(hit(1,1).point.y-5) < 1e-4);
    assert.ok(index.array.byteLength + position.count*36 < index.count*36);
  }
}
console.log('Both mapped windings, concave roof, soffit and pillar normals passed');
