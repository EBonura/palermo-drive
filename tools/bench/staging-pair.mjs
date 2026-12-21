// Opt-in passive QA against the staging site only. Two isolated clients in
// staging's single room. No injected events, local relay or simulated peers.
// node tools/bench/staging-pair.mjs --live-stg [--long] [--site=Marina|Francia] [--pilot|--pilot-off] [--stagger=5000] [--cpu=4]
import { pilotCoverage, pilotFailures } from './pilot-metrics.mjs';
import { queueSplit, queueCoverage, queueRecovery } from './queue-split.mjs';
import { worldHour } from '../../src/core/world-hour.js';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const host='https://stg.palermo-drive.it', relay='wss://relay-stg.palermo-drive.it/r';
const control=process.argv.includes('--pilot-off');
assert.ok(!(control&&process.argv.includes('--pilot')),'Choose one pilot mode');
const pilot=control||process.argv.includes('--pilot');
const touchCpu=Number(process.argv.find(a=>a.startsWith('--cpu='))?.slice(6)??1);
assert.ok(Number.isFinite(touchCpu)&&touchCpu>=1&&touchCpu<=16,'Touch CPU slowdown must be 1–16');
const stagger=Number(process.argv.find(a=>a.startsWith('--stagger='))?.slice(10)??0);
assert.ok(Number.isSafeInteger(stagger)&&stagger>=0&&stagger<=60000,'Invalid stagger in milliseconds');
const duration=process.argv.includes('--long')?24000:5000;
const siteFilter=process.argv.find(a=>a.startsWith('--site='))?.slice(7);
const sites=[['Marina',606,-195,-1.929],['Francia',-3398.31,-4376.20,-1.178]]
  .filter(([name])=>siteFilter===undefined || siteFilter===name);
assert.ok(sites.length,'Unknown test site');
if (!process.argv.includes('--live-stg')) throw Error('Explicit --live-stg is required');
const version=await (await fetch(host+'/version.json')).json();
assert.match(version.name,/\.stg-/);
console.log(JSON.stringify(version));
const status=async()=> (await fetch('https://relay-stg.palermo-drive.it/status',{headers:{Origin:host}})).json();
const errors=new Map();
async function client(browser, i, x,z,th){
  const ctx=await browser.createBrowserContext();
  const page=await ctx.newPage();
  await page.setViewport(i?{width:844,height:390,isMobile:true,hasTouch:true}:{width:640,height:360});
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const url=new URL(r.url());
    if(url.origin===host || ['data:','blob:'].includes(url.protocol)) void r.continue();
    else void r.abort();
  });
  // Keep the first useful frames without logging the same exception on
  // every animation tick. A running browser clock can mask a frozen game.
  page.on('pageerror',e=>{
    const trace=(e.stack || e.message).split('\n').slice(0,6).join('\n');
    const key=[x,z,i?'touch':'desktop',trace].join(' ');
    errors.set(key,(errors.get(key) || 0)+1);
  });
  await page.evaluateOnNewDocument((relay,name,pilot)=>{
    Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'});
    // Reject any socket other than the staging relay before connection.
    const WS=window.WebSocket;
    const wire=pilot && (window.__pairWire={opens:0,closes:0,tx:0,rx:0,txBytes:0,rxBytes:0});
    window.WebSocket=class extends WS {
      constructor(url,...args) {
        if (String(url)!==relay) throw Error('unexpected relay');
        super(url,...args);
        if(wire){
          this.addEventListener('open',()=>wire.opens++);
          this.addEventListener('close',()=>wire.closes++);
          this.addEventListener('message',({data})=>{wire.rx++;wire.rxBytes+=data.byteLength});
          this.send=data=>{
            super.send(data);
            wire.tx++;wire.txBytes+=data.byteLength;
          };
        }
      }
    };
    localStorage.setItem('palermoDrive.onboard.v1','1');
    localStorage.setItem('palermoDrive.net.v1',JSON.stringify({name,offline:false}));
  },relay,'StgTest'+(i?'B':'A'),pilot);
  const at=[x+i*5*Math.cos(th),z-i*5*Math.sin(th),th];
  await page.goto(host+'/?play&debug&help=0&cloud=off&at='+at.join(',')+(control?'&pilot=off':''),{waitUntil:'domcontentloaded'});
  try{
    await page.waitForFunction(([x,z])=>window.game?.world && !document.querySelector('#loading:not(.gone)') && Math.hypot(game.car.x-x,game.car.z-z)<12 &&
        window.__p2p?.relay().ready && window.__peds && window.__props?.jobs &&
        [...__props.jobs.values()].some(j=>j.t.i===Math.floor(x/500)&&j.t.j===Math.floor(z/500)&&j.phase===3),
        {timeout:50000,polling:200},[x,z]);
  }catch(e){
    console.error(await page.evaluate(()=>[location.hostname,document.title,window.game?.world!=null,window.__p2p?.relay(),
      !!window.__peds,!!window.__props,window.game?.car.x,window.game?.car.z]),errors);
    throw e;
  }
  return {ctx,page};
}

