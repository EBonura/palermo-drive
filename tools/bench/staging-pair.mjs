// Opt-in passive QA against the staging site only. Two isolated clients in
// staging's single room. No injected events, local relay or simulated peers.
// node tools/bench/staging-pair.mjs --live-stg [--long] [--site=Marina|Francia] [--pilot|--pilot-off] [--stagger=5000] [--cpu=4] [--handoff|--ab|--ba] [--walk-trace]
import { absentTrips, pilotCoverage, pilotFailures } from './pilot-metrics.mjs';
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
const walks=process.argv.includes('--walk-trace');
const handoff=process.argv.includes('--handoff');
assert.ok(!handoff || (pilot&&!control),'A handoff needs --pilot');
const reverse=process.argv.includes('--ba');
const ab=reverse || process.argv.includes('--ab');
const touchCpu=Number(process.argv.find(a=>a.startsWith('--cpu='))?.slice(6)??1);
assert.ok(Number.isFinite(touchCpu)&&touchCpu>=1&&touchCpu<=16,'Touch CPU slowdown must be 1–16');
const stagger=Number(process.argv.find(a=>a.startsWith('--stagger='))?.slice(10)??0);
assert.ok(Number.isSafeInteger(stagger)&&stagger>=0&&stagger<=60000,'Invalid stagger in milliseconds');
assert.ok(!ab || (pilot&&!control&&!handoff&&stagger>0),'Use --pilot --stagger=5000 for the follower A/B');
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
    // Players this close to each other have one sender, the lowest handle.
    window.__pilot=()=>{const s=__p2p.pilot(),me=__p2p.relay().handle;
      return {...s,owner:s.publishing?me:s.sources?Math.min(...__p2p.peerInfo().filter(p=>p.shown).map(p=>p.handle)):0};};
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
          this.addEventListener('message',event=>{
            const data=event.data;
            wire.rx++;wire.rxBytes+=data.byteLength;
            // Optional receiver-only A/B. No socket changes, fabricated
            // frames, clock overrides or suppression of normal gameplay.
            if(window.__skipFleet && new Uint8Array(data)[0]===96){
              window.__missedFleet++;
              event.stopImmediatePropagation();
            }
          });
          this.send=data=>{
            super.send(data);
            wire.tx++;wire.txBytes+=data.byteLength;
          };
        }
      }
    };
    localStorage.setItem('palermoDrive.onboard.v1','1');
    localStorage.setItem('palermoDrive.net.v1',JSON.stringify({name,offline:false}));
  },relay,'StgTest'+['A','B','C'][i],pilot);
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
async function trace([x,z,duration,pilot,walks]){
  const start=pilot && {...__pilot()}, wire=pilot && {...window.__pairWire};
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
      const state=__pilot();
      if(state.owner!==start.owner)changed++;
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
      if(d.streetIds[i]&&d.ST[i]<4&&Math.hypot(d.X[i]-x,d.Z[i]-z)<85){
        const u=p[d.streetIds[i]]=[d.X[i],d.Z[i],d.VAR[i]];
        if(walks){
          const r=d.streetPaths[i];
          u.push(d.ST[i],d.RX[i],d.ACT[i],d.LEAVE[i],r?.dx,r?.dz,r?.travel,r?.speed,
            r?.pause,r?.parkingVersion,r?.blocked||0,!!r?.returnTo,!!r?.escape,
            r?.x,r?.z,r?.phase,r?.returnTo?.x,r?.returnTo?.z,r?.sideStep,d.V[i]);
        }
      }
    frames.push({v,p,time,tick,now:performance.now()});
  }
  const elapsed=intervals.reduce((a,b)=>a+b,0);
  intervals.sort((a,b)=>a-b);
  let diagnostics;
  if(pilot){
    const total=window.__pairWire,seconds=(performance.now()-started)/1000;
    const delta=Object.fromEntries(Object.keys(wire).map(k=>[k,total[k]-wire[k]]));
    diagnostics={handle:__p2p.relay().handle,start,end:__pilot(),changed,clockFallback,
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
  const splitIds=new Map(),walkGaps=new Map();
  let over15=0;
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
      if(type==='p' && walks && metres>1.5){
        over15++;
        let record=walkGaps.get(id);
        if(!record){
          record={id,gap:0,samples:0};
          walkGaps.set(id,record);
        }
        record.samples++;
        if(metres>record.gap)Object.assign(record,{gap:metres,tick:row.tick,a:row.p[id],b:t<.5?l:r});
      }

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
  if(type==='p' && walks)console.log(JSON.stringify({walkGaps:[...walkGaps.values()].sort((a,b)=>b.gap-a.gap).slice(0,10),count:walkGaps.size,over15}));
  return {frames,radius,pressure,actors:seen.size,unmatched:[...missing].filter(id=>!seen.has(id)).length,
    paired:errors.length,unpaired,modelMismatch:mismatches.size,median:pct(.5),p95:pct(.95),max:pct(1),worst};
}
// Remove the original publisher after two clients have actually applied its
// snapshots. The survivors must agree again without reopening either socket.
async function leaveFirst(clients,site){
  const read=()=>Promise.all(clients.map(c=>c.page.evaluate(()=>({
    ...__pilot(),handle:__p2p.relay().handle,seen:__p2p.peerInfo().filter(p=>p.shown).map(p=>p.handle),
    opens:__pairWire.opens,closes:__pairWire.closes
  }))));
  const before=await read(), initial=Math.min(...before.map(c=>c.handle));
  assert.equal((await status()).online,3);
  assert.ok(before.every(c=>c.seen.length===2 && c.owner===initial &&
    (c.handle===initial ? c.tx>0 : c.applied>0)),JSON.stringify(before));
  const start=Date.now();
  const [leaver]=clients.splice(before.findIndex(c=>c.handle===initial),1);
  await leaver.ctx.close();
  for(let i=0;i<50;i++){
    await sleep(100);
    const peers=await read();
    const next=Math.min(...peers.map(c=>c.handle));
    if(peers.every(c=>c.seen.length===1 && c.seen[0]===peers.find(b=>b!==c).handle &&
        c.owner===next && c.opens===1 && !c.closes &&
        (c.handle===next ? c.tx>0 : c.applied>before.find(b=>b.handle===c.handle).applied))){
      const ms=Date.now()-start;
      assert.equal((await status()).online,2);
      // ONLINE is a cached room total sent at most once per ten seconds.
      // Measure the actual takeover first, then require the HUD to catch up.
      await Promise.all(clients.map(c=>c.page.waitForFunction(()=>__p2p.relay().online===2,{timeout:22000})));
      console.log(JSON.stringify({site,handoff:{initial,next,ms,roomMs:Date.now()-start}}));
      return;
    }
  }
  assert.fail('No shared publisher after disconnect '+JSON.stringify(await read()));
}
// Measure applying peer snapshots vs local fallback on the same late join.
// Network receipt and the sender's work are common to both cases.
async function followerAB(reverse){
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const rows=[];
  const initial=__pilot().owner;
  if(!initial || initial===__p2p.relay().handle)throw Error('expected touch follower');
  // Keep the same wrapper across all windows. Measure the traffic update
  // separately from frame pacing, which also includes rendering and crowds.
  const traffic=game.traffic, update=traffic.update;
  let updates=0, trafficMs=0, vehicles=0;
  traffic.update=function(dt,camera){
    const started=performance.now();
    const result=update.call(this,dt,camera);
    trafficMs+=performance.now()-started;
    updates++;
    vehicles+=this.vehicles.length;
    return result;
  };
  try{
    for(const on of [!reverse,reverse,reverse,!reverse]){
      window.__skipFleet=!on;
      await wait(2200); // previously received clocks expire after 1600 ms
      window.__missedFleet=0;
      const start=__pilot(), intervals=[];
      let last=await new Promise(requestAnimationFrame);
      const t=last;
      updates=trafficMs=vehicles=0;
      while(last-t<5000){
        const now=await new Promise(requestAnimationFrame);
        intervals.push(now-last);last=now;
      }
      intervals.sort((a,b)=>a-b);
      const end=__pilot();
      if(__p2p.relay().online!==2 || end.owner!==initial || __p2p.stats.threw ||
          (on ? end.applied===start.applied : !window.__missedFleet || end.applied!==start.applied))
        throw Error('unexpected follower state');
      if(!updates)throw Error('Traffic update missing');
      rows.push({on,trafficMs,updates,vehicles:vehicles/updates,peds:__peds.N.n,frames:intervals.length,ms:last-t,p95:intervals[Math.floor(.95*intervals.length)],
        over50:intervals.filter(n=>n>50).length,applied:end.applied-start.applied,missed:window.__missedFleet});
    }
    return rows;
  }finally{window.__skipFleet=false;traffic.update=update}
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
      if(handoff){
        clients.push(await client(browser,2,x,z,th));
        await sleep(3500);
        await leaveFirst(clients,site);
      }
      if(touchCpu!==1){
        // Keep loading and the desktop client at native speed.
        const cdp=await clients[1].page.createCDPSession();
        await cdp.send('Emulation.setCPUThrottlingRate',{rate:touchCpu});
        console.log(JSON.stringify({site,touchCpu}));
      }
      await sleep(5500);
      const both=fn=>Promise.all(clients.map(c=>c.page.evaluate(fn,[x,z,duration,pilot,walks])));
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
        if(handoff)console.log(JSON.stringify({site,absences:[absentTrips(a,b,x,z),absentTrips(b,a,x,z)]}));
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
      if(ab)console.log(JSON.stringify({site,ab:await clients[1].page.evaluate(followerAB,reverse)}));
      if(handoff){
        await clients.pop().ctx.close();
        const page=clients[0].page;
        await page.waitForFunction(()=>!__p2p.peerInfo().some(p=>p.shown) && !__pilot().owner,{timeout:5000});
        assert.equal((await status()).online,1);
        const sent=await page.evaluate(()=>__pilot().tx);
        await sleep(2000);
        assert.equal(await page.evaluate(()=>__pilot().tx),sent,'continued sending traffic when alone');
        console.log(JSON.stringify({site,soloSilent:true}));
      }
    } finally { await Promise.all(clients.map(c=>c.ctx.close())); }
    if(site!==sites.at(-1)[0]) await sleep(1500);
  }
}finally{await browser.close()}
assert.deepEqual([...errors],[]);
assert.deepEqual(failures,[]);
