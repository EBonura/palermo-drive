// A mobile walk on Via Maqueda. Only place the player, let the scheduled crowd move normally.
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
  await page.goto(base+'/?play&debug&help=0&weather=clear&time=13&streets=on&cloud=off&p2p=off&at=-102,-230,1.79&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:65000});
  await page.waitForFunction(()=>__peds.N.n>20);
  await new Promise(r=>setTimeout(r,1300));
 await page.evaluate(()=>game.setOnFoot(true))
 // Out of the way of a vehicle a walker may well step towards the player: no traffic here (traffic-walkers.mjs tests that).
 await page.evaluate(()=>{game.traffic.update=()=>{};game.traffic.vehicles.length=0;})
 await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle')
  const actor=await (await page.waitForFunction(async()=>{
    if(window.trying)return false;
    const taken=window.taken||=new Set();
    const p=__peds,c=game.car;
    const time=p.streetTime();
    let best=Infinity, chosen;
    for(let i=0;i<p.N.n;i++){
      const path=p.streetPaths[i];
      if(!path || !p.streetIds[i] || taken.has(p.streetIds[i]) || path.seat || p.RX[i] || p.LEAVE[i]>=0 || p.ST[i]!==0 || p.ACT[i] ||
          path.exitAt!==undefined || !path.speed || path.returnTo || path.escape || Math.abs(path.sideStep||0)>.01)continue;
      const clock=(time+path.phase)%path.period, direction=clock<path.travel?1:-1;
      if(clock>2*path.travel || (path.travel*(direction>0?1:2)-clock)*path.speed<6.1)continue;
      const dx=path.dx*direction,dz=path.dz*direction;
      const x=p.X[i]+dx*4,z=p.Z[i]+dz*4;
      const d=Math.hypot(x-c.x,z-c.z);
      if(d<4 || d>38 || d>=best)continue;
      // A traffic lane tests a different reaction. Keep this encounter on
      // pavement, away from vehicle impacts and the edge of the kerb.
      if(p.walkCell(x,z)!==1 || game.traffic.vehicles.some(v=>Math.hypot(v.x-x,v.z-z)<5))continue;
      let free=true;
      for(const u of [-1,1])for(const f of [-1,1])
        if(p.walkCell(x+dx*f*.65+dz*u*.8,z+dz*f*.65-dx*u*.8)!==1)free=false;
      for(const u of [-1,1])for(let f=-2;f<=2;f+=.5)
        if(!p.walkCell(x+dx*f+dz*u*.88,z+dz*f-dx*u*.88))free=false;
      if(!free)continue;
      for(let j=0;j<p.N.n;j++)if(j!==i&&Math.hypot(p.X[j]-x,p.Z[j]-z)<1.25)free=false;
      if(!free)continue;
      best=d;chosen={key:p.streetIds[i],variant:p.VAR[i],model:p.VARIANTS[p.VAR[i]].id,x,z,dx,dz,speed:path.speed};
    }
    if(!chosen)return false;
    const {key,x,z,dx,dz}=chosen, h=Math.atan2(dx,dz), y=game.groundY(x,z);
    Object.assign(c,{x,z,th:h,footViewHeading:h,footY:y,vx:0,vz:0});
    // The tables of a terrace push the player aside at once, with the walker still 4 m away: no place to stand, so another walker.
    window.trying=true;
    for(let n=0;n<4;n++)await new Promise(requestAnimationFrame);
    window.trying=false;
    if(Math.hypot(c.x-x,c.z-z)>.02){taken.add(key);return false;}
    game.filmCam=cam=>{
      cam.position.set(x-dx*5.4+dz*2.4,y+3.3,z-dz*5.4-dx*2.4);
      cam.lookAt(x-dx*.45,y+.72,z-dz*.45);
    };
    // Whoever the player has in front of them is greeted, and people coming towards the player may stop for a glance (noticeWalker in src/streetlife/pedestrians.js): they stand still
    // while their timetable runs on, which is another scene. So the player keeps their back to this walker, and the dice for a glance, at most 0.15 a try, never fall that low.
    const dice=Math.random; Math.random=()=>.5+dice()/2;
    const series=window.encounter=[];
    const sample=()=>{
      const i=p.streetIds.indexOf(key);
      if(i<0||i>=p.N.n){series.push({lost:true});return;}
      const ox=p.X[i]-x, oz=p.Z[i]-z;
      const a=ox*dx+oz*dz;
      c.th=Math.atan2(c.x-p.X[i],c.z-p.Z[i]);
      series.push({along:a,lateral:ox*dz-oz*dx,d:Math.hypot(p.X[i]-c.x,p.Z[i]-c.z),variant:p.VAR[i],
        player:Math.hypot(c.x-x,c.z-z),shift:p.streetPaths[i]?.sideStep||0,reaction:p.RX[i],at:performance.now()});
      if(a<2 && series.length<900)requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
    return chosen;
  },{polling:250,timeout:15000})).jsonValue();
  await shot('approach');
  for(const [name,at] of [['pass',-.22],['rejoin',1.85]]){
    await page.waitForFunction(at=>encounter.at(-1)?.along>=at||encounter.at(-1)?.lost,{timeout:12000},at)
      .catch(()=>console.log('Incomplete encounter',name));
    await shot(name);
  }
  const records=await page.evaluate(()=>encounter);
  if(out){
    const {writeFileSync}=await import('node:fs');
    writeFileSync(resolve(out,'result.json'),JSON.stringify({actor,records}));
  }
  const clear=Math.min(...records.map(f=>f.d)), drift=Math.max(...records.map(f=>f.player));
  const shift=Math.max(...records.map(f=>Math.abs(f.shift)));
  console.log(JSON.stringify({actor,clear,drift,shift,frames:records.length,end:records.at(-1)}));
  assert.deepEqual(errors,[]);
  assert.ok(records.every(f=>!f.lost&&f.variant===actor.variant),'same person throughout');
  assert.ok(records.at(-1).along>=1.75,'completed passage');
  assert.ok(shift>.4 && clear>.6 && drift<.2,'shoulder clearance without displacing the player');
} finally {await browser.close();server?.server.close();}
