import { FOOD_DOORS } from '../../src/spisa/food-doors.js';
import { FOOD_VANS } from '../../src/spisa/food-vans.js';
import { SNAP } from '../../src/events/event-routes.js';
import { FOOD_PLACES } from '../../src/events/event-places.js';
import assert from 'node:assert/strict';
import { salePoints, nearbyShop, besideSeller } from '../../src/spisa/shops.js';
import { ITEMS } from '../../src/spisa/items.js';
import { inNightHours } from '../../src/core/night-hours.js';

const kx=Math.cos(38.11572*Math.PI/180)*111320;
const shops=salePoints((lat,lon)=>[(lon-13.36126)*kx,-(lat-38.11572)*110540]);
for (const [key,count] of [['forum',2],['conca',4],['torre',3]])
  assert.equal(shops.filter(s=>s.id.startsWith('mall:'+key+':')).length,count);
assert.deepEqual(Object.keys(FOOD_DOORS).sort(),FOOD_PLACES.filter(p=>p.real).map(p=>p.id).sort());
for (const [id,[x,z,nx,nz]] of Object.entries(FOOD_DOORS)) {
  assert.ok(Math.abs(Math.hypot(nx,nz)-1)<.001);
  assert.equal(nearbyShop(shops,[],x+nx,z+nz,false)?.id,'food:'+id);
}
assert.deepEqual(Object.keys(FOOD_VANS).sort(),FOOD_PLACES.filter(p=>!p.real).map(p=>p.id).sort());
for(const s of shops) {
  // Explicitly account for every counter. Pubs, Manci, supermarkets, malls,
  // and the missions' grills, corn, granita and cornetti have separate models.
  if(s.id.startsWith('food:'))assert.equal(Number(!!s.van)+Number(!!s.front),1,s.id);
  else assert.ok(s.cart || s.pub || /^(manci|store|mall|grill|corn|ice|kiosk):/.test(s.id),s.id);
  if(!s.van)continue;
  const {x,z,angle,model}=s.van;
  assert.ok(['apeFood','apeSfincione'].includes(model) && !s.mobile);
  const [rx,rz,dx,dz,width]=SNAP[s.id];
  // Parallel to the kerb, clear of traffic, and the hatch faces the road.
  assert.ok(Math.abs(dx*Math.sin(angle)+dz*Math.cos(angle))>.98,s.id);
  assert.ok((x-rx)*Math.cos(angle)-(z-rz)*Math.sin(angle)>width/2-.15,s.id);
  assert.ok(Math.hypot(x-rx,z-rz)<13,s.id);
  assert.ok(Math.abs(Math.hypot(s.x-x,s.z-z)-2)<.05,s.id);
  assert.equal(nearbyShop(shops,[],x,z,true)?.id,s.id);
}
assert.equal(nearbyShop(shops,[],...SNAP['food:arenella'].slice(0,2),false)?.id,'food:arenella');
const stock=new Set();
const night=inNightHours(19), day=inNightHours(4);
assert.equal(new Set(shops.map(s=>s.id)).size,shops.length);
for(const s of shops) {
  assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && s.name && s.line,s.id);
  assert.equal(nearbyShop(shops,[],s.x,s.z,s.night||false)?.id,s.id);
  if (s.night || s.day) assert.notEqual(nearbyShop(shops,[],s.x,s.z,s.night?day:night)?.id,s.id);
  if (s.pub) {
    assert.equal(nearbyShop(shops,[],...s.door.slice(0,2),night)?.id,s.id);
    assert.ok(s.items.includes('forst') && s.items.includes('ceres'));
  }
  if (s.id.startsWith('store:') || s.id.startsWith('mall:')) {
    assert.equal(s.markup,50);
    assert.deepEqual(s.items,Object.keys(ITEMS));
    assert.equal(nearbyShop(shops,[],s.x,s.z,night)?.id,s.id);
  } else assert.ok(s.items.length>=2 && s.items.length<=4);
  for(const id of s.items) {assert.ok(Object.hasOwn(ITEMS,id),id);stock.add(id);}
}
for (const [id,hour] of [['beta',18.5],['taverna',10],['monkey',10],['magione',4]]) {
  const pub=shops.find(v=>v.id==='pub:'+id);
  const at=h=>nearbyShop([pub],[],pub.x,pub.z,inNightHours(h),null,null,h);
  if(hour>4) assert.equal(at(hour-.01),null);
  assert.equal(at(hour),pub);
  assert.equal(at(3.99),pub);
}
assert.deepEqual(stock,new Set(Object.keys(ITEMS)));
assert.deepEqual(shops.filter(s=>!s.markup && s.items.includes('pizzetta')).map(s=>s.id),['food:benny']);
assert.deepEqual(shops.filter(s=>!s.markup && s.items.includes('killer')).map(s=>s.id),['pub:whisky','pub:drunks']);
for(const [name,id] of [['apeFrutta','arancia'],['apeFood','panelle'],['apeSfincione','sfinciuni']]){
  const v={x:0,z:0,name};
  assert.deepEqual(nearbyShop([], [v],1,0,day).items,[id]);
  assert.equal(nearbyShop([], [v],14,0,day),null);
  for(const key of ['hide','dead','fly','cop']) assert.equal(nearbyShop([], [{...v,[key]:true}],1,0,day),null);
}
const moving = {h:0,v:5,acc:1,stopT:0,x:0,z:0,name:'apeFood'};
assert.ok(besideSeller(moving,3,0));
assert.ok(!besideSeller(moving,0,3));
assert.ok(!besideSeller(moving,5,0));
assert.ok(!besideSeller({...moving,acc:-2},3,0));
assert.ok(!besideSeller({...moving,v:0},3,0));
assert.ok(!besideSeller({...moving,stopT:1},3,0));
assert.equal(nearbyShop([], [moving],3,0,day,null,()=>false),null);
console.log('All',stock.size,'items stocked across',shops.length,'fixed counters and three mobile seller types.');
