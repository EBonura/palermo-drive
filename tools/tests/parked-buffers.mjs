import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
globalThis.location={search:''};
globalThis.document={getElementById:()=>null};
globalThis.window={PALERMO_DATA:{bounds:[-10,-10,10,10],heights:{}}};
const {buildParkedModels,scooterLevel}=await import('../../assets/traffic/models.js');
const {streetFinish}=await import('../../src/vehicles/street-finish.js');
const {weldModel}=await import('../../src/core/core.js');
const {compactParked}=await import('../../src/props/parked-buffers.js');
const {distanceMesh,budgets}=await import('../../src/vehicles/detail.js');
function bytes(g){
  return Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index?.array.byteLength||0);
}
let before=0,after=0,checked=0;
for (const [name,source] of Object.entries(buildParkedModels(false))) {
  const scooter=name==='scooter';
  const full=distanceMesh(streetFinish(scooter?'vespa':name,source),budgets[0]);
  if(scooter)full.deleteAttribute('wheelPivot');
  weldModel(full);
  const packed=compactParked(full.clone());
  const seen=new Set();
  for(const [i,limit] of budgets.entries()){
    const original=scooter && i>=3 ? weldModel(scooterLevel(i).clone().deleteAttribute('wheelPivot')) : distanceMesh(full,limit);
    const changed=scooter && i>=3 ? compactParked(original.clone()) : distanceMesh(packed,limit);
    assert.deepEqual(changed.index?.array,original.index?.array);
    assert.ok(!changed.attributes.wheelPivot && !changed.attributes.panelSlot);
    for(const [key,a] of Object.entries(original.attributes)){
      if(key==='wheelPivot'||key==='panelSlot')continue;
      const b=changed.attributes[key];
      assert.equal(a.count,b.count);
      for(let v=0;v<a.count;v++) for(let j=0;j<a.itemSize;j++){
        const delta=Math.abs(a.getComponent(v,j)-b.getComponent(v,j));
        assert.ok(delta<=(key==='normal'||key==='color'?0.000016:0));
      }
    }
    if(!seen.has(original)){before+=bytes(original);after+=bytes(changed);seen.add(original)}
    checked++;
  }
}
assert.ok(after<before*.8);
console.log({checked,before,after});
