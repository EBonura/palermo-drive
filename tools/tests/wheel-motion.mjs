import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
globalThis.location={search:''};
const THREE=await import('three');
const {buildModels,withCabins,makeMaterial}=await import('../../assets/traffic/models.js');
const {buildPoliceModels}=await import('../../assets/traffic/police-models.js');
const {VEHICLE_FAMILIES,buildParametricTrafficGeometry}=await import('../../src/vehicles/parametric-vehicles.js');
const {TWO_WHEEL_MODELS}=await import('../../src/vehicles/two-wheel-builder.js');
const {buildTwoWheelTrafficGeometry}=await import('../../src/vehicles/traffic-geometry.js');
const {streetFinish}=await import('../../src/vehicles/street-finish.js');
const {viewBatches}=await import('../../src/render/view-batches.js');
const {distanceMesh,budgets}=await import('../../src/vehicles/detail.js');
const {bindWheelPool,drivenWheels,steeringAngle,wheelbase,wheelMaterials}=await import('../../src/vehicles/wheel-motion.js');
const fleet={...withCabins(buildModels),...withCabins(buildPoliceModels)};
for(const f of Object.values(VEHICLE_FAMILIES)) if(f.traffic)
  fleet[f.id]=buildParametricTrafficGeometry(f.id,{lodLevel:1,shell:true});
for(const m of Object.values(TWO_WHEEL_MODELS)) if(m.traffic)
  fleet[m.id]=buildTwoWheelTrafficGeometry(m.id);

let count=0;
for(const [id,base] of Object.entries(fleet)){
  if(base.attributes.hitch)continue;
  count++;
  const high=streetFinish(id,base,VEHICLE_FAMILIES[id]);
  const expected=id.startsWith('ape')?3:TWO_WHEEL_MODELS[id]||/^(vespa|bummularu|monopattino)/.test(id)?2:4;
  for(const g of new Set([base,high])){
    const a=g.attributes.wheelPivot, axes=new Set();
    assert.equal(a.count,g.attributes.position.count,id);
    assert.ok(wheelbase(g)>.5,id);
    for(let i=0;i<a.count;i++){
      if(a.getX(i)<=0)continue;
      const mode=a.getZ(i);
      assert.equal(a.getY(i)>0,mode>0,id);
      if(mode===2)continue;
      axes.add([a.getX(i),a.getY(i),a.getW(i)].join(','));
    }
    assert.equal(axes.size,expected,id);
  }
  for(const [tier,budget] of budgets.entries()){
    const g=distanceMesh(tier>=2?base:high,budget);
    assert.ok(g.attributes.wheelPivot.array.every(Number.isFinite),id+' tier '+tier);
  }
}

assert.equal(steeringAngle(0,1,2),0);
assert.equal(steeringAngle(5,.7,2),-steeringAngle(-5,.7,2));
assert.ok(steeringAngle(5,.7,2)>0);
const mat=makeMaterial(), shared=wheelMaterials(mat);
const model=streetFinish('panda',fleet.panda);
const mesh=new THREE.InstancedMesh(model,mat,3);
bindWheelPool(mesh,shared,wheelbase(model));
mesh.receiveShadow=true;
const a=mesh.geometry.attributes.wheelMotion;
for(let i=0;i<3;i++){
  mesh.setMatrixAt(i,new THREE.Matrix4().makeTranslation(i*10,0,0));
  mesh.setColorAt(i,new THREE.Color(i/3,0,0));
  a.setXY(i,i*3,i-1);
}
const batches=viewBatches((bounds,k)=>bounds[k]>5 && bounds[k]<15);
const flat=[];
assert.ok(batches.add(mesh));
batches.flush(flat);
assert.equal(flat[0].count,2);
assert.deepEqual([...flat[0].geometry.attributes.wheelMotion.array.slice(0,4)],[0,-1,6,1]);
assert.deepEqual([...a.array],[0,-1,3,0,6,1]);
assert.ok(!model.attributes.wheelMotion);
// Compacted traffic has independent paint, steering and transform streams.
const packed=flat[0], streams=[packed.instanceMatrix,packed.instanceColor,packed.geometry.attributes.wheelMotion];
function update(expected){
  const before=streams.map(v=>v.version);
  flat.length=0;
  assert.ok(batches.add(mesh));
  batches.flush(flat);
  assert.equal(flat[0],packed);
  assert.deepEqual(streams.map((v,i)=>v.version-before[i]),expected);
}
update([0,0,0]);
a.setXY(2,12,.25); a.needsUpdate=true;
update([0,0,1]);
assert.equal(streams[2].getX(1),12);
mesh.instanceColor.setXYZ(2,0,0,1); mesh.instanceColor.needsUpdate=true;
update([0,1,0]);
assert.equal(streams[1].getZ(1),1);
mesh.instanceMatrix.needsUpdate=true;
update([1,0,0]);
mesh.setMatrixAt(1,new THREE.Matrix4().makeTranslation(20,0,0));
mesh.setMatrixAt(2,new THREE.Matrix4().makeTranslation(10,0,0));
mesh.instanceMatrix.needsUpdate=true;
update([1,1,1]);
assert.equal(streams[2].getX(1),3);
assert.equal(streams[1].getZ(1),0);
const own=new THREE.InstancedMesh(model,mat,1);
mat.onBeforeCompile.dnwash=true;
const driver=drivenWheels(own);
assert.equal(own.material.onBeforeCompile.dnwash,true);
assert.equal(wheelMaterials(mat).paint.onBeforeCompile.dnwash,true);
assert.ok(!own.customDepthMaterial.onBeforeCompile.dnwash);
driver.pose.set(6,.15);
assert.notEqual(own.material,mat);
assert.ok(own.customDepthMaterial);
driver.dispose();
console.log(count+' moving models, axle coverage, LOD, steering and view compaction OK');

// Keep a continuous scooter silhouette as it crosses into the small
// screen tiers. Two independent axle pivots survive at every distance.
const {scooterLevel,buildParkedModels}=await import('../../assets/traffic/models.js');
const parked=streetFinish('vespa',buildParkedModels(false).scooter);
for(const [tier,budget] of budgets.entries()){
  const g=tier>=3?scooterLevel(tier):distanceMesh(parked,budget);
  const {position:p,wheelPivot:w,tint}=g.attributes;
  assert.ok((g.index||p).count/3<=budget);
  assert.ok(Math.abs(wheelbase(g)-1.2)<.001);
  assert.equal(tint.count,p.count);
  const bins=new Set();
  for(let i=0;i<p.count;i++) {
    if(w.getX(i)>0)bins.add(w.getY(i).toFixed(2));
  }
  assert.deepEqual(bins,new Set(['-0.58','0.62']));
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y<.05 && g.boundingBox.max.y>1);
  // No gap between the shield and rear body when seen side-on.
  for(let z=-.45;z<.48;z+=.025){
    let filled=false;
    for(let k=0;k<(g.index||p).count;k+=3){
      const v=[0,1,2].map(j=>p.getZ(g.index?g.index.getX(k+j):k+j));
      if(Math.min(...v)<=z&&Math.max(...v)>=z){filled=true;break;}
    }
    assert.ok(filled,'scooter tier '+tier+' has gap at '+z);
  }
}
