// Paired equal-stat PvP bots, same decks. One-sided item runs estimate
// advantage against an empty bag. These test game rules, not network timing.
import assert from 'node:assert/strict';
import * as R from '../../src/sciarra/sfida-rules.js';
import {CODES,allowed,eat,initFood,rate,alcohol} from '../../src/sciarra/spisa-rules.js';
import {remoteMeal,replayItem,replayTurn} from '../../src/sciarra/pvp-food.js';
import {STATS,perks} from '../../src/sciarra/skills.js';
const N=Number(process.argv[2]||500);
assert.ok(Number.isInteger(N)&&N>0);
function duel(i,item,both,bonus=0,heavy=0,drank=0) {
  let seed=i*9371+421;
  const roll=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const pick=a=>a[Math.floor(roll()*a.length)];
  const stats=perks(Object.fromEntries(STATS.map(s=>[s.id,1+i%10])));
  const moves=i%2?R.PLAYER.moves:['buaffa','taliata','sfuttuta','timpesta'];
  const players=[item,both?item:null].map((id,k)=>{
    const d=R.createDuel('rivale',{rival:{},perks:stats,moves});
    const equipped=both || k===0;
    initFood(d,equipped?bonus:0,equipped?drank:0,equipped?heavy:0,true);
    return {d,id,mirror:remoteMeal(d.you.max,d.you.food.glasses,d.you.food.heavy),bar:.55,locked:false};
  });
  for(const [k,p] of players.entries()) p.d.foes[0].max=p.d.foes[0].pac=players[1-k].d.you.max;
  let busy=0;
  for(let t=0;t<1800;t++){
    for(const p of players){
      const y=p.d.you;
      if((p.locked||y.sciatu<10) && (p.bar+=.1*rate(y)/y.atb)>=1){
        // A paid PvP action completes its lock without granting free breath.
        if(!p.locked) R.fill(p.d,'you');
        p.bar=0;
        p.locked=false;
      }
    }
    if((busy-=.1)>0) continue;
    const k=roll()<.5?0:1;
    for(const j of [k,1-k]){
      const p=players[j], dst=players[1-j].d, {id,d,mirror}=p;
      if(p.locked)continue;
      const y=d.you, hp=y.pac, f=y.food;
      if(id && allowed(d,id) && f.glasses+(alcohol[id]||0)<6 &&
         (hp<=y.max*.55 || (y.sciatu<=1 && !f.boost && !f.shield && !f.coffee))){
        const cost=eat(d,id);
        const result=replayItem(mirror,[R.PVP.FOOD,CODES.indexOf(id),f.uses,y.pac,f.glasses],hp);
        assert.equal(result?.cost,cost,id);
        assert.ok(f.uses<=1);
        dst.you.weak=Math.max(dst.you.weak,result.weak);
        dst.foes[0].pac=y.pac;
        if(cost){p.locked=true;p.bar=1-cost;continue;}
      }
      const legal=moves.filter(m=>R.canUse(d,m));
      if(!legal.length)continue;
      const before=y.pac;
      const ev=R.act(d,'you',pick(legal),0);
      assert.equal(replayTurn(mirror,before,true),y.pac);
      R.guard(dst,R.actRemote(dst,0,ev.move,ev.hits,ev.push),'strong');
      d.foes[0].pac=dst.you.pac;
      dst.foes[0].pac=y.pac;
      if(dst.over)return {win:+(j===0),uses:players[0].d.you.food.uses,seconds:t/10};
      busy=1.6;
      break;
    }
  }
  throw Error('timeout: '+item+' seed '+i);
}
// The free lighter, timed foods, glass thresholds and pre-meal slow are
// exercised on top of the two attack decks. Timings approximate animation.
const scenarios=[null,...CODES].map(id=>[id||'baseline',id]);
scenarios.push(['arancina-before',null,8],['pasta-before',null,15],['triplo-before',null,20,3],
  ['triplo-expired-slow',null,20],['triplo+iris','iris',20],['triplo+cannualu','cannualu',20],['triplo+calia','calia',20],['triplo+setteveli','setteveli',20],
  ['five-drinks',null,0,0,5],['five-drinks+triplo+iris','iris',20,0,5]);
for(const [name,item,...pre] of scenarios){
  const row=[];
  for(const both of [false,true]){
    let wins=0,used=0,duration=0;
    for(let i=0;i<N;i++){
      const {win,uses,seconds}=duel(i,item,both,...pre);
      wins+=win;used+=uses;duration+=seconds;
    }
    row.push({win:+(100*wins/N).toFixed(2),used,seconds:+(duration/N).toFixed(2)});
  }
  console.log(name,JSON.stringify({vsEmpty:row[0],both:row[1]}));
}
