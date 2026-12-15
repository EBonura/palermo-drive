import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { VARIANTS } from '../../assets/peds/sprites.js';
import { registerHooks } from 'node:module';

const atlas=JSON.parse(readFileSync(new URL('../../assets/peds/lpc/index.json',import.meta.url)));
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
  spawnWriter(variant) {
    const options = VARIANTS.filter(v=>v.id===variant);
    assert.ok(options.length && options.every(v=>v.sit),variant+' must have seated poses');
    if (live.size === capacity) return -1;
    assert.equal(atlas.writers[variant].length,5);
    live.add(++serial);
    return serial;
  },
  remove(id) { assert.ok(live.delete(id)); }
};
const club = createNewbookclub({scene,car,game,pedestrians,groundAt:()=>3,
  addMarker(...args) { markers.add(args); return args; },
  dropMarker(m) { assert.ok(markers.delete(m)); }
});
const markers = new Set();
assert.deepEqual([club.x,club.z],[776,156]);
Object.assign(car,{x:329.1,z:-247});
club.update(.1);
assert.equal(scene.children.length,0);
car.x = club.x;
car.z = club.z;
club.update(.1);
assert.equal(live.size,0); // the scripted crowd pool ran out halfway
assert.equal(markers.size,0);
capacity = 17;
club.update(2.1);
assert.equal(live.size,4);
for (let i=0;i<5;i++) club.update(.02);
assert.equal(live.size,15);
assert.deepEqual([...markers],[[776,156,'#eecc55',7.5,undefined,'newbookclub']]);
const [mesh] = scene.children;
assert.ok(mesh.geometry.drawRange.count < mesh.geometry.index.count);
capacity = 20;
club.update(2.1);
club.update(.02);
assert.equal(live.size,20);
assert.equal(mesh.geometry.drawRange.count,mesh.geometry.index.count);
const {position,uv} = mesh.geometry.attributes;
assert.equal(uv.count,position.count);
for(let i=0;i<uv.count;i++) {
  for(const n of [uv.getX(i),uv.getY(i)])assert.ok(n>=0 && n<=1);
}
assert.ok(mesh.geometry.index.count / 3 < 60);
assert.ok(mesh.geometry.index.array.every(i=>i<position.count));
const initial = position.array.slice();
club.update(.1);
assert.deepEqual(position.array,initial);
assert.equal(position.version,0);
const writes=position.version;
car.x+=25;
club.update(.1);
assert.equal(position.version,writes);
car.x-=25;
assert.ok(position.array.every(Number.isFinite));
car.x += 66;
club.update(.1);
assert.equal(live.size,20);
car.x += 10;
club.update(.1);
assert.equal(live.size,0);
assert.equal(mesh.visible,false);
assert.equal(markers.size,0);
car.x = club.x;
for (const hour of [3.99,4,8,18.99,19,20,22,13]) {
  game.time.hour = hour;
  for (let i=0;i<5;i++) club.update(.04);
  assert.equal(live.size,hour>=4 && hour<19 ? 20 : 0);
  assert.equal(mesh.visible,live.size>0);
  assert.equal(markers.size,live.size>=15 ? 1 : 0);
  assert.equal(scene.children.length,1);
}
console.log('Newbookclub lifecycle, capacity rollback and static props OK');
