import {test} from 'node:test';
import assert from 'node:assert/strict';
import {driverGrid} from './driver-grid.js';

test('scheduled and ordinary driver grids preserve every near body in fleet order',()=>{
  for(const [grid,r] of [[driverGrid(20),18],[driverGrid(),30]]){
    for(const n of [20,24,32,33,60,80,23]){
      const cars=Array.from({length:n},(_,i)=>({x:-3400+i*43%230,z:-4380+i*37%180}));
      // Exact cutoff across negative cell boundaries and an aliased
      // distant cell. The ordinary reaction test rejects the latter.
      cars[1]={x:cars[0].x-r,z:cars[0].z+r};
      cars[2]={x:cars[0].x+32*20,z:cars[0].z};
      grid.update(cars);
      for(const v of cars){
        const within=i=>Math.abs(cars[i].x-v.x)<=r && Math.abs(cars[i].z-v.z)<=r;
        const nearby=grid.near(v.x,v.z);
        const found=Array.from(grid.ids.subarray(0,nearby)).filter(within);
        assert.deepEqual(found,[...cars.keys()].filter(within));
      }
    }
  }
});
