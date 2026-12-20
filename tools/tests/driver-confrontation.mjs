// Block and slap a scheduled car in a mobile viewport. No relay or live players.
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
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:65000});
  await page.waitForFunction(()=>__peds.N.n>20);
  await new Promise(r=>setTimeout(r,1300));
 await page.evaluate(()=>game.setOnFoot(true))
 await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle')
 const result=await page.evaluate(()=>{
  const c=game.car, p=game.pedestrians, all=game.traffic.vehicles
  const candidates=all.filter(v=>!v.dead&&!v.fly&&!v.cop&&!v.civ&&v.v>1&&['panda','punto','smart','taxi','van'].includes(v.ty.model)).sort((u,v)=>Math.hypot(u.x-c.x,u.z-c.z)-Math.hypot(v.x-c.x,v.z-c.z));
  const v=window.driver=candidates.find(v=>Math.hypot(v.x-c.x,v.z-c.z)>10&&!p.walkAt(v.x,v.z))||candidates[0]
  if(!v)return all.length
  const dx=Math.sin(v.h), dz=Math.cos(v.h), dist=v.ty.L*.5+.95
  Object.assign(c,{x:v.x+dx*dist,z:v.z+dz*dist,th:v.h+Math.PI,footViewHeading:v.h+Math.PI,vx:0,vz:0})
  return [c.x,c.z,v.ty.model,v.v,v.id,v.inLane,p.walkAt(v.x,v.z)]
 })
 console.log('picked',result)

 assert.ok(Array.isArray(result),'No occupied car found');
 const read=()=>page.evaluate(()=>{
   const v=window.driver, scene=pdDriverEncounter();
   return {phase:scene?.phase,blocked:!!v.playerBlocked,out:!!v.driverOut,active:game.sfida.active(),
     same:scene?.v===v,exists:game.traffic.vehicles.includes(v),speed:v.v,x:v.x,z:v.z};
 });
 await page.waitForFunction(()=>driver.playerBlocked && Math.abs(driver.v)<.5,{timeout:5000});
 console.log('waiting',await read());await shot('blocked');
 if(!process.env.WAITONLY)await page.keyboard.press('f');
 await page.waitForFunction(()=>driver.driverOut,{timeout:10000});
 const exit=await read();
 assert.ok(exit.same && exit.exists);
 console.log('exit',exit);await shot('exit');
 await page.waitForFunction(()=>pdDriverEncounter()?.phase==='challenge',{timeout:14000});
 console.log('challenge',await read());await shot('challenge');
 await page.waitForFunction(()=>game.sfida.active(),{timeout:10000});
 await new Promise(r=>setTimeout(r,1200));
 const battle=await read();
 console.log('battle',battle);await shot('battle');
 assert.ok(battle.same && battle.exists && battle.active && battle.out);
 assert.ok(Math.hypot(battle.x-exit.x,battle.z-exit.z)<.1,'Driverless car moved');
 assert.deepEqual(errors,[]);
} finally {await browser.close();server?.server.close()}
