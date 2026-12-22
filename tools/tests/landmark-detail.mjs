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

// The boulders of a rock armour are built near and let go further off, and come out the same however the building was cut up.
globalThis.window ??= { PALERMO_DATA: { bounds: [-1000, -1000, 1000, 1000] } }; globalThis.location ??= { search: '' }; globalThis.document ??= { getElementById: () => null };
const { armour } = await import('../../src/landmarks/riprap.js');
const { slice } = await import('../../src/core/slice.js');
const run = steps => { let s; do { slice.t0 = performance.now(); s = steps.next(); } while (!s.done); return s.value; };
const [, , near] = run(armour({
  line: { length: 200, at: (s, d) => [s, -d], dir: () => [0, 0, 1, 0] }, from: 0, to: 200, seed: 5,
  mine: () => true, ground: () => 0, inner: () => 8, outer: () => -2, crest: () => 2,
}));
assert.equal(near.length, 3);
const whole = near.map(p => run(p.build()));
for (const [i, p] of near.entries()) {
  assert.equal(whole[i].index.count, p.count);
  const box = new THREE.Box3().setFromBufferAttribute(whole[i].attributes.position);
  assert(box.equals(p.packedGeometry.boundingBox));
}
const root = new THREE.Group(), rocks = near.map(p => {
  const m = new THREE.Mesh(p.packedGeometry);
  m.visible = false; m.userData = { lmDet: true, lmDist: p.near, lazy: p };
  root.add(m); return m;
});
lod.replacePart(tile, null, root);
const go = (x, n) => { for (let i = 0; i < n; i++) { lod.step(tiles, 1/60, x, 0); for (const m of rocks) assert(!m.visible || m.geometry.index.count > 0); } };
const built = () => rocks.map(m => m.geometry !== m.userData.lazy.packedGeometry);
go(-400, 5); assert.deepEqual(built(), [false, false, false]);
go(-90, 2000); assert.deepEqual(built(), [true, false, false]); assert.equal(rocks[0].visible, true);
for (const k of ['position', 'uv', 'normal', 'color']) assert.deepEqual(rocks[0].geometry.attributes[k].array, whole[0].attributes[k].array);
go(100, 4000); assert.deepEqual(built(), [true, true, true]);
go(-400, 5); assert.deepEqual(built(), [false, false, false]);
console.log('Landmark streaming, replacement, distance, hysteresis and near boulders passed');
