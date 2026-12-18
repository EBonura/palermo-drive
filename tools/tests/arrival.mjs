import assert from 'node:assert/strict';
import {arrival} from '../../src/guide/arrival.js';

const clear=()=>true;
const roads=[[0,-23,0],[1,-24,0],[0,3,0],[2,-17,Math.PI/2]];
assert.deepEqual(arrival('Test',0,0,roads,clear),roads[0]);
assert.deepEqual(arrival('Test',0,0,roads,x=>x!==0),roads[1]);
assert.equal(arrival('Test',0,0,roads,()=>false),undefined);
assert.equal(arrival('Test',0,0,[],clear),undefined);
for (const [name,x,z] of [['Cattedrale',-474,191],['Vergine Maria (Via Bordonaro)',681.6,-5483.7]]) {
  const [a,b,th]=arrival(name,x,z,[],clear);
  const toward=((x-a)*Math.sin(th)+(z-b)*Math.cos(th))/Math.hypot(x-a,z-b);
  assert.ok(toward>.98,name);
}
