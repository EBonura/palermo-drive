import {createRequire} from 'node:module';
import fs from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {queueCoverage,queueSplit} from './queue-split.mjs';
import {startServer} from '../build/serve.mjs';
import {CHROME,GPU_ARGS} from '../build/browser.mjs';
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
// Local reproduction of the night queue at Piazza Marina. The two cold
// starts are estimates from the observed duration of the first holds.
// Only traffic time is stepped. Walkers and streaming use the real browser.
// No sockets, outgoing game events, or changes to files in the build.
// node tools/bench/marina-queue.mjs dist-stg [30] [24] [--same-start]
// --exchange=parked|moving exchanges the built street-event suffix, never a
// state snapshot. Both cars stay put to isolate the pose send budget.
// --diverged lets the first browser drive the simulation alone for 3 s
// before the second joins, then scores a full 24 s. Combine with --rush
// for the busy junction. Run --exchange=control to isolate local recovery.
// --inspect=998458172 includes a single vehicle trace, even during warm-up.
// --exchange=control uses the same barriers and drops all event data.
// --same-start is a separate control. Also report the staggered result.
const args=process.argv.slice(2);
const [root,fps='30',fps2=fps]=args.filter(x=>!x.startsWith('--'));
const exchange=args.find(x=>x.startsWith('--exchange='))?.slice(11);
const inspect=args.find(x=>x.startsWith('--inspect='))?.slice(10);
if(inspect!==undefined)assert.ok(/^\d+$/.test(inspect)&&Number(inspect)<=0xffffffff,'Specify a street ID');
assert.ok(exchange===undefined || ['control','parked','moving'].includes(exchange),'Use --exchange=control|parked|moving');
assert.ok(root,'Pass a local built game directory');
for(const rate of [fps,fps2])assert.ok(Number(rate)>=10&&Number(rate)<=60);
const js=fs.readdirSync(root+'/js').find(x=>/^app\..+\.js$/.test(x));
let app=fs.readFileSync(root+'/js/'+js,'utf8');
function patch(p,r){const a=app.replace(p,r);assert.notEqual(a===app,true,String(p));app=a;}
patch(/streetPeers:\(\)=>\([^,]*?\.streetPeers\(\)\)\?\?\[\]/,'streetPeers:()=>window.rp.peers');
patch(/sharedHour:\(\)=>[^,]*?\.hour:null/,'sharedHour:()=>window.rp.t%720000/30000');
patch(/function (\w+)\(\)\{return \w+\.ready\?\w+\.read\(performance\.now\(\)\):Number\.isFinite\(\w+\)\?\w+\+performance\.now\(\):Date\.now\(\)\+\w+\}/,'function $1(){return window.rp.t}');
// p2p=off skips the lazy online module. Expose only the compiled event
// factory and initialise its dependencies on demand in the intercepted copy.
if(exchange && exchange!=='control'){
 const factory=/function ([\w$]+)\(\{traffic:[\w$]+,pedestrians:[\w$]+,props:[\w$]+,others:[\w$]+,car:[\w$]+,active:[\w$]+,onHorn:/.exec(app);
 assert.ok(factory,'Cannot find built streetEvents');
 const init=/\}var [\w$,]+,([\w$]+)=[\w$]+\(\(\)=>\{/.exec(app.slice(factory.index));
 assert.ok(init,'Cannot find built streetEvents module initializer');
 patch(factory[0],()=>`window.rp.createEvents=opts=>(${init[1]}(),${factory[1]}(opts));`+factory[0]);
}
// A barrier for each 100 ms simulation interval prevents the faster browser
// from getting ahead. Only serialised bytes (or null for no pose) cross it.
const rounds=new Map();
function swap(i,round,packet){
 if(packet!==null)assert.ok(packet.length<=32&&packet.length%8===0,'Invalid street suffix');
 return new Promise(resolve=>{
   const waiting=rounds.get(round);
   if(!waiting){rounds.set(round,{i,packet,resolve});return;}
   assert.notEqual(i,waiting.i);
   rounds.delete(round);
   waiting.resolve(packet);
   resolve(waiting.packet);
 });
}
// The second window is anchored to the 21 December 13:53 UTC live
// outlier. It reproduces the shared timetable, not the exact join history.
const rush=args.includes('--rush');
const start=rush?1797861193713.55:1797848646777.85;
const initial=[start-7650.4,start-6906.05];
if(process.argv.includes('--same-start'))initial[1]=initial[0];
const diverged=args.includes('--diverged');
if(diverged){
 assert.ok(exchange && !args.includes('--same-start'),'Use --diverged with --exchange and staggered starts');
 initial[1]=initial[0]+3000;
}
const end=start+(rush||diverged?24000:9000);
const server=await startServer(resolve(root),resolve(root));
const origin='http://127.0.0.1:'+server.port;
const browser=await pp.launch({executablePath:CHROME,args:[...GPU_ARGS,'--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const errors=[];
async function client(i){
 const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
 page.on('pageerror',e=>{if(errors.length<4)errors.push(e.stack || e.message)});await page.setViewport(i?{width:844,height:390,isMobile:true,hasTouch:true}:{width:640,height:360});
 await page.setRequestInterception(true);
 page.on('request',req=>{
   const u=new URL(req.url());
   if(u.origin!==origin&&!['data:','blob:'].includes(u.protocol))return void req.abort();
   if(exchange && u.origin===origin && u.pathname==='/__local_pair'){
    const [round,packet]=JSON.parse(req.postData());
    return void swap(i,round,packet).then(reply=>req.respond({status:200,contentType:'application/json',body:JSON.stringify(reply)}));
   }
   if(u.pathname==='/js/'+js)return void req.respond({status:200,contentType:'application/javascript',body:app});
   void req.continue();
 });
 const th=-1.929,at=j=>[606+j*5*Math.cos(th),-195-j*5*Math.sin(th),th];
 await page.evaluateOnNewDocument(([t,start,end,step,peer,mode,join,i,watch,solo])=>{
  const rp=window.rp={t,peers:[{x:peer[0],z:peer[1],th:peer[2],h:0,vehicle:"lapa",shown:!solo || t>=join,away:false}],trace:[]};
  Date.now=()=>Math.floor(rp.t);
  window.WebSocket=class{constructor(){throw Error('Socket prohibited')}};
  Object.defineProperty(navigator,'doNotTrack',{get:()=> '1'});
  localStorage.setItem('palermoDrive.onboard.v1','1');
  let wire,round=0,lastPose=-Infinity,checkRepairAt=0;
  function send(g,ms){
   const p=rp.peers[0];
   if(!wire){
    // Both have opted in before the first shared pose. Keep the actual
    // peer object in the map for authority and sender identity checks.
    Object.assign(p,{handle:2-i,lastRx:ms,parked:mode==='parked'});
    wire=rp.createEvents({traffic:g.traffic,car:g.car,active:()=>true,
     handle:()=>i+1,others:new Map([[p.handle,p]]),now:()=>rp.t-join});
    wire.enable(true);
    wire.sent(wire.pack(ms),ms,false);
    wire.observe(p,ms);
    rp.network={bytes:0,poses:0,early:0,batches:0,received:0,stats:wire.stats,reasons:g.traffic.junction?.stats};
   }
   const age=ms-lastPose, early=mode==='parked'&&age<10000;
   if(early && !wire.due(ms)){
    if(age<4000 || ms<checkRepairAt)return null;
    checkRepairAt=ms+4000;
   }
   const data=wire.pack(ms,early);
   if(early&&!data?.length)return null;
   lastPose=ms;
   wire.sent(data,ms,early);
   rp.network.poses++;
   if(early)rp.network.early++;
   if(!data?.length)return [];
   rp.network.batches++;
   rp.network.bytes+=data.length;
   return Array.from(data);
  }
  const loop=()=>{
   const g=window.game;
   // Only instrument this isolated browser. Include frames with no shared
   // step so that 30 Hz scheduling can be compared at different refresh rates.
   if(g?.traffic?.update && !rp.cost){
    rp.cost=[];
    const update=g.traffic.update;
    g.traffic.update=function(dt,cam){
     const at=performance.now();
     const result=update.call(this,dt,cam);
     if(rp.t>=start && !rp.done)rp.cost.push(performance.now()-at);
     return result;
    };
   }
   if(g?.traffic?.vehicles&&Math.hypot(g.car.x-606,g.car.z+195)<12&&[...window.__props?.jobs?.values()||[]].some(j=>j.t.i===1&&j.t.j===-1&&j.phase===3)){
    const list=g.traffic.vehicles.filter(c=>c.street&&!c.dead&&!c.fly);
    if(list.length>0){
     const v={};
     for(const c of list){
      if(!Number.isFinite(c.x)||!Number.isFinite(c.z)||!Number.isFinite(c.v)){
       rp.invalid={id:c.streetId,model:c.name,time:rp.t};
       rp.done=true;return;
      }
      v[c.streetId]=[c.x,c.z,c.name,c.path?.id,Math.round(c.sampleTime),!!c.parkingHold];
      if(watch!=null && c.streetId===Number(watch)){
       v[c.streetId].push(c.v,c.freeSpeed,c.parkingGap,c.queueSent,c.parkingHold?.awaitingGap===true);
      }
      if(solo && Number.isFinite(c.queueSent))v[c.streetId][9]=c.queueSent;
     }
     if(mode && rp.t>=join+round*100 && join+round*100<end){
      const ms=round*100;
      // This opt-in test blocks both isolated renderers only at the
      // rendezvous. Async callbacks would let scenery and pedestrians
      // advance while traffic is frozen, creating artificial drift.
      const req=new XMLHttpRequest();
      req.open('POST','/__local_pair',false);
      req.send(JSON.stringify([round++,mode==='control'?null:send(g,ms)]));
      const incoming=JSON.parse(req.responseText);
      if(incoming!==null){
       const p=rp.peers[0];
       p.lastRx=ms;
       wire.observe(p,ms);
       if(incoming.length){
        if(!wire.receive(p,Uint8Array.from(incoming),ms))throw Error('Peer rejected street frame');
        rp.network.received+=incoming.length;
       }
      }
     }
     rp.trace.push({time:rp.t,v});
     if(rp.t>=end){rp.done=true;return;}
     rp.t=t+step*rp.trace.length;
     if(solo && rp.t>=join)rp.peers[0].shown=true;
    }
   }
   requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
 },[initial[i],start,end,1000/Number(i?fps2:fps),at(1-i),exchange,initial[1],i,inspect,diverged]);
 await page.goto(origin+'/?play&debug&streets=on&p2p=off&cloud=off&help=0&at='+at(i).join(','),{waitUntil:'domcontentloaded'});
 try{await page.waitForFunction(()=>window.rp.done,{timeout:70000,polling:500});}
 catch(e){console.error(errors.slice(-2),await page.evaluate(()=>[rp.t,rp.trace.length,!!window.game?.traffic,window.game?.car?.x,window.__props?.jobs?.size]));throw e;}
 const {trace,cost,invalid,network}=await page.evaluate(()=>({trace:rp.trace,cost:rp.cost,invalid:rp.invalid,network:rp.network}));
 await ctx.close();
 assert.equal(invalid,undefined,JSON.stringify(invalid));
 assert.ok(cost?.length,'No measured traffic updates');
 cost.sort((a,b)=>a-b);
 return {trace,network,timing:{frames:cost.length,meanMs:cost.reduce((a,b)=>a+b,0)/cost.length,p95Ms:cost[Math.floor(.95*cost.length)]}};
}
function compare(a,b,firstSplit){
 const errors=[];
 let missing=0,worst;
 for(const row of a){
   const n=b.findIndex(r=>r.time>=row.time);
   if(n<1)continue;
   const l=b[n-1],r=b[n],t=(row.time-l.time)/(r.time-l.time);
   for(const [id,[x,z,model]] of Object.entries(row.v)){
     if(Math.hypot(x-606,z+195)>115)continue;
     const before=l.v[id],after=r.v[id];
     if(!before||!after){missing++;continue;}
     assert.ok(before[2]===model && after[2]===model);
     const gap=Math.hypot(before[0]+(after[0]-before[0])*t-x,before[1]+(after[1]-before[1])*t-z);
     assert.ok(Number.isFinite(gap));
     errors.push(gap);
     if(firstSplit && gap>3 && row.time<(firstSplit.get(id)??Infinity))firstSplit.set(id,row.time);
     if(!worst||gap>worst.gap)worst={gap,id,model,ms:Math.round(row.time-start)};
   }
 }
 assert.ok(errors.length,'No paired traffic');
 errors.sort((a,b)=>a-b);
 return {paired:errors.length,missing,p95:errors[Math.floor(.95*(errors.length-1))],worst};
}
try{
 const traces=await Promise.all([client(0),client(1)]);
 assert.deepEqual(errors,[]);
 if(inspect!=null){
   const fields=['msFromJoin','x','z','model','path','routeMs','held','speed','freeSpeed','gap','sentMs','awaitingGap'];
   const clients=traces.map(({trace})=>trace.filter(r=>r.v[inspect])
     .map(r=>[Math.round(r.time-initial[1]),...r.v[inspect]]));
   assert.ok(clients.every(rows=>rows.length),'Vehicle absent on at least one client');
   console.log(JSON.stringify({inspect,fields,clients}));
 }
 if(exchange){
  assert.equal(rounds.size,0,'Unpaired swap');
  if(exchange!=='control')for(let i=0;i<2;i++){
   const sent=traces[i].network;
   assert.ok(sent.poses>0 && sent.bytes<=sent.poses*32);
   assert.equal(sent.bytes,traces[1-i].network.received);
   console.log(JSON.stringify({exchange,handle:i+1,...sent}));
  }
 }
 const [a,b]=traces.map(({trace})=>trace.filter(r=>r.time>=start));
 const splits=diverged?new Map():null;
 const results=[compare(a,b,splits),compare(b,a,splits)];
 if(diverged){
   const worst=results.reduce((l,r)=>l.worst.gap>=r.worst.gap?l:r).worst.id;
   // queueSent uses the harness clock in milliseconds since rendezvous.
   // Convert the local rows to the same diagnostic shape as staging.
   const diagnostic=rows=>rows.map(({time,v})=>({
     time,now:time-initial[1],v:Object.fromEntries(Object.entries(v).map(([id,c])=>
       [id,[...c.slice(0,6),null,c[9]]]))
   }));
   const left=diagnostic(a),right=diagnostic(b);
   const [x,y]=[a,b].map(rows=>rows.filter(r=>r.time>=end-6000));
   console.log(JSON.stringify({diverged:true,uniqueOver3m:splits.size,
     ...queueCoverage(left,right,splits,worst),split:queueSplit(left,right,worst),
     finalSixSeconds:[compare(x,y),compare(y,x)]}));
 }
 console.log(JSON.stringify({fps,fps2,exchange,start,startSkewMs:initial[1]-initial[0],results,timing:traces.map(t=>t.timing)}));
 // An opt-in diagnostic only. Keep the same positional thresholds as live QA.
 if(results.some(r=>r.missing>r.paired/3||r.p95>3||r.worst.gap>=8))process.exitCode=1;
}finally{await browser.close();server.server.close();}
