// Run with PD_CHROME set. Sample the rendered traffic in Resuttana and score intersecting body pairs.
import {SCENES} from '../perf/drives.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const {startServer}=await import(resolve('tools/build/serve.mjs'));
const puppeteer=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const target=process.argv[2] || 'dist', out=process.argv[3];
if (out) mkdirSync(out,{recursive:true});
const local=!target.startsWith('https://');
const server=local ? await startServer(resolve(target),'') : null;
const base=local ? 'http://127.0.0.1:'+server.port : target;
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try {
  const page=await browser.newPage(), errors=[];
  await page.setViewport({width:896,height:414,isMobile:true,hasTouch:true,deviceScaleFactor:1.5});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(/WebGL: INVALID|shader error|keeping previous artwork/i.test(m.text())){errors.push(m.text());console.error(m.text().slice(0,400));}});
  const shot=async name=>{if(out)await page.screenshot({path:resolve(out,name+'.jpg'),quality:92});};
  await page.evaluateOnNewDocument(()=>{
    let seed=75;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  // Observe ordinary traffic. The observer neither places nor freezes vehicles.
  // Project both oriented footprints independently of the game's solver.
  const points={
    resuttana:[-2440.5,-4244.8,.48],centre:[160,-190,0],krust:[-729.6,-944.3,0],
    barbera:[-1624,-3966,Math.PI],vucciria:[321.4,-245.4,0],
  };
  const area=process.argv[4]||'resuttana', mode=process.argv[5]||'on';
  const seconds=Number(process.argv[6]||30);
  const hour=Number(process.env.STREET_HOUR||13);
  assert.ok(Number.isFinite(hour) && hour>=0 && hour<24);
  if(!Object.hasOwn(points,area) && Object.hasOwn(SCENES,area)){
    const {at,line}=SCENES[area];
    if(at)points[area]=at;
    else if(line){
      const [x,z,x1,z1]=line;
      points[area]=[x,z,Math.atan2(x1-x,z1-z)];
    }
  }
  assert.ok(Object.hasOwn(points,area) && ['on','off'].includes(mode) && seconds>0);
  if(process.env.STREET_EPOCH)await page.evaluateOnNewDocument(epoch=>{
    const start=performance.now();
    Date.now=()=>Math.floor(epoch+performance.now()-start);
  },Number(process.env.STREET_EPOCH));
  await page.goto(base+'/?play&debug&help=0&weather=clear&time='+hour+'&streets='+mode+'&cloud=off&p2p=off&at='+points[area].join(',')+'&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && game.traffic.vehicles.length>4,{timeout:65000});
  await new Promise(resolve=>setTimeout(resolve,3500));
  await page.evaluate(()=>{
    const seen=new Set(), open=new Map(), completed=[];
    let ticks=0,checks=0,deep=0,peak=0,nShared=0,moving=0,samples=0,privateCoachTicks=0,stamp=-Infinity;
    const live=[], history=new WeakMap();
    const tick=now=>{
      if(now-stamp<95)return;
      stamp=now;
      const {traffic,car}=game;
      live.length=0;
      for(const v of traffic.vehicles){
        if(v.dead||v.hide||v.fly||v.down||!v.ty||!(v.ty.L>0&&v.ty.W>0)||(v.x-car.x)**2+(v.z-car.z)**2>85**2)continue;
        seen.add(v.id);live.push(v);
        if(v.street)nShared++;
        samples++;
        if(v.v>1)moving++;
      }
      if (live.some(v=>v.street) && live.some(v=>v.name==='tourCoach' && !v.street && !v.lifeEnd))
        privateCoachTicks++;
      ticks++;
      for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
        const a=live[i],b=live[j],dx=b.x-a.x,dz=b.z-a.z;
        if(Math.abs(dx)>14 || Math.abs(dz)>14)continue;
        const r=(Math.hypot(a.ty.L,a.ty.W)+Math.hypot(b.ty.L,b.ty.W))*.5;
        if(dx*dx+dz*dz>r*r || Math.abs(traffic.vehicleY(a)-traffic.vehicleY(b))>1.6)continue;
        checks++;
        const s=Math.abs(Math.sin(a.h-b.h)),c=Math.abs(Math.cos(a.h-b.h));
        const depth=Math.min(
          (a.ty.L+b.ty.L*c+b.ty.W*s)/2-Math.abs(dx*Math.sin(a.h)+dz*Math.cos(a.h)),
          (a.ty.W+b.ty.W*c+b.ty.L*s)/2-Math.abs(dx*Math.cos(a.h)-dz*Math.sin(a.h)),
          (b.ty.L+a.ty.L*c+a.ty.W*s)/2-Math.abs(dx*Math.sin(b.h)+dz*Math.cos(b.h)),
          (b.ty.W+a.ty.W*c+a.ty.L*s)/2-Math.abs(dx*Math.cos(b.h)-dz*Math.sin(b.h)));
        if(depth<=0)continue;
        peak=Math.max(peak,depth);
        if(depth<=.3)continue;
        deep++;
        const id=a.id<b.id?a.id+':'+b.id:b.id+':'+a.id;
        let event=open.get(id);
        if(!event){
          const point=v=>[v.name,v.id,Math.round(v.x),Math.round(v.z),+v.h.toFixed(2),+v.v.toFixed(2),!!v.street,!!v.parkingHold,!!v.driverOut,
            +v.age.toFixed(2),v.path?.id,v.sampleTime,v.path?.start,v.t,
            history.get(v)];
          event={id,first:now,a:point(a),b:point(b),max:0};
          open.set(id,event);
        }
        event.max=Math.max(event.max,depth);event.ms=now-event.first;event.tick=ticks;
      }
      for(const v of live)history.set(v,[+v.x.toFixed(2),+v.z.toFixed(2),+v.v.toFixed(1),v.sampleTime,v.path?.id,!!v.parkingHold,v.parkingGap]);
      for(const [id,event] of open)if(event.tick!==ticks){
        completed.push(event);open.delete(id);
      }
    };
    const read=()=>{
      const ordered=[...completed,...open.values()].sort((a,b)=>b.ms-a.ms);
      return {ticks,seen:seen.size,nShared,samples,moving,privateCoachTicks,checks,deep,peak,events:ordered.length,
        sustained:ordered.filter(e=>e.ms>=500).length,worst:ordered.slice(0,6)};
    };
    window.watchTraffic={tick,read};
    window.watchTimer=setInterval(()=>tick(performance.now()),100);
  });
  await shot('road');
  await new Promise(resolve=>setTimeout(resolve,seconds*1000));
  const result=await page.evaluate(()=>{clearInterval(watchTimer);return watchTraffic.read();});
  console.log(JSON.stringify({area,mode,hour,seconds,...result}));
  await shot('end');
  assert.deepEqual(errors,[]);
  assert.ok(result.ticks>seconds*4 && result.seen>4,'sample size');
  if(mode==='on'){
    assert.ok(result.nShared>0,'shared schedule active');
    assert.equal(result.privateCoachTicks,0,'private coach remained in the shared queue');
  }
  assert.equal(result.sustained,0,'body overlap deeper than 30 cm lasting at least half a second');
} finally {await browser.close();server?.server.close();}
