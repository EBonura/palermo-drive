import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEMS} from '../../src/spisa/items.js';
import {createSpisa} from '../../src/spisa/store.js';

const vendor={items:Object.keys(ITEMS)};
function setup(cash=500,consumed) {
  const t={now:100,ko:0},car={nos:0,nosMax:1.8},drunk={units:0,setUnits(n){this.units=n;}};
  const wallet={cash,saveSpisa(data,cost){this.cash-=cost;this.spisa=structuredClone(data);}};
  const load=()=>createSpisa({wallet,car,drunk,consumed,now:()=>t.now,blackout:()=>t.ko++});
  const s=load();
  return {s,t,car,wallet,drunk,load,buy:cart=>assert.equal(s.buy(vendor,cart),true)};
}
test('atomic basket, exact half euros, rejections and reload',()=>{
  const {s,t,load,wallet,buy}=setup(4.5);
  for(const c of [{calia:1,rollo:3},{calia:-1},{calia:1.1},{calia:NaN},{calia:Infinity},{unknown:1},{}])
    assert.notEqual(s.buy(vendor,c),true);
  assert.notEqual(s.buy({items:['calia']},{cafe:1}),true);
  assert.equal(wallet.cash,4.5);
  assert.deepEqual(s.stock(),[]);
  buy({rollo:1,accarne:1});assert.equal(wallet.cash,0);
  const r=load();
  assert.deepEqual(r.stock(),['accarne','rollo']);
  assert.equal(r.use('accarne'),true);
  assert.notEqual(load().use('rollo'),true);
  assert.equal(load().startFight(),8);
  assert.equal(load().startFight(),0);
  assert.equal(load().use('rollo'),true);
  t.now+=180000;
  assert.equal(load().startFight(),0);
});
test('free roam allows immediate consecutive uses, including after loading an old cooldown',()=>{
  const {buy,wallet,load,car}=setup();
  buy({iris:4});
  wallet.spisa.ready=50100;
  const bag=load();
  for(let i=0;i<4;i++)assert.equal(bag.use('iris'),true);
  assert.equal(car.nos,1);
  assert.equal(bag.count('iris'),0);
  assert.ok(!('ready' in wallet.spisa));
});
test('each street use has an effect, keeps the most recent four in purchase order',()=>{
  assert.equal(vendor.items.length,30);
  for(const id of vendor.items){
    const {s,car,drunk,buy}=setup();
    if(['azzusa','autista'].includes(id)){buy({triplo:1});s.use('triplo');}
    if(id==='cafe') drunk.units=1;
    buy({[id]:1});
    assert.equal(s.use(id),true,id);
    assert.equal(s.count(id),0);
    assert.ok(!!(s.status().panza || car.nos || s.glasses() || s.status().loan || ['azzusa','autista','cafe'].includes(id)),id);
    if(['azzusa','autista'].includes(id))assert.equal(car.spisaSlow,false);
  }
  const {s,buy}=setup();
  buy({iris:1,cafe:1,rollo:1,calia:1,accarne:1});buy({cafe:1});
  assert.deepEqual(s.stock().slice(0,4),['cafe','accarne','calia','rollo']);
});
test('ice melts per purchase, spending oldest first, lighter returns',()=>{
  const {s,buy,t,load}=setup();
  buy({ascarettu:3,pietro:1});
  assert.equal(s.use('pietro'),true);assert.equal(s.take('pietro'),false);
  t.now+=120000;
  assert.equal(s.count('pietro'),1);
  buy({ascarettu:2});assert.ok(s.take('ascarettu'));
  assert.equal(load().count('ascarettu'),4);
  t.now+=180000;
  assert.equal(load().count('ascarettu'),2);
  t.now+=120000;
  assert.equal(load().take('ascarettu'),false);
});
test('street and combat share glasses but only street triggers the pass-out scene',()=>{
  const {s,buy,t,drunk}=setup();
  buy({killer:2});
  s.use('killer');assert.equal(drunk.units,3);
  s.use('killer');assert.equal(t.ko,1);
  assert.equal(s.drink(3),3);assert.equal(s.drink(3),6);
  assert.equal(t.ko,1);
});

test('KO persists at half life, food heals before banking a meal',()=>{
  const {s,t,buy,load}=setup();
  buy({panelle:1,triplo:1,pasta:1});
  assert.deepEqual(s.life(),{current:40,max:40});
  s.knockout();
  s.knockout();
  assert.equal(load().life().current,20);
  assert.equal(s.use('panelle'),true);
  assert.equal(load().life().current,32);
  assert.equal(s.startFight(),0);
  assert.equal(s.restore('triplo'),8);
  assert.equal(s.use('triplo'),true);
  assert.equal(load().life().current,40);
  assert.equal(s.use('pasta'),true);
  assert.equal(load().startFight(),15);
});

test('supermarket charges 50% extra per unit, including half-euro prices',()=>{
  const {s,wallet}=setup(6);
  const supermarket={...vendor,markup:50};
  assert.notEqual(s.buy(supermarket,{rollo:3}),true);
  assert.equal(wallet.cash,6);
  assert.equal(s.buy(supermarket,{rollo:2,calia:1}),true);
  assert.equal(wallet.cash,0);
});
test('buying a skewer and rejected uses grant nothing, each successful use counts once',()=>{
  const eaten=[];
  const {buy,car,s}=setup(50,id=>eaten.push(id));
  buy({sticca:2});
  assert.equal(car.nos,0);
  car.nos=car.nosMax;
  assert.notEqual(s.use('sticca'),true);
  assert.equal(s.count('sticca'),2);
  assert.deepEqual(eaten,[]);
  car.nos=.4;
  assert.equal(s.use('sticca'),true);
  assert.ok(Math.abs(car.nos-1.2)<1e-7);
  assert.deepEqual(eaten,['sticca']);
  assert.equal(s.take('sticca'),true);
  assert.equal(s.take('sticca'),false);
  assert.deepEqual(eaten,['sticca','sticca']);
});
