// Exercise vehicle controls and mission scoring in a mobile viewport. No relay or live players.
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
 await page.waitForFunction(()=>window.__missions?.X?.kinds?.hit);
 const prompt=()=>page.evaluate(()=>{
   const {director}=__missions;
   director.cancel();
   director.knock({kind:'hit',id:'hit:1',x:game.car.x,z:game.car.z},
     {ped:'tuta',tag:'Travagghieḍḍu',who:'Nino',line:'Pìgghiali ri piattu',pay:20});
 });
 const here=()=>page.evaluate(()=>[game.car.x,game.car.z]);
 const origin=await here();
 await prompt();
 const exit='button[data-label^="E · "]:not([hidden])';
 await page.waitForSelector(exit,{visible:true});
 await page.tap(exit);
 await page.waitForFunction(()=>game.car.onFoot && game.driver3d().action==='Idle',{timeout:4500});
 const ringing=()=>page.evaluate(()=>document.querySelector('#pd-call').classList.contains('on'));
 assert.ok(await ringing());await shot('scinni');
 await page.keyboard.press('q');
 await page.waitForFunction(()=>!game.car.onFoot && game.driver3d().action==='drive',{timeout:4500});
 assert.ok(await ringing());
 await page.keyboard.press('.');
 await page.waitForFunction(()=>!document.querySelector('#pd-call.on'),{timeout:3000});
 assert.ok(!await page.evaluate(()=>game.car.onFoot));
 await prompt();await new Promise(r=>setTimeout(r,550));
 await page.keyboard.press(',');
 await page.waitForFunction(()=>__missions.S.ev?.slot.kind==='hit',{timeout:3500});
 const pos=await here();
 assert.ok(Math.hypot(pos[0]-origin[0],pos[1]-origin[1])<5,'Answer moved the player');
 const result=await page.evaluate(()=>{
   const p=__peds, c=game.car;
   let heat=0, knocks=0;
   addEventListener('pd-chaos',e=>{if(e.detail.kind==='knock')heat++});
   game.pedestrians.onKnock(()=>knocks++);
   const ids=[];
   for(let i=0;i<p.N.n;i++)if(p.ST[i]===0 && ids.length<4)ids.push(i);
   for(const i of ids){p.X[i]=c.x;p.Z[i]=c.z+.12;}
   const probe={x:c.x,z:c.z,th:0,vx:0,vz:9,foot:{a:[0],r:.2,hl:.2}};
   game.pedestrians.collidePlayer(probe);
   game.pedestrians.collidePlayer(probe);
   return {ids,heat,knocks};
 });
 console.log('same tick',result);
 assert.equal(result.knocks,4);assert.ok(result.heat<4);
 await page.waitForFunction(()=>/4 *\/ *5/.test(document.body.innerText),{timeout:3000});
 await shot('score');
 await page.keyboard.press('e');
 await page.waitForFunction(()=>game.car.onFoot,{timeout:3500});
 console.log('touch exit, Q return, period decline, comma accept, E active exit and mission score passed');
 assert.deepEqual(errors,[]);
} finally {await browser.close();server?.server.close()}
