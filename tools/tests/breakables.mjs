import assert from 'node:assert/strict';
import {breakable, edge, strike, tickBreakables, detach, settle} from '../../src/walls/breakables.js';
import {clearsVehicle} from '../../src/walls/clearance.js';

function fixture(kind) {
  const f=breakable(kind, 12, 1.6);
  f.x=f.z=0;
  const s=edge(f,-1,0,1,0,2.52);
  const attr={
    array:new Float32Array([-1,14,0, 1,14,0, 3,14,0]),
    setXYZ(i,x,y,z){this.array.set([x,y,z],3*i)},
    addUpdateRange(offset,count){assert.deepEqual([offset,count],[0,6])}
  };
  const geometry={attributes:{position:attr}, partIndex:new Uint16Array([0,1,0,1,2]), index:{array:new Uint16Array([2,1,0,1,0])}};
  f.ranges.push({geometry,start:0,count:kind==='cabin'?4:2,indexed:kind==='cabin'});
  return {f,s,attr};
}

for(const kind of ['cabin','works']){
  const {f,s,attr}=fixture(kind);
  assert(clearsVehicle(s,0,0,14.56));
  assert(!clearsVehicle(s,0,0,14.52));
  const car={vx:9,vz:3,vf:3,th:0};
  strike(f,car,0,-1,3);
  assert(car.vz>2.7 && car.vz<3);
  assert.deepEqual(s.o,[-1,0,1,0]);
  assert(s.every(x=>x===1e7));
  tickBreakables(.1);
  assert(attr.array[1]<14 && attr.array[1]>12.5);
  tickBreakables(.3);
  assert(attr.array[1]<12.5 && attr.array[4]<12.5);
  assert.deepEqual([...attr.array.slice(6)],[3,14,0]);
  const next=fixture(kind);
  Object.assign(next.f,{dx:f.dx,dz:f.dz});
  settle(next.f);
  assert.deepEqual(next.attr.array,attr.array);
}
const {f,attr}=fixture('works');
strike(f,{vx:0,vz:10},0,-1,10);
detach(f);
tickBreakables(.4);
assert.equal(attr.array[1],14);
console.log('Impact, clearance, adjacent geometry, redraw and slot reuse passed');
