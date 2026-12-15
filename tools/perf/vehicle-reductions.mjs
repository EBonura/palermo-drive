// node tools/perf/vehicle-reductions.mjs [path to earlier detail.mjs]
// Exclude source model creation and cloning. Compare raw attributes and
// index order before timing seven alternating cold-cache fleet builds.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
globalThis.location={search:''};
const {buildModels,withCabins}=await import('../../assets/traffic/models.js');
const {buildPoliceModels}=await import('../../assets/traffic/police-models.js');
const {VEHICLE_FAMILIES,buildParametricTrafficGeometry}=await import('../../src/vehicles/parametric-vehicles.js');
const {TWO_WHEEL_MODELS}=await import('../../src/vehicles/two-wheel-builder.js');
const {buildTwoWheelTrafficGeometry}=await import('../../src/vehicles/traffic-geometry.js');
const {streetFinish}=await import('../../src/vehicles/street-finish.js');
const {distanceMesh,budgets}=await import('../../src/vehicles/detail.js');
const fleet={...withCabins(buildModels),...withCabins(buildPoliceModels)};
for(const f of Object.values(VEHICLE_FAMILIES)) if(f.traffic)
  fleet[f.id]=buildParametricTrafficGeometry(f.id,{lodLevel:1,shell:true});
for(const m of Object.values(TWO_WHEEL_MODELS)) if(m.traffic)
  fleet[m.id]=buildTwoWheelTrafficGeometry(m.id);

import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
const reference=process.argv[2] && (await import(pathToFileURL(process.argv[2]))).distanceMesh;
const models=Object.entries(fleet).filter(([,g])=>!g.attributes.hitch)
  .map(([id,g])=>[id,streetFinish(id,g,VEHICLE_FAMILIES[id]),g]);
function check(reduce){
  const hash=createHash('sha256');
  for(const [id,high,base] of models){
    for(const [tier,budget] of budgets.entries()){
      const m=reduce(tier>=2?base:high,budget);
      hash.update(id+':'+tier);
      for(const a of Object.values(m.attributes))hash.update(a.array);
      if(m.index)hash.update(m.index.array);
    }
  }
  return hash.digest('hex');
}
function run(reduce){
  const copies=models.map(([,high,base])=>[high.clone(),base.clone()]);
  const start=performance.now();
  for(const [high,base] of copies)
    for(let i=0;i<budgets.length;i++)reduce(i>=2?base:high,budgets[i]);
  const elapsed=performance.now()-start;
  for(const pair of copies)for(const g of pair)g.dispose();
  return elapsed;
}
const hash=check(distanceMesh);
if(reference)assert.equal(hash,check(reference));
console.log({models:models.length,tiers:budgets.length,hash});
const runs=new Map([['current',distanceMesh],...(reference?[['reference',reference]]:[])]);
const samples={};
for(let i=0;i<7;i++){
  const order=[...runs];
  if(i%2)order.reverse();
  for(const [name,fn] of order)(samples[name]??=[]).push(run(fn));
}
for(const [name,t] of Object.entries(samples))console.log(name,'median ms',t.sort((a,b)=>a-b)[3].toFixed(2));