function snapshot([x,z]){
  const n=__p2p, clock=n.streetClock(), tm=performance.timeOrigin+performance.now();
  const job=[...__props.jobs.values()].find(j=>j.t.i===Math.floor(x/500)&&j.t.j===Math.floor(z/500)&&j.phase===3);
  const parking=[],fixed=[];
  for(const c of job.colls){
    const entry=[c.slot,c.model,c.x0.toFixed(3),c.z0.toFixed(3),c.rot0.toFixed(3)];
    (c.slot?parking:fixed).push(entry.join('/'));
  }
  const r=n.relay();
  return {fixed,parking,info:{url:r.url,handle:r.handle,online:r.online,ready:r.ready,shown:n.peerInfo().filter(p=>p.shown).map(p=>p.handle),
    shared:n.sharedStreets(),visible:!document.hidden,clockSamples:clock.samples,provisional:clock.provisional,offset:clock.time-tm,threw:n.stats.threw}};
}

// Use the last simulation tick, not the wall time at which CDP reads it.
// Return only local samples. Evaluate the two traces at common tick times.
async function trace([x,z,duration,pilot]){
  const start=pilot && {...__p2p.pilot()}, wire=pilot && {...window.__pairWire};
  let changed=0,clockFallback=0;
  const started=performance.now();
  const d=__peds, frames=[], stop=performance.now()+duration;
  // Passive browser frame timing for the live pair. This is a desktop
  // browser with a touch viewport, not a physical phone GPU reading.
  const intervals=[];
  let last;
  function sample(t){
    if(last!==undefined)intervals.push(t-last);
    last=t;
    if(performance.now()<stop)requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  while(performance.now()<stop){
    await new Promise(resolve=>setTimeout(resolve,75));
    const room=__p2p.relay();
    if(room.online!==2||!room.ready||document.hidden||__p2p.stats.threw) throw Error('lost live staging pair');
    const tick=pilot && game.traffic.junction?.tick;
    const time=tick>0?tick*100/3:d.streetTime()*1000;
    if(pilot){
      if(!(tick>0))clockFallback++;
      const state=__p2p.pilot();
      if(state.zone!==start.zone || state.owner!==start.owner)changed++;
    }
    if(time===frames.at(-1)?.time)continue;
    const v={},p={};
    for(const car of game.traffic.vehicles){
      if(!car.street || car.dead || car.fly)continue;
      if(!Number.isFinite(car.x) || !Number.isFinite(car.z) || !Number.isFinite(car.v))
        throw Error('Invalid shared vehicle '+car.streetId+' '+car.name+' at '+car.x+','+car.z+' speed '+car.v);
      if(Math.hypot(car.x-x,car.z-z)<150)
        v[car.streetId]=[car.x,car.z,car.name,car.path?.id,Math.round(car.sampleTime),!!car.parkingHold,car.v,car.queueSent,car.departureMs,
          car.peerTick===time,car.path?.kind];
    }
    for(let i=0;i<d.N.n;i++)
      if(d.streetIds[i]&&d.ST[i]<4&&Math.hypot(d.X[i]-x,d.Z[i]-z)<85)
        p[d.streetIds[i]]=[d.X[i],d.Z[i],d.VAR[i]];
    frames.push({v,p,time,tick,now:performance.now()});
  }
  const elapsed=intervals.reduce((a,b)=>a+b,0);
  intervals.sort((a,b)=>a-b);
  let diagnostics;
  if(pilot){
    const total=window.__pairWire,seconds=(performance.now()-started)/1000;
    const delta=Object.fromEntries(Object.keys(wire).map(k=>[k,total[k]-wire[k]]));
    diagnostics={handle:__p2p.relay().handle,start,end:__p2p.pilot(),changed,clockFallback,
      bad:__p2p.stats.rxBad,dropped:__p2p.stats.rxDropped,total,delta,seconds,
      uploadsPerSecond:delta.tx/seconds,uploadBytesPerSecond:delta.txBytes/seconds};
  }
  return {frames,diagnostics,timing:{frames:intervals.length,fps:elapsed?Math.round(10000*intervals.length/elapsed)/10:null,
    p95:intervals[Math.floor(intervals.length*.95)]??null,over50:intervals.filter(t=>t>50).length}};
}
function compare(a,b,type,x,z){
  const radius=type==='p'?60:115;
  const errors=[], seen=new Set(), missing=new Set(), mismatches=new Set();
  // Count simultaneous corrections, not samples of the same stuck vehicle.
  // One normal pose has space for at most four individual clock records.
  let frames=0,unpaired=0,worst,peakOver3m=0,framesOverFour=0;
  const splitIds=new Map();
  for (const row of a){
    const i=b.findIndex(f=>f.time>=row.time);
    if(i<1) continue;
    const before=b[i-1],after=b[i];
    if(after.time-before.time>250)continue;
    const t=(row.time-before.time)/(after.time-before.time);
    frames++;
    let over=0;
    for(const [id,[px,pz,model]] of Object.entries(row[type])){
      if(Math.hypot(px-x,pz-z)>radius)continue;
      const l=before[type][id],r=after[type][id];
      if(!l||!r){missing.add(id);unpaired++;continue}
      seen.add(id);
      if(l[2]!==model||r[2]!==model)mismatches.add(id);
      const metres=Math.hypot(l[0]+t*(r[0]-l[0])-px,l[1]+t*(r[1]-l[1])-pz);
      assert.ok(Number.isFinite(metres),'invalid pose');
      errors.push(metres);
      if(type==='v' && metres>3){over++;if(!splitIds.has(id))splitIds.set(id,row.time);}
      if(metres>(type==='v'?2:1.5)&&(!worst||metres>worst.metres)){
        const a=row[type][id],b=t<.5?l:r;
        worst={metres,id,model,range:Math.round(Math.hypot(px-x,pz-z)),
          points:[[px,pz],b.slice(0,2)]};
        if(type==='v')Object.assign(worst,{route:[a[3],b[3]],routeTime:[a[4],b[4]],held:[a[5],b[5]]});
      }
    }
    peakOver3m=Math.max(peakOver3m,over);
    if(over>4)framesOverFour++;
  }
  errors.sort((a,b)=>a-b);
  const pct=q=>Number(errors[Math.floor((errors.length-1)*q)]?.toFixed(3));
  const pressure=type==='v'?{peakOver3m,framesOverFour,uniqueOver3m:splitIds.size,
    ...queueCoverage(a,b,splitIds,worst?.id),recovery:queueRecovery(a,b,splitIds)}:undefined;
  return {frames,radius,pressure,actors:seen.size,unmatched:[...missing].filter(id=>!seen.has(id)).length,
    paired:errors.length,unpaired,modelMismatch:mismatches.size,median:pct(.5),p95:pct(.95),max:pct(1),worst};
}
const browser=await puppeteer.launch({executablePath:CHROME,args:[...GPU_ARGS,'--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const failures=[];
try{
  for(const [site,x,z,th] of sites) {
    const occupancy=await status();
    assert.ok(occupancy.ok && occupancy.online===0,'Staging room occupied');
    const clients=stagger ? [await client(browser,0,x,z,th)] : await Promise.all([0,1].map(i=>client(browser,i,x,z,th)));
    try{
      if(stagger){
        await sleep(stagger);
        clients.push(await client(browser,1,x,z,th));
      }
      if(touchCpu!==1){
        // Keep loading and the desktop client at native speed.
        const cdp=await clients[1].page.createCDPSession();
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:touchCpu});
        console.log(JSON.stringify({site,touchCpu}));
      }
      await sleep(5500);
      const both=fn=>Promise.all(clients.map(c=>c.page.evaluate(fn,[x,z,duration,pilot])));
      const [A,B]=await both(snapshot);
      const info=[A.info,B.info];
      console.log(JSON.stringify({site,info}));
      for(const [i,r] of info.entries()){
        assert.ok(r.url===relay&&r.ready&&r.shared&&r.visible&&r.online===2&&r.threw===0);
        assert.ok(r.handle!==info[1-i].handle && r.shown.includes(info[1-i].handle));
      }
      if(info.some(r=>!(r.clockSamples>0||r.provisional)) || Math.abs(A.info.offset-B.info.offset)>=180)
        failures.push([site,'street clock']);
      const street={};
      for(const k of ['fixed','parking']){
        const match=JSON.stringify(A[k])===JSON.stringify(B[k]);
        street[k]=[A[k].length,B[k].length,match];
        if(!match){
          const i=A[k].findIndex((v,i)=>v!==B[k][i]);
          const sameSet=JSON.stringify(A[k].slice().sort())===JSON.stringify(B[k].slice().sort());
          console.log(JSON.stringify({site,category:k,sameSet,firstDifference:[A[k][i],B[k][i]]}));
        }
        if(!match||!A[k].length)failures.push([site,k]);
      }
      const [{frames:a,timing:desktop,diagnostics:left},{frames:b,timing:touch,diagnostics:right}]=await both(trace);
      if(pilot){
        const clients=[left,right],coverage=pilotCoverage(a,b,x,z);
        const issues=pilotFailures(clients,coverage,control);
        console.log(JSON.stringify({site,pilot:{control,stagger,clients,coverage,issues}}));
        for(const issue of issues)failures.push([site,issue]);
      }
      console.log(JSON.stringify({site,timing:{desktop,touch}}));
      const drift={};
      for(const k of ['p','v']){
        drift[k]=[compare(a,b,k,x,z),compare(b,a,k,x,z)];
        for (const r of drift[k]) if(r.frames<20||!r.paired||r.unpaired>r.paired/3||r.modelMismatch||
          r.p95>(k==='v'?3:1.5)||(k==='v'&&r.max>=8)) failures.push([site,k]);
      }
      // These diagnostics run only here in Node after each capture.
      const cut=Math.max(a.at(-1).time,b.at(-1).time)-6000;
      const tail=[a,b].map(rows=>rows.filter(row=>row.time>=cut));
      const lastSix=[compare(tail[0],tail[1],'v',x,z),compare(tail[1],tail[0],'v',x,z)];
      console.log(JSON.stringify({site,recovery:drift.v.map(r=>r.pressure.recovery),
        tailP95:Math.max(...lastSix.map(r=>r.p95)),tailPeak:Math.max(...lastSix.map(r=>r.max))}));
      const worst=drift.v.reduce((l,r)=>l.max>=r.max?l:r).worst;
      if(worst)console.log(JSON.stringify({site,split:queueSplit(a,b,worst.id)}));
      const queue=await both(()=>{
        const {queueTx,queueRx,queueSeeds,junctionTx,junctionRx,junctionChecks,junctionSeeds,junctionAligned}=__p2p.streetStats;
        return {queueTx,queueRx,queueSeeds,junctionTx,junctionRx,junctionChecks,junctionSeeds,junctionAligned,
          reasons:game.traffic.junction?.stats};
      });
      const hours=[a,b].map(rows=>[worldHour(rows[0]?.time),worldHour(rows.at(-1)?.time)]);
      console.log(JSON.stringify({site,street,drift,queue,hours,duration}));
    } finally { await Promise.all(clients.map(c=>c.ctx.close())); }
    if(site!==sites.at(-1)[0]) await sleep(1500);
  }
}finally{await browser.close()}
assert.deepEqual([...errors],[]);
assert.deepEqual(failures,[]);
