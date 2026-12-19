// One request + one acknowledgment per guest item, no inventory on the wire.
import assert from 'node:assert/strict';
import { createCoop } from '../../src/sciarra/coop.js';
import { createDuel, TYPES } from '../../src/sciarra/sfida-rules.js';
import { initFood, eat } from '../../src/sciarra/spisa-rules.js';
globalThis.document={createElement:()=>({remove(){}})};
const incoming=[], outgoing=[];
const peer=(h,q)=>({h,name:'friend',send:b=>{assert.ok(b.length<=8);q.push(Uint8Array.from(b));}});
const host=peer(1,incoming), guest=peer(2,outgoing);
const duel=createDuel('picciottu',{foes:3});
const s={type:duel.type,phase:'fight',cx:0,cz:0,duel,foes:duel.foes.map(f=>({variant:TYPES[f.type].variants[1]}))};
initFood(duel);
assert.equal(eat(duel,'cafe'),1);
duel.foes[0].down=true;
const env={root:{append(){}},radius:5,refresh(){},available:()=>true};
const a=createCoop({...env,state:()=>s});
let t, debits=0;
const b=createCoop({...env,state:()=>t,car:{onFoot:true},watch:{near:()=>({inside:true,h:1}),dismiss(){}},
  begin(type,opts) {
    t={coop:opts.coop,foes:opts.types.map(()=>({})),duel:createDuel(type,{types:opts.types,foes:opts.types.length})};
    initFood(t.duel,8,1,0);
    return true;
  },
  resolveFood(id,slot){debits++;eat(t.duel,id,slot);}
});
const p={shown:true,vehicle:'foot',x:1,z:0};
const fromB=()=>a.receive(guest,incoming.shift(),p,true);
const fromA=()=>b.receive(host,outgoing.shift(),p,true);
b.ask(host);fromB();fromA();fromA();fromB();fromB();
assert.equal(s.coop.helper.you.max,48);
for(const id of ['pietro','ceres','killer','cafe']){
  b.requestFood(id,1);fromB();a.next();fromA();b.next();
  assert.equal(t.coop.wait,null);
  assert.deepEqual(s.coop.helper.you.food,t.duel.you.food);
}
assert.equal(debits,2);
assert.equal(s.coop.helper.you.food.uses,2);
assert.equal(eat(duel,'cafe'),1,'host keeps their own allowance');
assert.equal(eat(duel,'cafe'),null);
assert.equal(s.coop.helper.over,null);
assert.equal(t.duel.over,null);
assert.equal(duel.foes[2].weak,3);
console.log('Guest bonus, glasses, target remapping, independent limits and rejected third spend OK');
