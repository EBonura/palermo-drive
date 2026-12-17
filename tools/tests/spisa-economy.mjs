// node tools/tests/spisa-economy.mjs [sessions per strategy]
// Matched two-hour routes, conservative income (ordinary fares only, no tips).
// A stop after each attempt includes 60s to find the next ride and shop.
// Assume the preferred seller can always be reached. These are purchasing
// power scenarios, not forecasts of player traffic or shopping frequency.
import assert from 'node:assert/strict';
import {ROUTES} from '../../src/events/event-routes.js';
import {fareClock} from '../../src/events/fare-clock.js';
import {PAY_X,TIER_PRICE} from '../../src/progress/economy.js';
import {ITEMS} from '../../src/spisa/items.js';
import {createSpisa} from '../../src/spisa/store.js';

const N = Number(process.argv[2] || 1000);
assert.ok(Number.isInteger(N) && N>0);
const fares = Object.entries(ROUTES).filter(([k])=>/^fare:(?!nc-|pulle-)/.test(k))
  .flatMap(([,dest])=>dest.map(([,m])=>({
    // Normal fare branch of basePay in src/events/event-fares.js.
    pay: Math.round((4+m/110)*PAY_X*2)/2,
    seconds: fareClock(m)
  })));
const prices=Object.values(ITEMS).map(i=>i.price);
const cheapest=Math.min(...fares.map(f=>f.pay));
const upgrade=TIER_PRICE.reduce((sum,p)=>sum+p,0);
assert.ok(cheapest>=Math.max(...prices));
console.log({routes:fares.length, cheapestFare:cheapest, maxPrice:Math.max(...prices),
  catalog:prices.reduce((s,p)=>s+p), upgrade, sessionsPerStrategy:N});
function session(seed,id,qty,uses){
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  let seconds=0, income=0, bought=0, spent=0, consumed=0, peak=0, upgradeTime=null;
  const wallet={cash:0,saveSpisa(data,cost){
    assert.ok(cost<=this.cash);
    this.cash-=cost; spent+=cost;this.spisa=structuredClone(data);
  }};
  const load=()=>createSpisa({wallet,car:{},drunk:{units:0},now:()=>Math.round(seconds*1000)});
  let bag=load();
  const price=ITEMS[id].price;
  while(seconds<7200){
    const fare=fares[Math.floor(rand()*fares.length)];
    const win=rand()<.8;
    seconds+=60+fare.seconds*(win ? .75 : 1);
    if(seconds>7200)break;
    if(win){income+=fare.pay;wallet.cash+=fare.pay;}
    const n=Math.min(qty, Math.floor(wallet.cash/price));
    if(n){assert.equal(bag.buy({items:[id]},{[id]:n}),true);bought+=n;}
    peak=Math.max(peak,bag.count(id));
    for(let i=0;i<uses && bag.take(id);i++) consumed++;
    if(wallet.cash>=upgrade && upgradeTime===null) upgradeTime=seconds;
    const before=bag.count(id);
    bag=load();
    assert.equal(bag.count(id),before);
    assert.equal(wallet.cash,income-bought*price);
    assert.equal(spent,price*bought);
    if(id!=='ascarettu') assert.equal(before,bought-consumed);
  }
  const expired=bought-consumed-bag.count(id);
  assert.ok(expired>=0);
  return {income,spent,consumed,expired,peak,stock:bag.count(id),wallet:wallet.cash,
    reachedUpgrade:+(upgradeTime!==null),minutesToUpgradeOrSessionEnd:(upgradeTime??7200)/60};
}
for(const [id,n,u] of [['calia',0,0],['calia',3,3],['accarne',3,3],['triplo',3,3],['iris',12,3],['ascarettu',12,1]]){
  const sums={};
  for(let i=0;i<N;i++)for(const [key,val] of Object.entries(session(i+817,id,n,u))) sums[key]=(sums[key]||0)+val;
  for(const k in sums)sums[k]=+(sums[k]/N).toFixed(3);
  console.log(id,n,u,JSON.stringify(sums));
}
