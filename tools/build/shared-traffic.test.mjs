import {test} from 'node:test';
import assert from 'node:assert/strict';
import {balanceReturns} from './shared-traffic.mjs';

function stream(edges,primary=edges.length,gap=500) {
  const length=edges.reduce((m,e)=>m+e.len,0);
  const slots=length/50;
  return {edges,primary,gap,slots,length,spacing:50,period:slots*gap,loop:true};
}
test('overlapping returns share capacity while a through driver keeps the same departure',()=>{
  const main={len:450};
  const run=reverse=>{
    const routes=[stream([main]),...Array.from({length:8},()=>stream([{len:50},main],1))];
    balanceReturns(reverse?routes.slice().reverse():routes);
    for(const r of routes)assert.equal(r.period,r.gap*r.slots);
    assert.equal(routes[0].gap,500);
    assert.equal(routes[0].slots,9);
    for(const r of routes.slice(1))assert.equal(r.slots,2);
    return routes.map(r=>r.gap);
  };
  assert.deepEqual(run(false),run(true));
});
test('a quiet loop, a motorway and a route shorter than one slot keep their service',()=>{
  const m={len:450,fast:true},a=stream([{len:50},m],1),b=stream([m]);
  const quiet=stream([{len:100},{len:100}],1);
  const short=stream([{len:10},{len:20}],1,860);
  const set=[a,b,quiet,short],initial=structuredClone(set);
  balanceReturns(set);
  assert.deepEqual(set,initial);
});
test('one shared block cannot starve a long independent side street',()=>{
  const tail={len:100};
  const main=stream([tail],1,250);
  const side=stream([{len:400},tail],1);
  balanceReturns([main,side]);
  assert.equal(side.slots,8);
  assert.equal(main.gap,250);
});

test('a long loop protects service on the feeder without increasing an already sparse route',()=>{
  const tail={len:950},through=stream([tail],1,250);
  const long=stream([{len:50},tail],1,620);
  const sparse=stream([{len:50},tail],1,3700);
  balanceReturns([through,long,sparse]);
  assert.equal(long.slots,5);
  assert.ok(long.gap<=3000);
  assert.equal(sparse.gap,3700);
});
