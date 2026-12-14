// Bundle with esbuild as for tools/bench/view-batches.mjs.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { fadeStep, settleFade } from '../../src/render/lodfade.js';

const base = new THREE.MeshStandardMaterial();
const a = new THREE.Mesh(undefined, base), b = new THREE.Mesh(undefined, base);
const original = a.onBeforeRender;
const custom = b.onBeforeRender = () => {};
function step(mesh, want, dt, expected) {
  const state = fadeStep(mesh, want, dt, 1);
  mesh.visible = state !== 0;
  assert.equal(state, expected);
  assert.equal(mesh.material === base, state < 2);
  assert.equal(mesh.onBeforeRender === (mesh === a ? original : custom), state < 2);
}
step(a, false, 0, 0);
step(a, true, 0.25, 2);
step(b, true, 0.5, 2);
assert.equal(a.material, b.material);
assert.equal(a.onBeforeRender, b.onBeforeRender);
const sh = { uniforms: {} };
a.material.onBeforeCompile(sh);
for (const m of [a,b,a]) {
  m.onBeforeRender(null, null, null, null, m.material);
  assert.equal(sh.uniforms.uFadeA.value, m.userData.fa);
}
step(a, false, 0.1, 3);
step(a, true, 0.1, 2);
step(a, true, 1, 1);
step(a, true, 0, 1);
step(a, false, 0.1, 3);
step(a, false, 1, 0);
step(b, false, 0.1, 3);
settleFade(b);
assert.equal(b.onBeforeRender, custom);
assert.equal(b.material, base);
assert.equal(b.userData.fs, 1);
step(b, false, 0.1, 3);
b.visible = false;
settleFade(b);
assert.equal(b.onBeforeRender, custom);
assert.equal(b.userData.fs, 0);
console.log('Fade reversal, shared uniforms, normal completion and forced settling pass.');
