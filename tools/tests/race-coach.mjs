import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({ resolve(s,c,next) {
  return s === 'three' ? { url, shortCircuit:true } : next(s,c);
}});
globalThis.location = {search:''};
const {buildModels,raceCoachModel,withCabins}=await import('../../assets/traffic/models.js');
const {streetFinish}=await import('../../src/vehicles/street-finish.js');
const {budgets,distanceMesh}=await import('../../src/vehicles/detail.js');
const fleet=buildModels(), reference=fleet.carrozza;
const source=withCabins(buildModels).carrozza;
const traffic=distanceMesh(streetFinish('carrozza',source),budgets[0]);
const coach=raceCoachModel();
function bytes(g) {
  return [...Object.values(g.attributes),g.index].reduce((sum,a)=>sum+(a?.array.byteLength||0),0);
}
assert.deepEqual(Object.keys(traffic.attributes),Object.keys(reference.attributes));
for(const [key,a] of Object.entries(traffic.attributes)) assert.deepEqual(a.array,reference.attributes[key].array,key);
assert.deepEqual(traffic.index?.array,reference.index?.array);
assert.deepEqual(Object.keys(coach.attributes),Object.keys(reference.attributes));
for(const [key,a] of Object.entries(coach.attributes)) assert.deepEqual(a.array,reference.attributes[key].array,key);
assert.deepEqual(coach.index?.array,reference.index?.array);
assert.ok((coach.index?.count||coach.attributes.position.count)/3<=3000);
console.log('Retained geometry bytes', [...new Set(Object.values(fleet))].reduce((s,g)=>s+bytes(g),0),bytes(coach));
if(process.argv.includes('--bench')){
  const times=[[],[]];
  for(let i=0;i<24;i++)for(const j of [i%2,1-i%2]){
    const start=performance.now(),built=j?raceCoachModel():buildModels();
    if(i>=4)times[j].push(performance.now()-start);
    if(j)built.dispose();else for(const g of new Set(Object.values(built)))g.dispose();
  }
  console.log('Median build ms',times.map(t=>t.sort((a,b)=>a-b)[10]));
}
