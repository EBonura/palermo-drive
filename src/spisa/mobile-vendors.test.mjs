import assert from 'node:assert/strict';
import {nearbyShop} from './shops.js';
import {createShopRing} from './shop-ring.js';
import {createSpisa} from './store.js';
import {unitPrice} from './items.js';

const base={x:0,z:0,h:0,v:5,acc:1,stopT:0};
const stop=()=>assert.fail('shared seller must not stop for a local customer');
const wallet={cash:10000,saveSpisa(_,cost){this.cash-=cost;}};
const bag=createSpisa({wallet});
for(const [vendorId,name,id] of [[0,'apeFood','panelle'],[1,'apeFrutta','arancia'],[2,'apeSfincione','sfinciuni']]){
  const van=Object.freeze({...base,name,vendorId});
  const offer=nearbyShop([], [van],3,0,false,stop);
  assert.equal(offer.vendorId,vendorId);
  assert.deepEqual(offer.items,[id]);
  assert.equal(nearbyShop([], [van],3,0,false,stop,()=>false),null);
  const parked={...van,v:0};
  assert.equal(nearbyShop([], [parked],3,0,false,stop).id,name);
  const departed={...van,x:20};
  assert.equal(nearbyShop([], [departed],3,0,false,stop),null);
  const cash=wallet.cash;
  assert.equal(bag.buy(offer,{[id]:1}),true);
  assert.equal(bag.count(id),1);
  assert.equal(wallet.cash,cash-unitPrice(id,offer));
}
let stops=0;
nearbyShop([], [{...base,name:'apeFood'}],3,0,false,()=>stops++);
assert.equal(stops,1);

let at;
const draw=createShopRing(()=>({group:{position:{set(){}}},set(x,z){at=[x,z];},show(){},u:{uAlpha:{}}}));
const vans=[0,1].map(vendorId=>({mobile:true,vehicle:{vendorId,x:4-vendorId,z:0}}));
draw({x:0,z:0},vans,{mobile:true,vendorId:0},true,true);
assert.deepEqual(at,[4,0]);
console.log('Shared sellers, scheduled stops, local checkout and crossing markers passed');
