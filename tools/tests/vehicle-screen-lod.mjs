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
const { vehicleTier, budgets } = await import('../../src/vehicles/detail.js');
const { viewBatches } = await import('../../src/render/view-batches.js');
const camera = new THREE.PerspectiveCamera(90, 2, .1, 400);
const select = (z, previous, x = 0) => vehicleTier(previous,4,x,0,-z,camera);
assert.equal(select(.1,5),0);
assert.equal(select(300,0),5);
assert.equal(select(12,5,18),0);
for (const aspect of [.5,1,2.4]) {
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  assert.equal(select(20),1);
}
camera.zoom = 2;
camera.updateProjectionMatrix();
assert.equal(select(20),0);
camera.zoom = 1;
camera.updateProjectionMatrix();
// No chatter when crossing a boundary, exactly five switches each way.
for (const sign of [1,-1]) {
  let tier = sign > 0 ? 0 : 5, changes = 0;
  for (let i=0; i<=3000; i++) {
    const z = (sign > 0 ? i : 3000-i) / 10;
    const next = select(z*(1+.03*Math.sin(i)),tier);
    if (next !== tier) changes++;
    tier = next;
  }
  assert.equal(changes,5);
}
const levels = budgets.map(()=>new THREE.BoxGeometry(2,2,4));
const mat = new THREE.MeshBasicMaterial();
const car = new THREE.InstancedMesh(levels[0],mat,3);
car.receiveShadow = true;
Object.assign(car.userData,{streetNear:levels[0],streetLevels:levels,streetSpan:4,viewVehicle:true,viewMaterial:mat});
for (const [i,z] of [4,80,20].entries()) {
  const scale = i === 2 ? 2 : 1;
  car.setMatrixAt(i,new THREE.Matrix4().makeScale(scale,scale,scale).setPosition(i,0,-z));
  car.setColorAt(i,new THREE.Color(i/3,0,0));
}
const original = car.instanceMatrix.array.slice();
let hideFirst = false;
const batches = viewBatches((_,i)=>hideFirst && !i);
function draw(z) {
  camera.position.z = z;
  camera.updateMatrixWorld();
  const out = [];
  assert.ok(batches.add(car));
  batches.flush(out,false,camera);
  const hits = [];
  for (const o of out) for (let i=0;i<o.count;i++) {
    const id = o.instanceMatrix.array[16*i+12];
    assert.ok(Math.abs(o.instanceColor.getX(i)-id/3)<.001);
    if (!id) hits.push(levels.indexOf(o.geometry));
  }
  return hits.sort();
}
assert.deepEqual(draw(0),[0]);
assert.deepEqual([...car.userData.detailSlots],[0,3,0]);
hideFirst = true;
assert.deepEqual(draw(0),[]);
hideFirst = false;
assert.deepEqual(draw(14),[1]);
assert.deepEqual(draw(0),[0,1]);
assert.deepEqual(draw(14),[0,1]);
assert.deepEqual(draw(240),[5]);
assert.deepEqual(draw(0),[0]);
assert.deepEqual(car.instanceMatrix.array,original);
console.log('Screen-space vehicle tiers and compacted transitions OK');

const { streetCellTier, instanceTier } = await import('../../src/vehicles/detail.js');
{
  const cell = new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),16);
  const u = cell.userData, a = cell.instanceMatrix.array;
  for (const eye of [camera,new THREE.OrthographicCamera(-25,25,25,-25,.1,500)]) {
    for (let n=0;n<5000;n++) {
      if (!(n%50)) {
        for (let j=0;j<16;j++) {
          const scale = .2 + .08*j;
          cell.setMatrixAt(j,new THREE.Matrix4().makeScale(scale,scale*.8,scale*1.3)
            .setPosition(j*4,n%10,-(n%173)-j*12));
        }
        cell.instanceMatrix.needsUpdate = true;
      }
      eye.rotation.y = Math.sin(n*.03);
      eye.updateMatrixWorld();
      cell.count=n%17;
      u.cellTier=n%7;
      u.streetSpan=1+Math.floor(n/200)*.2;
      let expected=budgets.length-1;
      for (let j=0;j<cell.count;j++) expected=Math.min(expected,instanceTier(u.cellTier,u.streetSpan,a,j*16,eye));
      assert.equal(streetCellTier(cell,eye),expected);
    }
  }
}
