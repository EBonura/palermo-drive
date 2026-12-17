import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') {
      return { url: threeUrl.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const THREE = await import(threeUrl.href);
const { createLmLod } = await import('../../src/landmarks/lmc-lod.js');
function makeRoot() {
  const root = new THREE.Group(), detail = new THREE.Mesh(new THREE.BoxGeometry(2, 3, 2));
  detail.userData.lmDet = true;
  root.add(detail);
  return root;
}
const visits = [];
const lod = createLmLod({
  fadeStep(mesh, want) {
    visits.push(mesh);
    return mesh.userData.fs = Number(want);
  },
});
const tile = { parts: { bldFull: makeRoot() }, lod: 2 };
const tiles = new Map([[1, tile]]);
const a = makeRoot(), b = makeRoot();
function step(x, z, expected) {
  visits.length = 0;
  lod.step(tiles, 1/60, x, z);
  assert.deepEqual(visits.map(m=>m.id), expected.map(r=>r.children[0].id));
}
lod.replacePart(tile, null, a);
step(151, 0, [tile.parts.bldFull, a]);
assert.equal(a.children[0].visible, false);
tile.fade = true;
step(150, 0, [a]);
assert.equal(a.children[0].visible, true);
step(165, 0, [a]);
assert.equal(a.children[0].visible, true);
step(166, 0, [a]);
assert.equal(a.children[0].visible, false);
lod.replacePart(tile, a, b);
for (let i = 0; i < 2000; i++) {
  const x = 187 * Math.sin(i/90), z = 160 * Math.cos(i/33);
  const radius = b.children[0].userData.fs ? 165 : 150;
  const want = Math.hypot(Math.max(0,Math.abs(x)-1), Math.max(0,Math.abs(z)-1)) < radius;
  step(x, z, [b]);
  assert.equal(b.children[0].visible, want);
}
lod.replacePart(tile, b, null);
step(0, 0, []);
console.log('Landmark streaming, replacement, distance and hysteresis passed');
