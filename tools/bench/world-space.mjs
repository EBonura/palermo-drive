// Exercise the production build transform against the installed Three version.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Frustum, Matrix4, Sphere } from '../build/node_modules/three/build/three.module.js';
import { worldSpaceCulling } from '../build/draw-cache.mjs';

const stock = readFileSync(new URL('../build/node_modules/three/build/three.core.js', import.meta.url), 'utf8');
const patched = worldSpaceCulling(stock);
assert.ok(patched !== stock);
function method(type, signature) {
  const pos = patched.indexOf(signature, patched.indexOf('class ' + type + ' {'));
  assert.ok(pos >= 0);
  const code = patched.slice(pos, patched.indexOf('\n\t}', pos) + 3);
  const temp = code.match(/_sphere\$\d+/)?.[0] || 'unused';
  return new Function(temp, 'return ({' + code + '})')(new Sphere())[signature.split('(')[0]];
}
const equals = method('Matrix4', 'equals( matrix )');
const intersects = method('Frustum', 'intersectsObject( object )');
const matrixWorld = new Matrix4(), other = new Matrix4();
for (let i = 0; i < 16; i++) {
  for (const k of [0, -0, 1, -1, 1e-14, NaN]) {
    other.identity().elements[i] = k;
    assert.equal(equals.call(matrixWorld, other), matrixWorld.equals(other));
  }
}
const frustum = new Frustum().setFromProjectionMatrix(new Matrix4().makePerspective(-1,1,1,-1,1,150));
for (let i = 0; i < 20000; i++) {
  const sphere = new Sphere();
  sphere.center.set(i%151-75, i%43-21, 5-i%180);
  sphere.radius = i%17;
  matrixWorld.identity();
  if (i%3 === 1) matrixWorld.makeRotationY(i).setPosition(i%40,0,-15);
  if (i%3 === 2) matrixWorld.makeScale(2,0.5,-1);
  const owner = { boundingSphere: null, computeBoundingSphere() { this.boundingSphere = sphere; } };
  const obj = i%2 ? owner : { geometry: owner };
  obj.matrixWorld = matrixWorld;
  obj.matrixAutoUpdate = !!(i%5 === 0);
  const actual = intersects.call(frustum, obj);
  assert.equal(owner.boundingSphere, sphere);
  assert.equal(actual, frustum.intersectsObject(obj));
}
console.log('All 16 entries and 20,000 lazy object and geometry sphere tests matched Three.');
