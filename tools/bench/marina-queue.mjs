import {createRequire} from 'node:module';
import fs from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME,GPU_ARGS} from '../build/browser.mjs';
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
// Local reproduction of the night queue at Piazza Marina. The two cold
// starts are estimates from the observed duration of the first holds.
// Only traffic time is stepped. Walkers and streaming use the real browser.
// No sockets, outgoing game events, or changes to files in the build.
// node tools/bench/marina-queue.mjs dist-stg [30] [24] [--same-start]
// The control run shares a start tick. Always report the staggered result too.
const [root,fps='30',fps2=fps]=process.argv.slice(2);
assert.ok(root,'Pass a local built game directory');
for(const rate of [fps,fps2])assert.ok(Number(rate)>=10&&Number(rate)<=60);
const js=fs.readdirSync(root+'/js').find(x=>/^app\..+\.js$/.test(x));
let app=fs.readFileSync(root+'/js/'+js,'utf8');
function patch(p,r){const a=app.replace(p,r);assert.notEqual(a===app,true,String(p));app=a;}
patch(/streetPeers:\(\)=>\([^,]*?\.streetPeers\(\)\)\?\?\[\]/,'streetPeers:()=>window.rp.peers');
patch(/sharedHour:\(\)=>[^,]*?\.hour:null/,'sharedHour:()=>window.rp.t%720000/30000');
patch(/function (\w+)\(\)\{return \w+\.ready\?\w+\.read\(performance\.now\(\)\):Number\.isFinite\(\w+\)\?\w+\+performance\.now\(\):Date\.now\(\)\+\w+\}/,'function $1(){return window.rp.t}');
const initial=[1797848639127.4502, 1797848639871.8];
if(process.argv.includes('--same-start'))initial[1]=initial[0];
const start=1797848646777.85;
const end=start+9000;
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
   if(u.pathname==='/js/'+js)return void req.respond({status:200,contentType:'application/javascript',body:app});
   void req.continue();
 });
 const th=-1.929,at=j=>[606+j*5*Math.cos(th),-195-j*5*Math.sin(th),th];
 await page.evaluateOnNewDocument(([t,start,end,step,peer])=>{
  const rp=window.rp={t,peers:[{x:peer[0],z:peer[1],th:peer[2],h:0,vehicle:"lapa",shown:true,away:false}],trace:[]};
  Date.now=()=>Math.floor(rp.t);
  window.WebSocket=class{constructor(){throw Error('Socket prohibited')}};
  Object.defineProperty(navigator,'doNotTrack',{get:()=> '1'});
  localStorage.setItem('palermoDrive.onboard.v1','1');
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
     }
     rp.trace.push({time:rp.t,v});
     if(rp.t>=end){rp.done=true;return;}
     rp.t=t+step*rp.trace.length;
    }
   }
   requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
 },[initial[i],start,end,1000/Number(i?fps2:fps),at(1-i)]);
 await page.goto(origin+'/?play&debug&streets=on&p2p=off&cloud=off&help=0&at='+at(i).join(','),{waitUntil:'domcontentloaded'});
 try{await page.waitForFunction(()=>window.rp.done,{timeout:70000,polling:500});}
 catch(e){console.error(errors.slice(-2),await page.evaluate(()=>[rp.t,rp.trace.length,!!window.game?.traffic,window.game?.car?.x,window.__props?.jobs?.size]));throw e;}
 const {trace,cost,invalid}=await page.evaluate(()=>({trace:rp.trace,cost:rp.cost,invalid:rp.invalid}));
 await ctx.close();
 assert.equal(invalid,undefined,JSON.stringify(invalid));
 assert.ok(cost?.length,'No measured traffic updates');
 cost.sort((a,b)=>a-b);
 return {trace,timing:{frames:cost.length,meanMs:cost.reduce((a,b)=>a+b,0)/cost.length,p95Ms:cost[Math.floor(.95*cost.length)]}};
}
function compare(a,b){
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
 const [a,b]=traces.map(({trace})=>trace.filter(r=>r.time>=start));
 const results=[compare(a,b),compare(b,a)];
 console.log(JSON.stringify({fps,fps2,startSkewMs:initial[1]-initial[0],results,timing:traces.map(t=>t.timing)}));
 // An opt-in diagnostic only. Keep the same positional thresholds as live QA.
 if(results.some(r=>r.missing>r.paired/3||r.p95>3||r.worst.gap>=8))process.exitCode=1;
}finally{await browser.close();server.server.close();}
