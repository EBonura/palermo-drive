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
const { createNewbookclub } = await import('../../src/streetlife/newbookclub.js');
const ctx = new Proxy({}, {get: () => () => {}});
globalThis.document = {createElement: () => ({getContext: () => ctx})};
globalThis.Path2D = class {};
const game = {time: {hour: 13}}, car = {x:0,z:0}, scene = new THREE.Scene();
const live = new Set();
let serial = 0, capacity = 3;
const pedestrians = {
  spawnWriter() {
    if (live.size === capacity) return -1;
    live.add(++serial);
    return serial;
  },
  remove(id) { assert.ok(live.delete(id)); }
};
const club = createNewbookclub({scene,car,game,pedestrians,groundAt:()=>3});
assert.deepEqual([club.x,club.z],[776,156]);
Object.assign(car,{x:329.1,z:-247});
club.update(.1);
assert.equal(scene.children.length,0);
car.x = club.x;
car.z = club.z;
club.update(.1);
assert.equal(live.size,0); // the scripted crowd pool ran out halfway
capacity = 17;
club.update(2.1);
assert.equal(live.size,4);
for (let i=0;i<5;i++) club.update(.02);
assert.equal(live.size,15);
const [mesh] = scene.children;
assert.ok(mesh.geometry.drawRange.count < mesh.geometry.index.count);
capacity = 20;
club.update(2.1);
club.update(.02);
assert.equal(live.size,20);
assert.equal(mesh.geometry.drawRange.count,mesh.geometry.index.count);
const {position,uv} = mesh.geometry.attributes;
assert.equal(uv.count,position.count);
assert.ok(uv.array.every(x=>x>=0 && x<=1));
const initial = position.array.slice();
club.update(.1);
assert.notDeepEqual(position.array,initial);
assert.ok(position.array.every(Number.isFinite));
car.x += 66;
club.update(.1);
assert.equal(live.size,20);
car.x += 10;
club.update(.1);
assert.equal(live.size,0);
assert.equal(mesh.visible,false);
car.x = club.x;
for (const hour of [3.99,4,8,18.99,19,20,22,13]) {
  game.time.hour = hour;
  for (let i=0;i<5;i++) club.update(.04);
  assert.equal(live.size,hour>=4 && hour<19 ? 20 : 0);
  assert.equal(mesh.visible,live.size>0);
  assert.equal(scene.children.length,1);
}
console.log('Newbookclub lifecycle, capacity rollback and animated geometry OK');
