// node tools/tests/spisa-combat.mjs 200
// Matched scenarios, both random and counter-seeking play. Same animation
// slots as tools/bench/sciarra-balance, fixed foes to isolate item effects.
import assert from 'node:assert/strict';
import * as R from '../../src/sciarra/sfida-rules.js';
import {initFood, eat, allowed, CODES, alcohol, rate} from '../../src/sciarra/spisa-rules.js';
import {ITEMS} from '../../src/spisa/items.js';
import {perks,STATS} from '../../src/sciarra/skills.js';
const trials=Number(process.argv[2] || 200);
assert.deepEqual(CODES,Object.keys(ITEMS));
const pvp=R.createDuel('rivale',{rival:{}});
initFood(pvp,20,4,3);
assert.equal(pvp.you.pac,40);
for (const id of CODES) {
  assert.equal(eat(pvp,id),null);
  assert.equal(alcohol[id]||0,ITEMS[id].glasses);
  const d=R.createDuel('spertu');
  initFood(d,8,0,2);
  assert.equal(d.you.max,48);
  d.you.pac=2;
  assert.notEqual(eat(d,id),null);
  assert.equal(d.you.food.uses,1);
  assert.ok(d.you.pac<=48 && d.you.sciatu<=10);
}
{
  const d=R.createDuel('spertu');
  initFood(d);
  assert.equal(eat(d,'pietro'),0); assert.equal(eat(d,'pietro'),null);
  assert.equal(eat(d,'babbaluci'),1);
  assert.equal(eat(d,'setteveli'),null);
  assert.equal(eat(d,'ceres'),null); d.you.pac=5;
  R.act(d,'you','buaffa',0);
  assert.equal(d.you.pac,9); assert.equal(d.you.sciatu,1);
}
{
  const d=R.createDuel('spertu');initFood(d);
  eat(d,'killer');eat(d,'killer');
  assert.equal(d.over,'them');
}
function run(tier,i,item,cap) {
  let seed=i*997+tier;
  const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const types=Array.from({length:1+i%4},()=>R.FOE_TYPES[Math.floor(rand()*3)]);
  const lv=Math.max(1,R.DISTRICTS[tier-1].recommended+(i%3)-1);
  const d=R.createDuel(types[0],{danger:tier,types,foes:types.length,perks:perks(Object.fromEntries(STATS.map(a=>[a.id,lv])))});
  initFood(d,0,0,i%5===2?3:0);
  const y=d.you,f=y.food,bars=d.foes.map(o=>o.headStart+.05+rand()*.25);
  let lock=false,bar=.55,busy=0,lastMine=false,goal;
  for(let j=0;j<2400 && !d.over;j++){
    if((lock||y.sciatu<10) && (bar+=.1*rate(y)/y.atb)>=1){lock=false;bar=0;R.fill(d,'you');}
    const alive=R.alive(d);
    for(const o of alive)if((bars[o.k]+=.1/o.atb)>=1){bars[o.k]=0;R.fill(d,o.k);}
    if((busy-=.1)>0)continue;
    const foe=alive.find(o=>R.foeCan(d,o.k)),k=alive[0].k;
    if(!lock && (!lastMine || !foe)){
      const take=ITEMS[item];
      if(take && (take.family!=="Vìviri" || y.sciatu<=1 || item==="autista") && f.uses<cap && allowed(d,item) && f.glasses+take.glasses<6 &&
        (take.family==='Manciari'?y.pac<y.max*.56:take.family==='Cosi duci'?y.sciatu<=1:!f.shield && !f.boost && !f.coffee)){
        const cost=eat(d,item,k);
        if(cost){bar=1-cost;lock=true;lastMine=true;}
        continue;
      }
      if(!goal)goal=(i%8<4 ? y.moves[Math.floor(rand()*4)] :
        y.moves.find(m=>R.damage(m,y,alive[0]).m>1) || (y.lastAttack==='buaffa'?'sfuttuta':'buaffa'));
      if(R.canUse(d,goal)){
        R.act(d,'you',goal,k);goal=null;lastMine=true;busy=1.5;continue;
      }
    }
    if(foe){const ev=R.act(d,'them',null,foe.k);R.guard(d,ev,'strong');lastMine=false;busy=2;}
  }
  assert.ok(d.over,'timeout '+item+' '+i);
  return [+(d.over==='you'),f.uses];
}
for(const id of [null,...CODES]){
  const a=[];
  for(const cap of [1,2]){
    let won=0,used=0;
    for(let t=1;t<=5;t++)for(let i=0;i<trials;i++){
      const [w,u]=run(t,i,id,cap);won+=w;used+=u;assert.ok(u<=cap);
    }
    a.push('win '+(won*20/trials).toFixed(2)+'% uses '+used);
  }
  console.log(id||'baseline',...a);
}
