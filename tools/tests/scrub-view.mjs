// node tools/tests/scrub-view.mjs
// Keep all plants whose bounding sphere intersects the camera. Rotate,
// roll and pitch through cache changes while checking order and upload size.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c)}});
const T = await import(url);
const {createScrubView} = await import('../../src/render/scrub-view.js');
const material = new T.MeshBasicMaterial();
function cell(n) {
  const g = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1,1);
  for (const key of ['position','normal','uv']) g.setAttribute(key,quad.attributes[key]);
  g.setIndex(quad.index);
  const a = new T.InstancedBufferAttribute(new Float32Array(n*4),4);
  const b = new T.InstancedBufferAttribute(new Uint8Array(n*4),4);
  g.setAttribute('plant',a); g.setAttribute('plantTint',b);
  g.instanceCount = n;
  const box = g.boundingBox = new T.Box3(), p = new T.Vector3();
  for (let i=0;i<n;i++){
    const x = -3750 + (i * 41 % 1250) / 10;
    const z = -9375 + (i * 293 % 1247) / 10;
    const h = .45 + (i%23)/6, r = h * 1.12;
    a.setXYZW(i,x,i%5,z,h);
    b.setXYZW(i,i&255,i>>8,80,i%18);
    box.expandByPoint(p.set(x-r,i%5,z-r)); box.expandByPoint(p.set(x+r,i%5+h,z+r));
  }
  g.boundingSphere = box.getBoundingSphere(new T.Sphere());
  const mesh = new T.Mesh(g,material);
  mesh.name = 'prop_spr';
  mesh.userData.fbase = material;
  return mesh;
}
const frustum = new T.Frustum(), camera = new T.PerspectiveCamera(50,2,.1,500);
const box = new T.Box3(), clip = new T.Matrix4(), sphere = new T.Sphere();
const view = createScrubView((a,i)=>{
  box.min.set(a[i],a[i+5],a[i+1]); box.max.set(a[i+2],a[i+4],a[i+3]);
  return !frustum.intersectsBox(box.expandByScalar(.5));
});
const src = cell(1760), n = src.geometry.instanceCount;
const {plant,plantTint} = src.geometry.attributes;
const pos = plant.array.slice(), tint = plantTint.array.slice();
let compact = 0, full = 0, empty = 0, checked = 0, emitted = 0;
for(let frame=0;frame<240;frame++){
  const yaw = frame * Math.PI / 30;
  camera.position.set(-3710, 10 + Math.floor(frame/60)*16, -9320);
  camera.rotation.set(-Math.floor(frame/60)*.48,yaw,.3*Math.cos(yaw),'YXZ');
  camera.updateMatrixWorld(true);
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  view.begin();
  const mesh = view.select(src);
  const count = mesh?.geometry.instanceCount ?? 0;
  emitted += count;
  let last = -1;
  const drawn = new Set();
  for(let i=0;i<count;i++){
    const b = mesh.geometry.attributes.plantTint, a = mesh.geometry.attributes.plant;
    const id = b.getX(i) + b.getY(i)*256;
    assert.ok(id>last && id<n);
    last = id;
    drawn.add(id);
    for(let k=0;k<4;k++){
      assert.equal(a.array[4*i+k],pos[4*id+k]);
      assert.equal(b.array[4*i+k],tint[4*id+k]);
    }
  }
  for(let i=0;i<n;i++){
    sphere.center.fromBufferAttribute(plant,i);
    sphere.radius = plant.getW(i)*1.12;
    if (frustum.intersectsSphere(sphere)){
      assert.ok(drawn.has(i));
      checked++;
    }
  }
  if (mesh===src) full++;
  else if (!mesh) empty++;
  else {
    compact++;
    assert.ok(count<=n/2);
    const a=mesh.geometry.attributes.plant, version=a.version;
    view.begin();
    assert.equal(view.select(src),mesh);
    assert.equal(a.version,version);
  }
}
assert.ok(compact && full && checked && emitted < n*240);
camera.position.set(-3750, 8, -9900);
camera.rotation.set(0,0,0);
camera.updateMatrixWorld(true);
frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
view.begin();
assert.equal(view.select(src),null);
assert.deepEqual(plant.array,pos); assert.deepEqual(plantTint.array,tint);
src.material=material.clone();
view.begin();
assert.equal(view.select(src),src);
src.material=material;
src.matrixWorld.makeTranslation(100,0,0);
assert.equal(view.select(src),src);
src.geometry.dispose();
assert.equal(view.bytes,0);

// Worst-case residency. At most one 2048-slot upload in this frame.
// Subsequent cells draw intact if the frame or persistent limit is reached.
const limited = createScrubView((a,i)=>a[i] > -3725);
const cells = Array.from({length:20},()=>cell(4096));
limited.begin();
const first = limited.select(cells[0]);
assert.ok(first && first !== cells[0]);
assert.equal(first.geometry.attributes.plant.count,2048);
assert.equal(first.geometry.attributes.plant.updateRanges[0].count,first.geometry.instanceCount * 4);
assert.equal(first.geometry.attributes.plantTint.updateRanges[0].count,first.geometry.instanceCount * 4);
assert.equal(limited.select(cells[1]),cells[1]);
for(const m of cells){ limited.begin(); limited.select(m); }
assert.ok(limited.bytes <= 512*1024);
limited.begin();
assert.equal(limited.select(cells.at(-1)),cells.at(-1));
for(const m of cells)m.geometry.dispose();
assert.equal(limited.bytes,0);
console.log({compact,full,empty,checked,emitted});
