import test from 'node:test';
import assert from 'node:assert/strict';
import {queueOrder} from './queue-order.js';

function fixture(){
  const active=new Map(),stats={groups:0,constraints:0,deferred:0};
  const edge={},orders=queueOrder(active,stats);
  function car(id,metres,rate=0,road=edge){
    const p={id};
    active.set(id,{path:p,route:[road],t:metres,ty:{L:4},departureMs:100});
    return {id,p,metres,edge:road,departureMs:100,rate};
  }
  const a={owner:1,at:1000,valid:()=>true};
  return {active,stats,orders,car,a};
}

test('different routes on a shared lane reserve an observed stop and constrain the next car',()=>{
  const {active,orders,stats,car,a}=fixture();
  const rows=[car(12,18),car(22,12,1)];
  active.get(12).v=2;
  active.get(22).t=14;
  orders.accept(rows,a);
  orders.step(1100);
  assert.equal(stats.groups,1);
  assert.equal(active.get(12).ownerGap,0);
  assert.equal(active.get(22).ownerGap,0);
  assert.equal(stats.constraints,2);
  assert.equal(active.get(22).t,14);
});

test('local stop takes precedence, and no owner can hold a rolling pair, parallel road or distant tail',()=>{
  const {active,orders,car,a}=fixture();
  orders.accept([car(1,45,1),car(2,40,1),car(3,5),car(4,1,0,{})],a);
  assert.equal(orders.size,0);
  orders.accept([car(1,18,1),car(2,10,.5)],a);
  active.get(2).parkingGap=1;
  orders.step(1010);
  assert.equal(active.get(2).ownerGap,undefined);
  assert.equal(active.get(2).parkingGap,1);
});

test('a missing leader reserves a berth only while pending and under the same owner',()=>{
  const {active,orders,car,a}=fixture();
  const rows=[car(1,12),car(2,6)];
  const arrivals=new Map([[1,rows[0]]]);
  orders.accept(rows,a);
  assert.equal(orders.waiting(2,arrivals),false);
  active.delete(1);
  assert.equal(orders.waiting(2,arrivals),true);
  orders.accept([car(3,7)],{...a,owner:2});
  assert.equal(orders.waiting(2,arrivals),false);
  orders.accept(rows,a);
  orders.step(2200);
  assert.equal(orders.size,0);
  orders.accept(rows,{...a,valid:()=>false});
  orders.step(1100);
  assert.equal(orders.size,0);
});

test('released stops, driver departures and route changes retire constraints',()=>{
  const {active,orders,car,a}=fixture();
  orders.accept([car(1,18),car(2,12),car(3,6)],a);
  active.get(2).driverOut=true;
  active.get(3).departureMs++;
  orders.step(1810);
  for(const v of active.values())assert.equal(v.ownerGap,undefined);
  assert.equal(orders.size,1);
  orders.clear();
  assert.equal(orders.size,0);
});

test('bounded leases even across unrelated packets',()=>{
  const {orders,car,a}=fixture();
  for(let i=0;i<100;i+=2)orders.accept([car(i,14),car(i+1,7)],a);
  assert.ok(orders.size<=14);
});

test('a matching stop does not make one client brake again on release',()=>{
  const {active,orders,car,a}=fixture();
  const rows=[car(1,12),car(2,8)];
  for(const v of active.values())v.v=0;
  orders.accept(rows,a);
  for(const v of active.values())v.v=1;
  orders.step(1100);
  for(const v of active.values())assert.equal(v.ownerGap,undefined);
  orders.accept([{...rows[0],rate:1}],a);
  assert.equal(orders.size,0);
});
