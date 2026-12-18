// node tools/tests/coastal-pin.mjs
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGuide} from '../../src/guide/route-guide.js';

globalThis.document = {baseURI: new URL('../../',import.meta.url).href};
let load;
globalThis.fetch = url => new Promise(resolve => {load = () => resolve(new Response(readFileSync(url)));});
const car = {x:-1070,z:-3950,vx:10,vz:-5,th:2,flying:false};
const mapRoute = [];
const g = createGuide({car,mapRoute,pin:true,graph:()=>({
  plan:()=>null,tileLoaded:()=>false,path:()=>({pts:[car.x,car.z,-1404.7,-4500],len:743})
})});
g.to(-2500,-9300);
assert.equal(g.state().kind,'toward');
assert.equal(mapRoute.tail.z,-9300);
load();
await new Promise(setImmediate);
g.update(.05);
assert.equal(g.state().kind,'nav');
for (const [x,z] of [[-2500,-9300],[-2500,-9100],[-2600,-9200],[-2400,-9150],[-2450,-9060],[-2500,-9000]]) {
  Object.assign(car,{x:-1070,z:-3950,flying:true});
  g.to(x,z);
  assert.ok(g.direct());
  car.flying=false;
  g.update(.05);
  assert.equal(g.state().kind,'nav');
  const pts=g.route().slice(), n=pts.length;
  const gap=Math.hypot(pts[n-2]-x,pts[n-1]-z);
  console.log(x,z,Math.round(g.state().len),'m on roads,',Math.round(gap),'m final approach');
  assert.ok(g.state().len>5000 && gap<450);
  assert.equal(!!mapRoute.tail,gap>2);
  // Drive each road segment through the old dead end, without teleporting.
  for(let i=2;i<n;i+=2){
    const dx=pts[i]-pts[i-2],dz=pts[i+1]-pts[i-1];
    const steps=Math.ceil(Math.hypot(dx,dz)/2);
    for(let j=1;j<=steps;j++){
      car.x=pts[i-2]+dx*j/steps;car.z=pts[i-1]+dz*j/steps;
      car.vx=dx*10/steps;car.vz=dz*10/steps;
      g.update(.1);
      assert.ok(g.has() && Number.isFinite(g.left(x,z)));
      if(Math.hypot(car.x-x,car.z-z)>500)assert.ok(!g.direct() && g.left(x,z)>400);
    }
  }
  if(gap>2){
    assert.ok(g.direct());
    assert.equal(g.left(x,z),gap);
    assert.deepEqual(mapRoute.at(-1),[x,z]);
    assert.equal(mapRoute.tail,null);
  }
  g.off();
}
