// Exercise each fast travel entry point while on foot and behind the wheel.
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
  await page.goto(base+'/?play&mapdebug&view=list&debug&help=0&weather=clear&time=13&streets=on&cloud=off&p2p=off&at=-102,-230,1.79&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:65000});
  await page.waitForFunction(()=>__peds.N.n>20);
  await new Promise(r=>setTimeout(r,1300));
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const state=()=>page.evaluate(()=>{
    const {x,z,onFoot}=game.car, {current}=game.pedestrianState;
    return {x,z,onFoot,parked:current && [current.x,current.z],model:game.vehicle.look().type,action:game.driver3d().action};
  });
  const list=async j=>{
    await page.tap('#mini');
    const button='.pd-startlist [data-pt="s:'+j+'"]';
    await page.waitForSelector(button,{visible:true,timeout:8000});
    await page.$eval(button,el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await pause(400);
    await page.tap(button);
  };
  const travel=async (name,act,x,z)=>{
    const before=await state();
    await act();
    try{
      await page.waitForFunction((x,z)=>Math.hypot(game.car.x-x,game.car.z-z)<100&&!document.querySelector('.pd-tr.on')&&!document.documentElement.classList.contains('pd-paused'),{timeout:30000},x,z);
      await pause(1200);
      const after=await state();
      console.log(name,after);
      assert.equal(after.onFoot,before.onFoot);
      assert.equal(after.model,before.model);
      assert.deepEqual(after.parked,before.parked);
      if(after.onFoot) assert.equal(after.action,'Idle');
      await shot(name);
    }catch(e){console.log('failed',name,await state());await shot('failed');throw e}
  };
  await page.evaluate(()=>game.setOnFoot(true));
  await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle');
  await travel('walk-key',()=>page.keyboard.press('2'),-350,-480);
  await travel('walk-map',()=>list(2),-449,221);
  await travel('walk-reach',()=>page.evaluate(()=>game.goTo(321,-245)),321,-245);
  await page.keyboard.press('r');
  await page.waitForFunction(()=>!game.car.onFoot);
  await pause(900);
  await travel('drive-key',()=>page.keyboard.press('1'),17,0);
  await travel('drive-map',()=>list(1),-335,-444);
  await travel('drive-reach',()=>page.evaluate(()=>game.goTo(321,-245)),321,-245);
  assert.deepEqual(errors,[]);
}finally{await browser.close();server?.server.close()}
