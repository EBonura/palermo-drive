// Replay all items across health, alcohol and movement states on a second, inventory-free peer.
import assert from 'node:assert/strict';
import {createDuel, actRemote, PVP} from '../../src/sciarra/sfida-rules.js';
import {initFood, CODES, eat, foodTurn, shieldHits} from '../../src/sciarra/spisa-rules.js';
import {remoteMeal, replayItem, replayTurn} from '../../src/sciarra/pvp-food.js';

// PvP preparation and pocket heals can stack without erasing earned stats.
for (const [id,hp,breath,cost] of [['calia',4,0,0],['iris',8,2,1],['arancia',6,0,1],['setteveli',0,1,1]]) {
  const d=createDuel('rivale',{rival:{pac:40}});
  const base=d.you.max;
  initFood(d,20,0,0,true);
  assert.equal(d.you.max,base+20);
  d.you.sciatu=0; d.you.pac=10;
  assert.equal(eat(d,id),cost);
  assert.equal(d.you.pac,10+hp);
  assert.equal(d.you.sciatu,breath);
  if(id==='setteveli') {
    foodTurn(d.you,true);
    assert.equal(d.you.sciatu,1);
    foodTurn(d.you,true);
    assert.equal(d.you.sciatu,2);
  }
}
// Exercise every ordered pair with independent solo, PvP and remote states.
for (const first of CODES) for (const second of CODES) {
  const solo=createDuel('spertu'), duel=createDuel('rivale',{rival:{pac:40}});
  initFood(solo,8,0,3);
  initFood(duel,8,0,3,true);
  const mirror=remoteMeal(duel.you.max,0,3);
  for(const id of [first,second]) {
    for (const d of [solo,duel]) { d.you.pac=10; d.you.sciatu=0; }
    const cost=eat(duel,id), y=duel.you;
    assert.equal(eat(solo,id),cost);
    assert.deepEqual(solo.you.food,y.food);
    assert.equal(solo.you.pac,y.pac);
    assert.equal(solo.you.sciatu,y.sciatu);
    if(cost===null) continue; // e.g. a second lighter
    const packet=Uint8Array.of(PVP.FOOD,CODES.indexOf(id),y.food.uses,y.pac,y.food.glasses);
    const used=replayItem(mirror,packet,10);
    assert.equal(used?.cost,cost);
    assert.equal(used.breath,y.sciatu);
    assert.deepEqual({...mirror.you.food,bonus:8},y.food);
  }
  if(duel.you.food.uses===2 && !duel.over) {
    for(const d of [solo,duel]) assert.equal(eat(d,'cafe'),null);
    const y=duel.you;
    assert.equal(replayItem(mirror,[PVP.FOOD,CODES.indexOf('cafe'),3,y.pac,y.food.glasses],y.pac),null);
  }
}
let count=0;
for(let hp0=1;hp0<=42;hp0++)for(let glasses=0;glasses<6;glasses++)for(const id of CODES){
  const d=createDuel('rivale',{rival:{pac:40}});
  initFood(d,8,glasses,3,true);
  const mirror=remoteMeal(d.you.max,glasses,3);
  const y=d.you;
  {
    y.sciatu=0;
    y.pac=hp0;
    const cost=eat(d,id);
    if(cost===null)continue;
    const packet=Uint8Array.of(PVP.FOOD,CODES.indexOf(id),y.food.uses,y.pac,y.food.glasses);
    const result=replayItem(mirror,packet,hp0);
    assert.equal(result.cost,cost);
    assert.equal(replayItem(mirror,packet,hp0),null,'repeated use');
    count++;
    assert.ok(y.pac<=y.max && y.sciatu<=3);
    if(d.over)continue;
    const hp=y.pac;
    foodTurn(y,true);
    assert.equal(replayTurn(mirror,hp,true),y.pac);
    const hits=[3,4];
    assert.deepEqual(actRemote(d,0,'timpulata',hits).hits,shieldHits(hits.slice(),mirror.you.food));
    assert.deepEqual({...mirror.you.food,bonus:8},y.food);
  }
}
assert.equal(remoteMeal(40,7,0),null);
assert.equal(remoteMeal(40,0,4),null);
for(const bad of [[99,1,24,0],[0,1,40,0],[0,1,24,5],[0,4,24,0]])
  assert.equal(replayItem(remoteMeal(40,0,0),[PVP.FOOD,...bad],20),null);
console.log(count,'verified item uses, replay and invalid packets rejected');
