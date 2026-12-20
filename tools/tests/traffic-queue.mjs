// Run with PD_CHROME set. Sample the rendered traffic in Resuttana and score intersecting body pairs.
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
  await page.goto(base+'/?play&debug&help=0&weather=clear&time=13&streets=off&cloud=off&p2p=off&at=-2440.5,-4244.8,0.48&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:65000});
  await page.waitForFunction(()=>__peds.N.n>20);
  // Reproduce an existing jam by moving real vehicles to overlapping
  // positions behind a pinned bus. Then release all but the front brake.
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  await page.waitForFunction(()=>{
    window.testLane=game.traffic.vehicles.find(v=>{
      const e=v.route[0];
      return e?.len>58 && e.dx>.78&&e.dx<.815 && e.dz>.58 && e.dz<.63 &&
        Math.hypot(v.x+2440,v.z+4245)<42 && !v.dead && !v.fly && !v.street;
    });
    return !!window.testLane;
  },{timeout:45000});
  const fixture=await page.evaluate(()=>{
    const {traffic,car}=game;
    const {vehicles}=traffic;
    const lead=window.testLane,edge=lead.route[0],dx=edge.dx,dz=edge.dz,h=Math.atan2(dx,dz);
    const mid=edge.len-3;
    const x=lead.x+dx*(mid-lead.t),z=lead.z+dz*(mid-lead.t);
    const cv=game.renderer.domElement;
    for(const el of document.querySelectorAll('body *')) if(!el.contains(cv)) el.style.setProperty('display','none','important');
    const names=['bus','panda','punto','van','vespa','panda'];
    const line=window.queue=[];
    for(const name of names){
      let v=vehicles.find(o=>o.name===name && !line.includes(o) && !o.cop && !o.street && !o.fly && !o.driverOut && !o.down && !o.stranded && o.vendorId===undefined);
      for(let k=0;k<80&&!v;k++) v=traffic.spawnNamed(name,24,470);
      if(!v)throw Error('Cannot spawn '+name);
      line.push(v);
    }
    for(const v of vehicles.slice()) if(!line.includes(v)&&Math.hypot(v.x-x,v.z-z)<32)traffic.drop(v);
    let s=13;
    for(const [i,v] of line.entries()){
      if(i)s-=(v.ty.L+line[i-1].ty.L)*.5-(i===1?1.2:.42);
      traffic.pin(v,60);
      Object.assign(v,{x:x+dx*s,z:z+dz*s,h,ex:0,ez:0,rv:0,stopT:20,acc:0,hold2:false,route:[edge],t:Math.max(.1,Math.min(edge.len-.1,mid+s))});
    }
    game.filmCam=cam=>{
      const y=game.groundY(x,z);
      cam.position.set(x+dz*11-dx*9,y+7,z-dx*11-dz*9);
      cam.lookAt(x+dx*1.5,y+1.4,z+dz*1.5);
    };
    return {x,z,h,length:edge.len,models:line.map(v=>v.ty.model)};
  });
  console.log('fixture',fixture);
  const measure=()=>page.evaluate(()=>queue.slice(1).map((v,i)=>{
    const a=queue[i],along=(a.x-v.x)*Math.sin(a.h)+(a.z-v.z)*Math.cos(a.h);
    return +(along-(a.ty.L+v.ty.L)/2).toFixed(3);
  }));
  await wait(500);
  const before=await measure();
  console.log('before',before);
  await shot('before');
  assert.ok(before.every(d=>d<-.3));
  await page.evaluate(()=>queue.slice(1).forEach(v=>game.traffic.pin(v,0)));
  await wait(2100);
  const after=await measure();
  console.log('after',after);
  await shot('after');
  assert.deepEqual(errors,[]);
  assert.ok(await page.evaluate(()=>queue.every(v=>!v.dead&&game.traffic.vehicles.includes(v))));
  assert.ok(after.every(d=>d>=-.015 && d<.65));
}finally{await browser.close();server?.server.close()}
