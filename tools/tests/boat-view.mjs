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
const {boatView} = await import('../../src/render/boat-view.js');
const camera = new THREE.PerspectiveCamera(60,1,.1,100);
const frustum = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
const g = new THREE.BoxGeometry(1,1,1);
const count = 5;
for(const key of ['iCol1','iCol2']) {
  const a = new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);
  g.setAttribute(key,a);
  for(let i=0;i<count;i++) a.setXYZ(i,i,1,key==='iCol1'?2:3);
}
const fleet = new THREE.InstancedMesh(g,new THREE.MeshLambertMaterial(),count);
function move(...xs) {
  xs.forEach((x,i)=>fleet.setMatrixAt(i,new THREE.Matrix4().makeTranslation(x,0,-10)));
  fleet.instanceMatrix.needsUpdate=true;
}
function check(ids) {
  const before = fleet.instanceMatrix.array.slice();
  const result = boatView(fleet,frustum);
  assert.deepEqual(fleet.instanceMatrix.array,before);
  assert.equal(fleet.count,count);
  if(!ids.length) return assert.equal(result,null);
  if(ids.length===count) return assert.equal(result,fleet);
  assert.equal(result.count,ids.length);
  assert.equal(result.geometry.index,g.index);
  for(const [slot,id] of ids.entries()){
    for(const key of ['iCol1','iCol2']){
      const a=result.geometry.attributes[key],b=g.attributes[key];
      assert.deepEqual(a.array.slice(slot*3,slot*3+3),b.array.slice(id*3,id*3+3));
    }
    assert.deepEqual(result.instanceMatrix.array.slice(slot*16,slot*16+16),before.slice(id*16,id*16+16));
  }
  return result;
}
move(20,1,30,4,40);
const view=check([1,3]);
const v=view.instanceMatrix.version, c=view.geometry.attributes.iCol1.version;
check([1,3]);
assert.equal(view.instanceMatrix.version,v);
move(20,2,30,3,40);
check([1,3]);
assert.equal(view.geometry.attributes.iCol1.version,c);
g.attributes.iCol1.setXYZ(1,.5,.5,.5);
g.attributes.iCol1.needsUpdate=true;
check([1,3]);
move(1,30,5,40,20); check([0,2]);
move(-1,-2,-3,-4,-5); check([0,1,2,3,4]);
move(-20,-30,-40,-50,-60); check([]);
move(20,2,30,4,40); check([1,3]);
// A hull edge touching the frustum must survive, even with its centre outside.
fleet.setMatrixAt(0,new THREE.Matrix4().makeScale(6,1,1).setPosition(8,0,-10));
fleet.instanceMatrix.needsUpdate=true;
check([0,1,3]);
let disposed=false;
view.addEventListener('dispose',()=>disposed=true);
fleet.dispose();
assert.ok(disposed);
console.log('Boat slots, colour-only changes, partial hulls, reuse and disposal passed');
