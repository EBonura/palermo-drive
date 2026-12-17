import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fit,sample} from './roof-neighbours.mjs';
import {applyDistrictHeights} from '../../src/city/districts.js';
import {ROOF_ESTIMATES} from '../../src/city/roof-neighbours.js';

const b={id:'test',p:[0,0,10,0,10,10,0,10],h:18};
test('missing heights require comparable neighbours, excluding self and outliers',()=>{
  const target=sample(b);
  const near=[8,9,10,11,36].map((h,i)=>({...target,id:String(i),x:i*10,h}));
  const grid=new Map([[0,near]]);
  assert.equal(fit(target,grid),10);
  near[3].id=target.id;
  near[4].area=800;
  assert.equal(fit(target,grid),undefined);
  near[3].id='other';
  assert.equal(fit(target,grid),9.5);  // Four neighbours, average the central 9 and 10.
  near[2].h=23;near[3].h=22;
  assert.equal(fit(target,grid),undefined);
});
test('surveyed and authored roofs retain priority over fitted neighbours',()=>{
  const [id,h]=Object.entries(ROOF_ESTIMATES)[0];
  const buildings=[{...b,id},{...b,id,lv:3},{...b,id,r:28,g:10}];
  applyDistrictHeights({buildings});
  assert.deepEqual(buildings.map(o=>o.h),[h,18,18]);
  for(const props of [{t:'garage'},{lv:2},{n:'Cinema'},{parts:[1]},{h:17}])
    assert.equal(sample({...b,...props}),undefined);
});
