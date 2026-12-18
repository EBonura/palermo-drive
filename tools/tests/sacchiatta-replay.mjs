// Replay all items across health, alcohol and movement states on a second, inventory-free peer.
import assert from 'node:assert/strict';
import {createDuel, actRemote, PVP} from '../../src/sciarra/sfida-rules.js';
import {initFood, CODES, eat, foodTurn, shieldHits} from '../../src/sciarra/spisa-rules.js';
import {remoteMeal, replayItem, replayTurn} from '../../src/sciarra/pvp-food.js';

// PvP preparation and pocket heals can stack without erasing earned stats.
for (const [id,hp,breath,cost] of [['calia',1,0,0],['iris',2,1,.25],['arancia',4,0,.25],['setteveli',0,0,.25]]) {
  const d=createDuel('rivale',{rival:{pac:40}});
  const base=d.you.max;
  initFood(d,20,0,0,true);
  assert.equal(d.you.max,base+2);
  d.you.sciatu=0; d.you.pac=10;
  assert.equal(eat(d,id),cost);
  assert.equal(d.you.pac,10+hp);
  assert.equal(d.you.sciatu,breath);
  if(id==='setteveli') {
    foodTurn(d.you,true);
    assert.equal(d.you.sciatu,0);
    foodTurn(d.you,true);
    assert.equal(d.you.sciatu,1);
  }
}
let count=0;
for(let hp0=1;hp0<=42;hp0++)for(let glasses=0;glasses<6;glasses++)for(const id of CODES){
  const d=createDuel('rivale',{rival:{pac:40}});
  initFood(d,8,glasses,3,true);
  const mirror=remoteMeal(42,glasses,3);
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
    assert.equal(eat(d,'pietro'),null);
    assert.ok(y.pac<=hp0+4 && y.sciatu<=1);
    if(d.over)continue;
    const hp=y.pac;
    foodTurn(y,true);
    assert.equal(replayTurn(mirror,hp,true),y.pac);
    const hits=[3,4];
    assert.deepEqual(actRemote(d,0,'timpulata',hits).hits,shieldHits(hits.slice(),mirror.you.food));
    assert.deepEqual({...mirror.you.food,bonus:2},y.food);
  }
}
assert.equal(remoteMeal(40,7,0),null);
assert.equal(remoteMeal(40,0,4),null);
for(const bad of [[99,1,24,0],[0,1,40,0],[0,1,24,5],[0,4,24,0]])
  assert.equal(replayItem(remoteMeal(40,0,0),[PVP.FOOD,...bad],20),null);
console.log(count,'verified item uses, replay and invalid packets rejected');
