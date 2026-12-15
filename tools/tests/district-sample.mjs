import assert from 'node:assert/strict';
import {sampleStreets} from '../perf/district-sample.mjs';
const make=(x,props,startsInside=true,candidate='road')=>({x,z:0,props,buildings:1,key:x+'_0',startsInside,candidate});
const gaps=[make(-1,200),make(-2,300),make(0,10),make(4,50),make(5,400,false),make(8,800,true,'')];
const expected=['-2_0','4_0','0_0','-1_0'];
assert.deepEqual(sampleStreets(gaps,10),expected);
assert.deepEqual(sampleStreets(gaps.reverse(),3),expected.slice(0,3));
assert.deepEqual(sampleStreets([],2),[]);
