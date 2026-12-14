// node tools/bench/sciarra-strategy.mjs [trials per cell] [shard] [shards] [main|stress|sweep]
// Bench only. No changes to shipped rules or saves. Daytime streets, serial
// animation slots as in sciarra-balance, estimated timings, no network latency.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as live from '../../src/sciarra/sfida-rules.js';
import { perks, STATS } from '../../src/sciarra/skills.js';
globalThis.location = {search:''};
globalThis.addEventListener = () => {};
const { STREET } = await import('../../src/city/danger.js');
const [N=1000, shard=0, workers=1] = process.argv.slice(2).map(Number);
assert.ok([N,shard,workers].every(Number.isInteger) && N>0 && shard>=0 && shard<workers);
const stats = Array.from({length:11},(_,n)=>perks(Object.fromEntries(STATS.map(s=>[s.id,n]))));
const starter = live.PLAYER.moves;
// Reproduce each batch with 10000 0 1 followed by the batch name.
// CSV: rules, opponent, level, tier or rival level, policy, deck, first NPC,
// trials, wins, timeouts, mean seconds. Shards partition cells, never trials.
// Stress tests instant gold vs waiting. Sweep caps repeated weakening in PvP.
assert.ok(['main','stress','sweep'].includes(process.argv[5] ?? 'main'));
const stress = process.argv[5]==='stress';
const sweep = process.argv[5]==='sweep';
const variants = sweep ? ['cap0','cap1','cap2','cap3','cap4','cap5','cap6','cap7'] : stress ? ['current','counter25','noPush','pressure'] : ['current','counter25','drain','symmetric'];
// Isolate experimental damage and breath in memory. Fail if rules drift.
const source = readFileSync(new URL('../../src/sciarra/sfida-rules.js',import.meta.url),'utf8');
async function rules(v) {
  if (v==='current') return live;
  const from = 'const matchup = pvp ? 1 + (style - 1) * 2 * (COUNTER - 1) : style;';
  assert.ok(source.includes(from));
  const replacement = v==='symmetric' ? 'const matchup = 1 + (style - 1) * 0.5;'
    : 'const matchup = style > 1 ? 1.25 : pvp ? 1 + (style - 1) * 2 * (COUNTER - 1) : style;';
  let code = source.replace(from,replacement).replace('BIS_REFILL = 0.5','BIS_REFILL = 0');
  if (v==='noPush' || v==='pressure') {
    code=code.replace('if (mv.push) def.weak', 'if (mv.push && !dm.repeat) def.weak');
    assert.ok(code.includes('if (mv.push && !dm.repeat)'));
  }
  const mod = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  assert.equal(mod.BIS_REFILL,0);
  return mod;
}
let R, drain, noPush, pressure, seed, cap;
function roll() {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return (seed>>>0) / 4294967296;
}
const pick = a => a[Math.floor(roll()*a.length)];
function deck() {
  const result=[];
  while(result.length<4) {
    const id=pick(R.POOL);
    if(!result.includes(id)) result.push(id);
  }
  return result;
}
function bot(d,policy) {
  return {d,policy,bar:0.55,goal:null,delay:0,slot:0};
}
// Pick using visible health, stance and resources only. No queued attack
// information. 'plan' saves up for a uniformly random card, 'random' draws
// uniformly among affordable cards. A heal at full health is excluded.
function choose(b) {
  const {d,policy}=b, y=d.you;
  let f=d.foes.find(x=>!x.down);
  if (policy==='adaptive') for (const x of d.foes) if (!x.down && x.pac<f.pac) f=x;
  b.slot=f.k;
  if (policy==='plan') {
    if (!b.goal) do { b.goal=pick(y.moves); } while(R.MOVES[b.goal].heal && y.pac===y.max);
    return b.goal;
  }
  if (starter.includes(policy)) return policy;
  let best=null, score=-Infinity, count=0;
  for (const id of y.moves) {
    const m=R.MOVES[id], cost=R.costOf(d,id);
    if (m.heal && y.pac===y.max) continue;
    if (policy==='gold') {
      // Click an affordable counter immediately. Otherwise random legal play.
      if (cost<=y.sciatu) {
        if (m.dmg && R.damage(id,y,f).m>1) return id;
        if (roll()*++count<1) best=id;
      }
      continue;
    }
    if (policy==='random') {
      if (cost<=y.sciatu && roll()*++count<1) best=id;
      continue;
    }

    if (policy==='counter' && m.dmg && R.damage(id,y,f).m>1) return id;
    if (policy==='counter') continue;
    const hit=m.dmg ? R.damage(id,y,f).total : 0;
    const heal=Math.min(m.heal||0,y.max-y.pac), push=m.push||0;
    let value;
    if (policy==='save') value=hit+heal;
    if (policy==='attack') value=hit/cost;
    if (policy==='defend') value=(hit+1.8*push+2*heal)/cost;
    if (policy==='adaptive') {
      const finish=hit>=f.pac && cost<=y.sciatu;
      const waiting=Math.max(0,cost-y.sciatu);
      const weaken=f.weak ? 0 : push;
      value=finish ? 1000-cost : (Math.min(hit,f.pac)+0.9*weaken+heal)/(1+waiting);
    }
    if (value>score) { best=id;score=value; }
  }
  if(policy==='counter') {
    const fallback=y.lastAttack==='buaffa'?'sfuttuta':'buaffa';
    return y.moves.includes(fallback)?fallback:y.moves.find(id=>R.MOVES[id].dmg && id!==y.lastAttack);
  }
  return best;
}
const dt=0.1;
function tick(b) {
  const y=b.d.you;
  if (y.sciatu<R.SCIATU_MAX && (b.bar+=dt/y.atb)>=1) { b.bar-=1; R.fill(b.d,'you'); }
  if (!b.delay) b.delay=0.4+roll();
  if (!y.sciatu) return false;
  // Re-evaluate when a strike, a new opponent or a breath changes the decision.
  const state=b.d.actions*128+b.d.foes.length*16+y.sciatu;
  if (!b.goal || (b.policy!=='random' && b.state!==state)) {
    b.state=state; b.goal=choose(b);
  }
  if (!b.goal || !R.canUse(b.d,b.goal)) {
    if (b.policy==='random') b.goal=null;
    return false;
  }
  return (b.delay-=dt)<=0;
}
function strike(b) {
  const ev=R.act(b.d,'you',b.goal,b.slot);
  if (ev.bis) b.bar=Math.max(b.bar,R.BIS_REFILL);
  b.goal=null; b.delay=0;
  return ev;
}
function disrupt(ev,y) {
  if(drain && ev.move==='sfuttuta' && y.sciatu>0) y.sciatu--;
}
function street(tier,lv,policy,moves,type) {
  const k=tier-1, types=Array.from({length:STREET.gang[k]},(_,i)=>i?pick(R.FOE_TYPES):type);
  const d=R.createDuel(type,{danger:tier,types,foes:types.length,moves,perks:stats[lv]});
  // Pressure experiment shortens NPC recharge, leaves easy streets alone.
  const pace=pressure && tier>=3 ? 0.75 : 1;
  const b=bot(d,policy), bars=types.map(()=>0.05+roll()*0.25), pending=[];
  let busy=0,lastMine=false,join=4+roll()*4,time=0;
  while(!d.over && time<240) {
    time+=dt;
    const ready=tick(b);
    for (const f of d.foes) {
      if(f.down) continue;
      if(f.sciatu<R.SCIATU_MAX && (bars[f.k]+=dt/(pace*f.atb))>=1) { bars[f.k]-=1;R.fill(d,f.k); }
      if(f.sciatu && !pending.includes(f.k) && R.foeCan(d,f.k)) pending.push(f.k);
    }
    if((busy-=dt)>0) continue;
    if(time>=join) {
      join=time+(8+roll()*6)*(tier===5?0.65:1);
      if(bars.length<Math.min(STREET.total[k],types.length+STREET.cap[k]) && roll()<STREET.join[k] && R.addFoe(d,pick(R.FOE_TYPES))>=0) bars.push(0);
    }
    while(pending.length && !R.foeCan(d,pending[0])) pending.shift();
    if(ready && (!lastMine || !pending.length)) {
      const ev=strike(b);disrupt(ev,d.foes[ev.i]);busy=1.5;lastMine=true;
    } else if(pending.length) {
      const i=pending.shift(),ev=R.act(d,'them',null,i);
      if(ev.bis) bars[i]=Math.max(bars[i],R.BIS_REFILL);
      disrupt(ev,d.you);R.guard(d,ev,'strong');busy=2;lastMine=false;
    }
  }
  return [d.over==='you',time,!d.over];
}
function duel(lv,otherLv,policy,other,a,b) {
  const make=(n,m,moves,p)=>bot(R.createDuel('rivale',{rival:{max:40+stats[m].pac},perks:stats[n],moves}),p);
  const pair=[make(lv,otherLv,a,policy),make(otherLv,lv,b,other)];
  let time=0,busy=0;
  while(time<180) {
    time+=dt;
    const x=tick(pair[0]),y=tick(pair[1]);
    if ((busy-=dt)>0 || !(x||y)) continue;
    const i=x&&y?+(roll()<0.5):+y;
    const ev=strike(pair[i]),dst=pair[1-i].d;
    if (!ev.self) {
      assert.equal(ev.hits.reduce((a,b)=>a+b,0),ev.total);
      let push=R.MOVES[ev.move].push||0;
      if(ev.repeat) push=noPush?0:Math.min(push,cap);
      const hit=R.actRemote(dst,0,ev.move,ev.hits,push);
      disrupt(ev,dst.you);R.guard(dst,hit,'strong');
      if(dst.over) return [i===0,time,false];
    }
    // A remote KO and a heal both use the receiver's actual health.
    for(const j of [0,1]) pair[j].d.foes[0].pac=pair[1-j].d.you.pac;
    busy=1.6;
  }
  return [false,time,true];
}
const policies=['plan','random','counter','attack','defend','save','adaptive',...starter];
let cell=0;
function run(v,mode,lv,opponent,policy,kit,type='-') {
  const index=cell++;
  if(index%workers!==shard) return;
  let wins=0,secs=0,timeouts=0;
  for(let r=0;r<N;r++) {
    seed=(Math.imul(1+r,0x9e3779b1)^Math.imul(1+index%size,0x85ebca6b))||1;
    const a=kit==='bothDraw'?deck():starter;
    const b=kit==='starter'?starter:deck();
    const [win,t,timeout]=mode==='npc'?street(opponent,lv,policy,a,type):duel(lv,opponent,policy,mode,a,b);
    wins+=+win;secs+=t;timeouts+=+timeout;
  }
  console.log([v,mode,lv,opponent,policy,kit,type,N,wins,timeouts,(secs/N).toFixed(2)].join(','));
}
const extra=['random','plan','gold','counter','adaptive','attack','defend','taliata'];
const size=sweep ? 3*2*4 : stress ? 5*3*extra.length+3*5*extra.length : 5*3*policies.length+3*2*(2*policies.length+7)+4*3;
for(const v of variants) {
  R=await rules(v);drain=['drain','symmetric'].includes(v);
  const first=cell;
  noPush=['noPush','pressure'].includes(v);
  pressure=v==='pressure';
  cap=sweep ? Number(v.slice(3)) : Infinity;
  if (sweep) {
    for(const lv of [1,5,10]) for(const other of ['random','plan'])
      for(const p of ['taliata','defend','gold','counter']) run(v,other,lv,lv,p,'starter');
    assert.equal(cell-first,size);
    continue;
  }
  if (stress) {
    for(const {level,recommended} of R.DISTRICTS) for(const type of R.FOE_TYPES)
      for(const p of extra) run(v,'npc',recommended,level,p,'starter',type);
    for(const lv of [1,5,10]) for(const other of ['random','plan','gold','counter','adaptive'])
      for(const p of extra) run(v,other,lv,lv,p,'starter');
    assert.equal(cell-first,size);
    continue;
  }
  for(const {level,recommended} of R.DISTRICTS) for(const type of R.FOE_TYPES)
    for(const p of policies) run(v,'npc',recommended,level,p,'starter',type);
  for(const lv of [1,5,10]) for(const other of ['plan','random']) {
    for(const kit of ['starter','enemyDraw']) for(const p of policies) run(v,other,lv,lv,p,kit);
    for(const p of policies.slice(0,7)) run(v,other,lv,lv,p,'bothDraw');
  }
  for(const [a,b] of [[3,5],[5,3],[5,7],[7,5]]) for(const p of ['random','counter','adaptive']) run(v,'random',a,b,p,'starter');
  assert.equal(cell-first,size);
}
