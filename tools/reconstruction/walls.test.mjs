import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {addExtraWalls} from '../../src/walls/wall-looks-sud.js';

function edgeDistance(x,z,ring) {
  let best=Infinity,inside=false;
  for(let j=ring.length-2,i=0;i<ring.length;j=i,i+=2){
    const ax=ring[j],az=ring[j+1],dx=ring[i]-ax,dz=ring[i+1]-az;
    if((az>z)!==(ring[i+1]>z) && x<ax+(z-az)*dx/dz)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));
    best=Math.min(best,Math.hypot(ax+t*dx-x,az+t*dz-z));
  }
  return inside?0:best;
}

test('Falsomiele garden walls stay outside road and buildings and only load once',()=>{
  const walls=addExtraWalls([],200208);
  assert.deepEqual(walls,addExtraWalls([],'0_8'));
  assert.equal(walls.length,2);
  assert(!addExtraWalls([],'-1_8').some(w=>w.p[0]>0));
  const tile=JSON.parse(fs.readFileSync(new URL('../../world/tiles/0_8.json',import.meta.url)));
  const rings=[...tile.streets.asphalt.map(a=>a[0]),...tile.buildings.map(b=>b.p)];
  for(const {p,look} of walls)for(let i=2;i<p.length;i+=2){
    const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],steps=Math.ceil(Math.hypot(dx,dz)*5);
    for(let j=0;j<=steps;j++){
      const x=p[i-2]+dx*j/steps,z=p[i-1]+dz*j/steps;
      assert(rings.every(r=>edgeDistance(x,z,r)>look.th/2+.15),'clearance at '+x+','+z);
    }
  }
});
