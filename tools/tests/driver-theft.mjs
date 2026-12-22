// Steal a scheduled car in a mobile viewport. No relay or live players.
import {seatPeople} from '../../src/vehicles/cabin-people.js';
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
  await page.goto(base+'/?play&debug&help=0&weather=clear&time=13&streets=on&cloud=off&p2p=off&at=-1206,-2381,0.48&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:180000});
  await page.waitForFunction(()=>__peds.N.n>20);
  await new Promise(r=>setTimeout(r,1300));
 await page.evaluate(()=>game.setOnFoot(true))
 await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle')
 const result=await page.evaluate(multi=>{
  const c=game.car, p=game.pedestrians, all=game.traffic.vehicles
  const candidates=all.filter(v=>!v.dead&&!v.fly&&!v.cop&&!v.civ&&v.v>1&&['panda','punto','smart','taxi','van'].includes(v.ty.model)).sort((u,v)=>Math.hypot(u.x-c.x,u.z-c.z)-Math.hypot(v.x-c.x,v.z-c.z));
  const choices=multi ? candidates.filter(v=>v.ty.model!=='taxi' && (Math.imul(v.id+1,0x9E3779B1)&255)<102) : candidates;
  const v=window.driver=choices.find(v=>Math.hypot(v.x-c.x,v.z-c.z)>10&&!p.walkAt(v.x,v.z))||choices[0]
  if(!v)return all.length
  const dx=Math.sin(v.h), dz=Math.cos(v.h), dist=v.ty.L*.5+.95
  Object.assign(c,{x:v.x+dx*dist,z:v.z+dz*dist,th:v.h+Math.PI,footViewHeading:v.h+Math.PI,vx:0,vz:0})
  const {seats,crew}=game.traffic.streetLook(v.ty.model).geometry.userData;
  return [c.x,c.z,v.ty.model,v.v,v.id,v.inLane,p.walkAt(v.x,v.z),seats,crew]
 },!!process.env.CREW_THEFT)
 console.log('picked',result)

 assert.ok(Array.isArray(result),'No occupied car found');
 const expected=[];
 seatPeople({occupant(who){expected.push(who)}},result[7],result[4],new Float32Array(16),0,0,1,result[8]);
 if(process.env.CREW_THEFT)assert.ok(expected.length>=2);
 const read=()=>page.evaluate(()=>{
   const v=window.driver, scene=pdDriverEncounter();
   return {phase:scene?.phase,blocked:!!v.playerBlocked,out:!!v.driverOut,active:game.sfida.active(),
     same:scene?.v===v,exists:game.traffic.vehicles.includes(v),speed:v.v,x:v.x,z:v.z};
 });
 await page.waitForFunction(()=>driver.playerBlocked && Math.abs(driver.v)<.5,{timeout:30000});
 console.log('waiting',await read());await shot('blocked');
 await page.evaluate(()=>{
   const v=driver, c=game.car, d=v.ty.W*.5+.55;
   Object.assign(c,{x:v.x+d*Math.cos(v.h),z:v.z-d*Math.sin(v.h),vx:0,vz:0});
   window.expectedWho=Math.imul(v.id+1,0x9E3779B1)>>>3;
 })
 await new Promise(r=>setTimeout(r,170));
 await page.keyboard.press('e');
 const inspect=()=>page.evaluate(()=>{
   const s=[...game.traffic.driverScenes.displaced][0];
   if (!s) return {foot:game.car.onFoot,exists:game.traffic.vehicles.includes(driver)};
   const a=s.actor;
   return {same:a.appearanceId===expectedWho,shout:s.said,curse:a.cursing,lift:a.lift,t:s.t,foot:game.car.onFoot,
     walking:a.state==='walk',x:a.x,z:a.z,done:s.done,exists:game.traffic.vehicles.includes(driver)};
 });
 console.log('theft',await inspect());
 await page.waitForFunction(()=>[...game.traffic.driverScenes.displaced][0]?.actor.cursing,{timeout:30000});
 const ids=await page.evaluate(()=>[...game.traffic.driverScenes.displaced].map(s=>s.actor.appearanceId));
 assert.deepEqual(ids,expected);console.log('Crew',ids);
 const shout=await inspect();console.log('curse',shout);await new Promise(r=>setTimeout(r,230));await shot('curse');
 assert.ok(shout.same && shout.shout && !shout.exists && !shout.foot);
 await page.waitForFunction(()=>game.driver3d().action==='seated');
 // Show both actors from the side after the standard camera has captured the exit.
 await page.evaluate(()=>{
   const {car:c,camera:cam}=game;
   const a=[...game.traffic.driverScenes.displaced][0].actor;
   game.filmCam=()=>{
     const x=(a.x+c.x)*.5,z=(a.z+c.z)*.5;
     const r=6+Math.hypot(c.x-a.x,c.z-a.z)*.62;
     cam.position.set(x+Math.cos(c.th)*r,a.y+2.9,z-Math.sin(c.th)*r);
     cam.lookAt(x,a.y+.95,z);
   };
 });
 if(process.env.CAUGHT) {
   await page.waitForFunction(()=>[...game.traffic.driverScenes.displaced].some(s=>s.knock),{timeout:30000});
   await shot('knock');
   await page.waitForFunction(()=>game.car.onFoot && [...game.traffic.driverScenes.displaced].every(s=>s.done),{timeout:30000});
   assert.ok(await page.evaluate(ids=>[...__peds.scripted.values()].some(c=>ids.includes(c.appearanceId) &&
     ![...game.traffic.driverScenes.displaced].some(s=>s.actor===c)),expected));
   await shot('caught');
   await page.evaluate(()=>game.filmCam=null);
   await page.waitForFunction(()=>game.sfida.active(),{timeout:30000});
   await new Promise(r=>setTimeout(r,800));
   await shot('ring');
   console.log('Same occupant knocked, pulled player out and started Sciarra.');
 } else {
 await page.keyboard.down('w');await new Promise(r=>setTimeout(r,930));await page.keyboard.up('w');
 await new Promise(r=>setTimeout(r,500));
 const chase=await inspect(); console.log('chase',chase);await shot('chase');
 assert.ok(chase.same && !chase.curse && Math.hypot(chase.x-shout.x,chase.z-shout.z)>.3);
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close();server?.server.close()}
