// Use --root dist-sync for local tests or --root dist-stg --stg 1 for staging only.
import { start, player, sleep, until, arg } from './lib.mjs';
import assert from 'node:assert/strict';
const h=await start();
const [x,z]=arg('at','160,-190').split(',').map(Number);
const staged=arg('stg','0')==='1';
const spawn=(name,dx,phone)=>player(h,{...(staged?{relay:''}:{}),name,x:x+dx,z,isolated:true,phone,cpu:phone?2:1,extra:'at='+(x+dx)+','+z+',0&weather=clear&time=13&fixres&bump=off'});
// Exercise the actual scheduled car, wire and observer. Inject the phases only
// on A so B cannot pass by independently simulating a confrontation.
try {
  const A=await spawn('Lina',0,false), B=await spawn('Paolo',6,true);
  await sleep(4300);
  const ids=await B.page.evaluate(()=>[...game.traffic.streetVehicles.keys()]);
  const key=await A.page.evaluate(ids=>{
    const {traffic,car}=game;
    const v=[...traffic.streetVehicles.values()].filter(v=>ids.includes(v.streetId)&&v.inLane&&v.path.end-v.sampleTime>8500&&!v.dead&&!v.fly&&
      ['panda','punto','smart','taxi','van'].includes(v.ty.model)).sort((a,b)=>Math.hypot(a.x-car.x,a.z-car.z)-Math.hypot(b.x-car.x,b.z-car.z))[0];
    if(!v)return null;
    game.placeAt(v.x+Math.sin(v.h)*5,v.z+Math.cos(v.h)*5,v.h);
    v.driverOut=true;
    traffic.onDriverPhase(v,1);
    return v.streetId;
  },ids);
  assert.ok(key!=null,'shared passenger vehicle');
  const inspect=(p,remote)=>p.page.evaluate(([key,remote])=>{
    const v=game.traffic.streetVehicles.get(key);
    const s=remote?game.traffic.driverScenes.watching.get(key):window.pdDriverEncounter();
    return {out:v?.driverOut,phase:s?.phase,x:v?.x,z:v?.z,who:remote?s?.actor?.appearanceId:Math.imul(v?.id+1,0x9E3779B1)>>>3,stats:__p2p.streetStats};
  },[key,remote]);
  const found=await until(async()=>{const a=await inspect(A,false),b=await inspect(B,true);
    return a.out&&b.out&&[a,b];},11500);
  if(!found)console.log('shared car',key,await inspect(A,false),await inspect(B,true));
  assert.ok(found);
  const [a,b]=found;
  assert.equal(a.who,b.who);assert.ok(a.who!=null);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.55);
  assert.equal(b.stats.driverTx,0);
  const publish=bits=>A.page.evaluate(([key,bits])=>{
    const v=game.traffic.streetVehicles.get(key);
    game.traffic.onDriverPhase(v,bits);if(!bits)v.driverOut=false;
  },[key,bits]);
  for(const [i,phase] of [[2,'warning'],[3,'angry'],[4,'returning']]){
    await publish(i);
    assert.ok(await until(async()=>(await inspect(B,true)).phase===phase,3800),phase);
  }
  await publish(0);
  assert.ok(await until(async()=>!(await inspect(B,true)).out,3500));
  const after=await inspect(B,true);
  console.log('received slots',after.stats.driverRx,'echoes',after.stats.driverTx);
  assert.ok(after.stats.driverRx>1&&after.stats.driverRx<=8);
  for(const P of [A,B])assert.deepEqual(P.errs.filter(e=>!/ERR_|Failed to load/.test(e)),[]);
}finally{await h.close();}
