// tools/release/withbrowser.sh node tools/tests/steal-on-arrival.mjs [dist]
// E pressed in the same instant the player reaches a car, before the prompt has had time to look (it looks eight times a second). Four tries, every one must take the car. No relay.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const {startServer}=await import(resolve('tools/build/serve.mjs'));
const puppeteer=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const server=await startServer(resolve(process.argv[2]||'dist'),'');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try {
  let taken=0; const errors=[];
  for(let i=0;i<4;i++){   // (a fresh game each time: the driver of a stolen car may want a fight, and nothing is stolen during one)
  const page=await browser.newPage();
  await page.setViewport({width:896,height:414});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.port+'/?play&debug&help=0&weather=clear&time=13&streets=on&cloud=off&p2p=off&at=-1206,-2381,0.48&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)')&&game.traffic.vehicles.length>10,{timeout:90000});
  await new Promise(r=>setTimeout(r,1500));
    await page.evaluate(()=>game.setOnFoot(true)); await new Promise(r=>setTimeout(r,900));   // (climbing out takes a moment, and a press during it is rightly ignored)
    await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle',{timeout:20000}).catch(async e=>{console.log('stuck',await page.evaluate(()=>JSON.stringify({foot:game.car.onFoot,action:game.driver3d().action,state:game.state,x:game.car.x,z:game.car.z})));throw e;});
    // out of reach of everything first, so that the prompt has nothing; then beside a car made slow, and the key in the same turn
    const at=await page.evaluate(async()=>{
      const c=game.car, all=()=>game.traffic.vehicles.filter(v=>!v.dead&&!v.fly&&!v.cop&&!v.civ&&['panda','punto','smart','van'].includes(v.ty.model));
      const x=c.x, z=c.z;
      for(let t=0;t<200&&!all().length;t++) await new Promise(r=>setTimeout(r,100));
      c.x=x+30; await new Promise(r=>setTimeout(r,400));
      const v=all().sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];
      if(!v){c.x=x;return null;}
      const d=v.ty.W*.5+.55;
      v.v=Math.min(v.v,2);   // (nobody takes a car at speed)
      Object.assign(c,{x:v.x+d*Math.cos(v.h),z:v.z-d*Math.sin(v.h),vx:0,vz:0});
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE',key:'e',bubbles:true}));
      dispatchEvent(new KeyboardEvent('keyup',{code:'KeyE',key:'e',bubbles:true}));
      return !c.onFoot;
    });
    console.log('try',i,at===null?'no car':at?'taken':'ignored'); assert.notEqual(at,null,'no car to steal'); if(at)taken++;
    await page.close();
  }
  console.log('taken',taken,'of 4');
  assert.equal(taken,4,'a press right on arrival was ignored'); assert.deepEqual(errors,[]);
} finally { browser.process()?.kill('SIGKILL'); }
process.exit(0);
