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
capacity = 6;
club.update(2.1);
assert.equal(live.size,6);
const [mesh] = scene.children;
const {position,uv} = mesh.geometry.attributes;
assert.equal(uv.count,position.count);
assert.ok(uv.array.every(x=>x>=0 && x<=1));
const initial = position.array.slice();
club.update(.1);
assert.notDeepEqual(position.array,initial);
assert.ok(position.array.every(Number.isFinite));
car.x += 66;
club.update(.1);
assert.equal(live.size,6);
car.x += 10;
club.update(.1);
assert.equal(live.size,0);
assert.equal(mesh.visible,false);
car.x = club.x;
for (const hour of [3.99,4,8,18.99,19,20,22,13]) {
  game.time.hour = hour;
  club.update(.2);
  assert.equal(live.size,hour>=4 && hour<19 ? 6 : 0);
  assert.equal(mesh.visible,live.size>0);
  assert.equal(scene.children.length,1);
}
console.log('Newbookclub lifecycle, capacity rollback and animated geometry OK');
