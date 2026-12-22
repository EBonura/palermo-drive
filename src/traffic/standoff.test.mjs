import test from 'node:test';
import assert from 'node:assert/strict';
import { standoffs, passing } from './standoff.js';
const car=(id,departureMs,road=id)=>({id,streetId:id,x:id*10,z:0,departureMs,route:[road],pushes:0});
const hold=(s,pairs,from,to)=>{for(let t=from;t<=to;t+=100){for(const [v,o,crossing=true] of pairs)s.note(v,o,crossing,t);s.settle(pairs.map(p=>p[0]),t);}};

test('four that wait for each other: the earliest departure goes, and only after they have stood',()=>{
  const s=standoffs(),[a,b,c,d]=[1,2,3,4].map(i=>car(i,i===3?5:10+i));
  const ring=[[a,b],[b,c],[c,d],[d,a]];
  hold(s,ring,0,2400);assert.ok(![a,b,c,d].some(v=>v.pass));
  hold(s,ring,2500,2600);
  assert.ok(c.pass && !a.pass && !b.pass && !d.pass);
  assert.ok(passing(c,d) && passing(d,c) && !passing(a,b));
});
test('a queue that ends at somebody who is only stopped is not a ring',()=>{
  const s=standoffs(),[a,b,c]=[1,2,3].map(i=>car(i,i));
  hold(s,[[a,b],[b,c],[c,null]],0,10000);
  assert.equal(s.stats.rings,0);
});
test('two phones that list the vehicles in another order choose the same one',()=>{
  const pick=order=>{const s=standoffs(),v=[1,2,3].map(i=>car(i,7));const p=[[v[0],v[1]],[v[1],v[2]],[v[2],v[0]]];hold(s,order.map(i=>p[i]),0,3000);return v.find(x=>x.pass)?.id;};
  assert.equal(pick([0,1,2]),1);assert.equal(pick([2,1,0]),1);assert.equal(pick([1,2,0]),1);
});
test('the pass ends, and does not cover the queue in its own street',()=>{
  const s=standoffs(),a=car(1,1,'x'),b=car(2,2),c=car(3,3,'x');
  hold(s,[[a,b],[b,c],[c,a]],0,2500);
  assert.ok(passing(a,b) && !passing(a,c));
  s.note(a,null,false,2500+6100);assert.equal(a.pass,null);
});
test('when the ring closes again round the one that goes, it goes past the new one too',()=>{
  const s=standoffs(),[a,b,c]=[1,2,3].map(i=>car(i,i));
  hold(s,[[a,b],[b,a]],0,2500);
  assert.ok(a.pass?.past.has(b));
  hold(s,[[a,c],[c,b],[b,a]],2600,5200);   // b still waits for a, a now for c, and c for b
  assert.ok(a.pass.past.has(c));
});
test('held at a crossing for seven seconds a driver gets a turn, and keeps it while it sets off',()=>{
  const s=standoffs(),a=car(1,1),b=car(2,2);
  hold(s,[[a,b]],0,6900);assert.equal(a.overdue,false);
  hold(s,[[a,b]],7000,7000);assert.equal(a.overdue,true);
  a.x+=3;hold(s,[[a,null]],7100,11900);assert.equal(a.overdue,true);
  hold(s,[[a,null]],12100,12100);assert.equal(a.overdue,false);
});
test('one that only queues gets no turn',()=>{
  const s=standoffs(),a=car(1,1),b=car(2,2);
  hold(s,[[a,b,false]],0,9000);assert.equal(a.overdue,false);
});
