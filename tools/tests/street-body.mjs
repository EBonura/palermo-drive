import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({ resolve(s,c,next) {
  return s === 'three' ? { url, shortCircuit:true } : next(s,c);
}});
globalThis.location = { search:'' };
const { buildModels, buildParkedModels, withCabins } = await import('../../assets/traffic/models.js');
const { buildPoliceModels } = await import('../../assets/traffic/police-models.js');
const { VEHICLE_FAMILIES, buildParametricTrafficGeometry } = await import('../../src/vehicles/parametric-vehicles.js');
const { streetFinish } = await import('../../src/vehicles/street-finish.js');
const { triangles, budgets, distanceMesh } = await import('../../src/vehicles/detail.js');
let count=0, max=0;
function check(id,base) {
  const g=streetFinish(id,base,VEHICLE_FAMILIES[id]);
  if (g===base) return;
  const n=triangles(g);
  assert.ok(n<=budgets[0],id+' exceeds foreground budget: '+n);
  assert.equal(g.userData.seats,base.userData.seats);
  assert.equal(streetFinish(id,base,VEHICLE_FAMILIES[id]),g);
  for(const [key,attr] of Object.entries(g.attributes)){
    assert.equal(attr.count,3*n,id+' '+key);
    assert.ok(attr.array.every(Number.isFinite),id+' '+key);
  }
  assert.ok(triangles(distanceMesh(g,budgets[1]))<=budgets[1],id);
  count++;
  max=Math.max(max,n);
}
for(const build of [buildModels,buildPoliceModels,buildParkedModels]){
  for(const [id,g] of Object.entries(build())) check(id,g);
  if(build!==buildParkedModels) for(const [id,g] of Object.entries(withCabins(build))) check(id,g);
}
for(const id of Object.keys(VEHICLE_FAMILIES)) for(const occupants of [true,false])
  check(id,buildParametricTrafficGeometry(id,{shell:true,lodLevel:1,occupants}));
assert.ok(count>=35);
console.log({count,max});
