// Use --root dist-sync for local tests or --root dist-stg --stg 1 for staging only.
import { start, player, sleep, until, arg } from './lib.mjs';
import assert from 'node:assert/strict';
// The simulator in relaysim.mjs only stands in for the relay's basics: it doesn't pass the fleet from player to player, so shared traffic needs the real one.
if(arg('stg','0')!=='1'&&!arg('relay',''))throw new Error('run it with --relay ws://127.0.0.1:<port>/r, a wrangler dev of relay-worker/ on this machine');
const h=await start();
const [x,z]=arg('at','160,-190').split(',').map(Number);
const staged=arg('stg','0')==='1';
const spawn=(name,dx,phone)=>player(h,{...(staged?{relay:''}:{}),name,x:x+dx,z,isolated:true,phone,cpu:phone?2:1,extra:'at='+(x+dx)+','+z+',0&weather=clear&time=13&fixres&bump=off'});
const snapshot=P=>P.page.evaluate(([x,z])=>{
  const {traffic}=game, d=__peds, n=__p2p;
  const actors={};
  for(const v of traffic.vehicles)if(v.street && !v.dead && !v.fly)actors['v'+v.streetId]=[v.x,v.z,v.name,v.v,v.lag,v.pace,v.path?.id,v.route?.[0]?.id,v.stranded,v.down];
  for(let i=0;i<d.N.n;i++)if(d.streetIds[i] && d.ST[i]<4) actors['p'+d.streetIds[i]]=[d.X[i],d.Z[i],d.VAR[i],d.V[i]];
  return {actors,tm:performance.timeOrigin+performance.now(),net:n.streetStats,enabled:n.sharedStreets(),peers:n.peers.size,clock:n.streetClock?.(),threw:n.stats.threw};
},[x,z]);
const dist=v=>Math.hypot(v[0]-x,v[1]-z);
const pct=(a,q)=>a.sort((x,y)=>x-y)[Math.floor(q*a.length)];
async function compare(A,B){
  const [a,b]=await Promise.all([snapshot(A),snapshot(B)]);
  console.log('counts',Object.keys(a.actors).length,Object.keys(b.actors).length,a.enabled,b.enabled);console.log('Clocks',a.clock,b.clock,'time between reads',Math.round(a.tm-b.tm),'peers',a.peers,b.peers);
  assert.ok(Math.abs(a.clock.time-b.clock.time-(a.tm-b.tm))<180,'clock drift');
  for (const type of ['v','p']) {
    const keys=Object.keys(a.actors).filter(k=>k[0]===type && dist(a.actors[k])<(type==='p'?60:115));
    const common=keys.filter(k=>b.actors[k]);
    const errors=common.map(k=>Math.hypot(a.actors[k][0]-b.actors[k][0],a.actors[k][1]-b.actors[k][1]));
    for(let i=0;i<common.length;i++) if(errors[i]>2 && type==='v') console.log('outlier',common[i],JSON.stringify([a.actors[common[i]],b.actors[common[i]]]));
    const mismatches=common.filter(k=>a.actors[k][2]!==b.actors[k][2]);
    console.log(type,keys.length,common.length,'model mismatches',mismatches.length,'median/p95/worst m',[.5,.95,.999].map(q=>pct(errors,q)?.toFixed(2)));
    assert.ok(common.length && common.length>=keys.length*.75);
    assert.equal(mismatches.length,0);
    if(type==='v')assert.ok(Math.max(...errors)<8,'individual car divergence');
    assert.ok(pct(errors,.95)<(type==='v'?3:1.5),type+' position drift above tolerance');
  }
  return [a,b];
}
try {
  const A=await spawn('Lina',0,false), B=await spawn('Paolo',6,true);
  await sleep(4500);
  if(staged) assert.match((await A.page.evaluate(()=>__p2p.relay().url)),/^wss:\/\/relay-stg\.palermo-drive\.it\/r$/);
  const [a,b]=await compare(A,B);
  assert.ok(a.enabled && b.enabled && a.peers && b.peers);
  let wreck;
  for(const type of ['p','v','taken']){
    const [one,two]=await Promise.all([snapshot(A),snapshot(B)]);
    const keys=Object.keys(one.actors).filter(k=>k[0]===(type==='p'?'p':'v')&&two.actors[k]).sort((a,b)=>dist(one.actors[a])-dist(one.actors[b]));
    console.log(type,'closest',keys[0],dist(one.actors[keys[0]]));
    const id=Number(keys[0].slice(1));
    if(type==="v")wreck=keys[0];
    const sent=await A.page.evaluate(([type,id])=>{
      if(type==='p'){
        const d=__peds, i=d.streetIds.indexOf(id);
        if(i<0)return false;
        d.knock(i,1,0,true);
        return d.ST[i]===4;
      }
      const tr=game.traffic,v=tr.debug.lanes.active.get(id);
      if(!v)return false;
      // Put the hitter beside the selected target, even on streets where
      // the nearest moving vehicle is outside the anti-spoof radius.
      game.car.x=v.x-4;game.car.z=v.z;
      return !!(type==='v'?tr.yeet(v,v.x-1,v.z,8.5,true):tr.takeVehicle(v));
    },[type,id]);
    assert.ok(sent);
    const received=await until(()=>B.page.evaluate(([type,id])=>{
      if(type==='p'){
        const d=__peds,i=d.streetIds.indexOf(id);
        return i>=0 && d.ST[i]===4 && d.HOP[i]>.05;
      }
      const v=game.traffic.debug.lanes.active.get(id);
      return type==='v'?!!v?.fly:!v;
    },[type,id]),2400,35);
    const [aa,bb]=await Promise.all([snapshot(A),snapshot(B)]);
    console.log(type,received,'sent',aa.net.sent,'applied',bb.net.applied,'ignored',bb.net.ignored);
    assert.ok(received && bb.net.applied>two.net.applied);
    await sleep(1150);
  }
  // Change a device's wall clock mid-session and stall its event loop.
  await B.page.evaluate(()=>{
    const now=Date.now;
    Date.now=()=>now()+300000;
    const until=performance.now()+700;
    while(performance.now()<until){}
  });
  await sleep(5500);
  const after=await compare(A,B);
  for(const client of after)assert.ok(client.actors[wreck]?.[8],"wreck should stay off its route");
  for(const P of [A,B]){
    const s=await snapshot(P);
    assert.ok(s.clock.samples>0 || s.clock.provisional);
    assert.equal(s.threw,0);assert.deepEqual(P.errs.filter(e=>!/ERR_|Failed to load/.test(e)),[]);
  }
}finally{await h.close();}
