import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'three') return { url: threeUrl.href, shortCircuit: true };
  return next(specifier, context);
} });
const THREE = await import(threeUrl.href);
const { createParkedTwoWheelers } = await import('../../src/vehicles/parked-two-wheelers.js');

const scene = new THREE.Scene();
const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
im.setColorAt(0, new THREE.Color('#a14a36'));
const source = { x: 10, x0: 10, y0: 2, z: 20, z0: 20, rot: 1, i: 0, im, st: 0 };
let live = true, shown = true;
const parked = {
  nearbyScooters(x, z, r, out) { out.length = 0; if (live && Math.hypot(source.x - x, source.z - z) < r) out.push(source); return out.length; },
  showScooter(item, visible) { shown = visible; return true; },
  takeScooter(item) { if (!live) return false; live = false; return true; },
};
const system = createParkedTwoWheelers(scene, parked);
system.update(10, 20);
assert.equal(scene.children.length, 1);
assert.equal(shown, false);
const found = [];
assert.equal(system.near(10, 20, 2, found), 1);
const firstModel = found[0].modelId, firstColor = found[0].options.frameColor;
system.update(100, 100);
assert.equal(scene.children.length, 0);
assert.equal(shown, true);
system.update(10, 20);
system.near(10, 20, 2, found);
assert.equal(found[0].modelId, firstModel);
assert.equal(found[0].options.frameColor, firstColor);
const taken = system.take(found[0]);
assert.equal(taken.modelId, firstModel);
assert.equal(taken.pose.y, 2);
assert.equal(scene.children.length, 0);
system.update(10, 20);
assert.equal(system.near(10, 20, 2, found), 0);
system.dispose();
im.geometry.dispose(); im.material.dispose(); im.dispose();
console.log('Parked two-wheeler visual lifecycle and identity checks passed.');
