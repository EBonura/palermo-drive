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
const { markFurniture, shadowPropCell } = await import('../../src/props/prop-cell.js');
const { viewBatches } = await import('../../src/render/view-batches.js');
const g = new THREE.BoxGeometry(), m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
function cell(signal) {
  const o = new THREE.InstancedMesh(g, m, 2);
  o.receiveShadow = o.castShadow = true;
  for (let i=0;i<2;i++) {
    o.setMatrixAt(i,new THREE.Matrix4().makeTranslation(i ? -12 : 12,0,-5));
    o.setColorAt(i,new THREE.Color(1,1,1));
  }
  o.computeBoundingSphere();
  markFurniture(o,true,signal);
  return o;
}

const camera = new THREE.OrthographicCamera(-2,2,2,-2,.1,20);
const light = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
const props = cell(false);
assert.ok(light.intersectsObject(props));
assert.equal(props.intersectsFrustum(light),false);
props.setMatrixAt(1,new THREE.Matrix4().makeTranslation(0,0,-5));
assert.ok(props.intersectsFrustum(light));
props.position.set(-12,0,0);
props.updateMatrixWorld();
assert.ok(props.intersectsFrustum(light));

const cells = [cell(true),cell(true),cell(true)];
const batch = viewBatches(() => assert.fail('signal geometry cannot be culled per lens'));
function frame() {
  const draws=[];
  for (const o of cells) {
    assert.ok(o.intersectsFrustum(light));
    assert.ok(batch.add(o));
  }
  batch.flush(draws);
  assert.equal(draws.length,1);
  assert.equal(draws[0].count,6);
  return draws[0];
}
const first = frame();
first.instanceMatrix.clearUpdateRanges();
first.instanceColor.clearUpdateRanges();
const matrixVersion = first.instanceMatrix.version;
cells[1].setColorAt(0,new THREE.Color(.5,0,0));
cells[1].instanceColor.needsUpdate = true;
frame();
assert.equal(first.instanceMatrix.version, matrixVersion);
assert.deepEqual(first.instanceColor.updateRanges,[{start:6,count:6}]);
const colorVersion = first.instanceColor.version;
cells[2].setMatrixAt(1,new THREE.Matrix4().makeTranslation(1,2,-4));
cells[2].instanceMatrix.needsUpdate = true;
assert.equal(frame(),first);
assert.equal(first.instanceColor.version, colorVersion);
assert.deepEqual(first.instanceMatrix.updateRanges,[{start:64,count:32}]);
assert.equal(first.instanceColor.getX(2),.5);
assert.equal(first.instanceMatrix.array[16*5+12],1);
assert.equal(cells[0].instanceColor.getX(0),1);
cells.reverse();
frame();
assert.equal(first.instanceMatrix.array[16+12],1);
assert.deepEqual(first.instanceColor.updateRanges,[{start:0,count:18}]);
cells.reverse();
cells[0].material = m.clone();
assert.equal(batch.add(cells[0]),false);
const trees = cell(false);
trees.setMatrixAt(0,new THREE.Matrix4().makeTranslation(2.95,0,-5));
assert.equal(trees.intersectsFrustum(light),false);
trees.userData.viewTree = true;
assert.ok(trees.intersectsFrustum(light));

// Large partially clipped shadow cells retain current transforms and colours.
const large = cell(false);
large.geometry = new THREE.SphereGeometry(1, 32, 16);
assert.equal(shadowPropCell(large,light),null);
large.setColorAt(1,new THREE.Color(.5,0,0));
large.setMatrixAt(1,new THREE.Matrix4().makeTranslation(1,0,-4));
const clipped = shadowPropCell(large,light);
assert.equal(clipped.count,1);
assert.equal(clipped.instanceMatrix.array[12],1);
assert.equal(clipped.instanceColor.getX(0),.5);
assert.equal(large.count,2);
assert.equal(large.instanceMatrix.array[12],12);
large.setMatrixAt(0,new THREE.Matrix4().makeTranslation(-1,0,-5));
assert.equal(shadowPropCell(large,light),large);
large.setMatrixAt(1,new THREE.Matrix4().makeTranslation(12,0,-4));
assert.equal(shadowPropCell(large,light),clipped);
assert.equal(clipped.instanceMatrix.array[12],-1);
assert.equal(clipped.instanceColor.getX(0),1);
let disposed = false;
clipped.addEventListener('dispose',()=>{disposed=true;});
large.dispose();
assert.ok(disposed);
console.log('Prop draw tests passed');
