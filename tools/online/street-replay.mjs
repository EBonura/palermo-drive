// Reproduce a late join against the local relay. The same epoch lets two
// builds see the same departures and lights. Page load and CPU timing are real.
// node tools/online/street-replay.mjs --root dist-sync --scene krust --out /tmp/krust.json
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {start, player, sleep, arg} from './lib.mjs';

const locations={centre:[160,-190],krust:[-729.6,-944.3],resuttana:[-2440.5,-4244.8],barbera:[-1624,-3966]};
const scene=arg('scene','centre'), epoch=Number(arg('epoch','1797725715000'));
const count=Number(arg('samples','16')), delay=Number(arg('join','12500'));
assert.ok(Object.hasOwn(locations,scene) && !arg('relay',''), 'Choose a known scene and the built-in simulator');
assert.ok(Number.isSafeInteger(epoch) && epoch>1700000000000 && epoch<4102444800000);
assert.ok(Number.isInteger(count) && count>0 && Number.isFinite(delay) && delay>=0);
const [x,z]=locations[scene], startAt=Date.now();
// Only shift the two timestamps in relay clock messages. Leave the browser,
// rate limits, watchdogs and network timers on the real wall clock.
const h=await start({sim:{streetOffsetMs:epoch-startAt}});
const spawn=(name,dx,phone)=>player(h,{name,x:x+dx,z,isolated:true,phone,cpu:phone?2:1,
  extra:'at='+(x+dx)+','+z+',0&weather=clear&time=13&fixres&bump=off'});
const snapshot=p=>p.page.evaluate(()=>{
  const cars={},walkers={}, d=window.__peds,n=window.__p2p;
  for(const v of window.game.traffic.vehicles){
    if(v.street && !v.dead && !v.fly)cars[v.streetId]=[v.x,v.z,v.name,v.path?.id,v.sampleTime,v.parkingHold?.debt,
      v.parkingHold?.since,v.path?.slots,v.path?.gap,v.v,v.swerve,v.driverOut===true,v.parkingGap];
  }
  for(let i=0;i<d.N.n;i++)if(d.streetIds[i] && d.ST[i]<4)walkers[d.streetIds[i]]=[d.X[i],d.Z[i],d.VAR[i]];
  return {cars,walkers,queueSeeds:n.streetStats.queueSeeds,queueTx:n.streetStats.queueTx,queueRx:n.streetStats.queueRx,at:performance.timeOrigin+performance.now(),street:n.streetClock().time,
    online:n.sharedStreets() && n.peers.size>0 && !n.stats.threw};
});
function compare(a,b,radius,p95Limit,maxLimit){
  let seen=0,wrongModel=0;
  const matches=[];
  for(const [id,left] of Object.entries(a)){
    if(Math.hypot(left[0]-x,left[1]-z)>=radius)continue;
    seen++;
    const right=b[id];
    if(!right)continue;
    if(left[2]!==right[2])wrongModel++;
    const metres=Math.hypot(left[0]-right[0],left[1]-right[1]);
    matches.push({id,metres,left,right});
  }
  matches.sort((a,b)=>a.metres-b.metres);
  const common=matches.length, p95=matches[Math.floor(common*.95)]?.metres, worst=matches.at(-1)?.metres;
  return {seen,common,wrongModel,p95,worst,over3:matches.filter(r=>r.metres>3).length,
    pass:common>0 && common>=seen*.75 && !wrongModel && p95<p95Limit && worst<maxLimit,
    // Keep the matched car positions to replay both screens in the review.
    matches:radius===115?matches:undefined};
}
try{
  // The first browser can take several seconds to boot. Start the second
  // independently so --join 0 measures two concurrent loads.
  const launch=Date.now();
  let joined;
  const [A,B]=await Promise.all([
    spawn('Lina',0,false),
    (async()=>{
      if(delay>0)await sleep(Math.max(0,launch+delay-Date.now()));
      joined=Date.now()-launch;
      return spawn('Paolo',6,true);
    })()
  ]);
  const frames=[];
  // Give the second device time to materialise its first traffic and keep
  // sampling after a failure. One early match can hide a later queue split.
  const first=Math.max(launch+delay+11000,Date.now()+4500);
  for(let i=0;i<count;i++){
    await sleep(Math.max(0,first+1300*i-Date.now()));
    const [a,b]=await Promise.all([snapshot(A),snapshot(B)]);
    const skew=a.at-b.at, clockError=a.street-b.street-skew;
    const valid=a.online && b.online && Math.abs(clockError)<180 && Math.abs(skew)<180;
    frames.push({valid,skew,clockError,queueSeeds:a.queueSeeds+b.queueSeeds,queueTx:a.queueTx+b.queueTx,queueRx:a.queueRx+b.queueRx,elapsed:a.street-epoch,cars:compare(a.cars,b.cars,115,3,8),
      walkers:compare(a.walkers,b.walkers,60,1.5,Infinity)});
  }
  const summary={scene,epoch,requestedDelay:delay,joined,count,queueSeeds:frames.at(-1).queueSeeds,queueTx:frames.at(-1).queueTx,queueRx:frames.at(-1).queueRx,valid:frames.filter(f=>f.valid).length,relay:h.relay.stats()};
  for(const kind of ['cars','walkers']){
    let seen=0,common=0,over3=0,passed=0;
    for(const f of frames){
      if(!f.valid)continue;
      const c=f[kind];
      seen+=c.seen;common+=c.common;over3+=c.over3;
      if(c.pass)passed++;
    }
    summary[kind]={seen,common,over3,passed};
  }
  console.log(JSON.stringify(summary));
  if(arg('out'))writeFileSync(arg('out'),JSON.stringify({...summary,frames}));
  assert.equal(summary.valid,count,'disconnected peers or incompatible sample clocks');
  assert.equal(summary.walkers.passed,count,'walking identity or position drift');
  assert.equal(summary.cars.passed,count,'vehicle identity or position drift');
}finally{await h.close();}
