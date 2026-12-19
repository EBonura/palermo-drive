// node tools/tests/building-index.mjs [--all]
// A clearance query must agree with the exact wall test, even across cell
// boundaries or when a polygon occurs in multiple grid buckets.
import { makeIndex, supportsAwning } from '../../src/props/building-index.js';
import { hasGarden, gardenPlant } from '../../src/props/garden-plants.js';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
const pairs = flat => Array.from({length:flat.length/2},(_,i)=>[flat[i*2],flat[i*2+1]]);
function inside(poly,x,z){
  let hit = false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j];
    if((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
const sample=makeIndex([{p:[-2,-2,68,-2,68,66,-2,66],holes:[[10,10,10,20,20,20,20,10]]}],pairs,inside);
const backing=[{id:'shop',h:5}],skip=new Set();
const canMount=z=>supportsAwning(sample,backing,skip,sample.nearWall(70,z,3));
assert.ok(canMount(32));
assert.ok(!canMount(65));
skip.add('shop');
assert.ok(!canMount(32));
skip.clear();
backing[0].r=10;backing[0].g=8;
assert.ok(!canMount(32));
assert.ok(sample.inB(33,32) && !sample.inB(15,15));
assert.equal(sample.wallWithin(70,32,2),false);
assert.equal(sample.nearHome(70,32,3),false);
sample.bl[0].garden=true;
assert.equal(sample.nearHome(70,32,3),true);
assert.equal(sample.nearHome(70,32,2),false);
assert.deepEqual(sample.nearWall(70,32,3),{d:2,px:68,pz:32,nx:1,nz:-0});
assert.ok(hasGarden({h:7},-4780,-9279,165));
for(const b of [{h:14},{h:7,t:'warehouse'},{h:8,am:'school'},{h:2}])
  assert.ok(!hasGarden(b,-4780,-9279,165));
assert.ok(!hasGarden({h:7},0,0,165));
let planted=0;
for(let i=0;i<100;i++)for(const edge of [true,false]){
  gardenPlant((kind,x,z,s)=>{
    assert.ok(!kind.includes('cane') && s<=.6);
    planted++;
  },edge,1,2,i/100,.5,.8);
}
assert.equal(planted,126);
const all=process.argv.includes('--all');
const names=all?readdirSync('world/tiles').filter(f=>f.endsWith('.json')):
  ['-10_-19','-9_-20','-5_-18','-2_-5','6_4','7_7','0_0'].map(t=>t+'.json');
let calls=0,gardens=0;
for(const file of names){
  const {buildings}=JSON.parse(readFileSync('world/tiles/'+file));
  const idx=makeIndex(buildings,pairs,inside);
  for(let i=0;i<idx.bl.length;i++){
    const b=idx.bl[i],src=buildings[i];
    const area=Math.abs(b.outer.reduce((a,[x,z],k,p)=>{
      const [u,v]=p[(k+1)%p.length];return a+x*v-z*u;
    },0)/2);
    b.garden=hasGarden(src,(b.x0+b.x1)/2,(b.z0+b.z1)/2,area);
    if(b.garden)gardens++;
  }
  const homes=makeIndex(buildings.filter((_,i)=>idx.bl[i].garden),pairs,inside);
  for(const b of idx.bl)for(const d of [.3,1.7,6,11,13]){
    const x=b.x0-d*.4,z=(b.z0+b.z1)/2;
    const expected=idx.nearWall(x,z,d);
    assert.equal(idx.wallWithin(x,z,d),Boolean(expected));
    assert.equal(idx.nearHome(x,z,d),Boolean(homes.nearWall(x,z,d)));
    calls++;
  }
}
console.log({tiles:names.length,gardens,calls});
