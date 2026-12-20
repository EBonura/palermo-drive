// Run on packaged builds via tools/release/withbrowser.sh node tools/tests/flight-brake.mjs dist-stg
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
const puppet=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppet.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--enable-gpu','--use-angle=metal']});
const srv=await startServer(path.resolve(process.argv[2]||'dist-stg'));
try {
 for(const at of ['160,-190,0','-1267.1,-2500,0.47258']){
 const page=await browser.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
 await page.goto('http://127.0.0.1:'+srv.port+'/?play&debug&clean&help=0&fixres&time=13&weather=clear&p2p=off&cloud=off&at='+at,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
 // The synchronous physics loop cannot finish streaming a tile. Wait for
 // real ground, otherwise the flight safety floor holds the car aloft.
 await page.waitForFunction(()=>game.world.detailAt(game.car.x,game.car.z)>=2,{timeout:20000});
 const results=await page.evaluate(()=>{
   const {car,physics,keys}=window.game;
   const run=n=>{for(let i=0;i<n;i++){ car.wings=true; physics(1/60); }};
   keys.KeyF=true; run(180);
   const top=car.fy;
   keys.KeyF=false; keys.KeyS=true; run(100);
   const descent=car.fvy, speed=car.vf, lower=car.fy<top;
   // Hold the horn/brake as we descend through touchdown. A held press
   // should neither sound the horn nor send us backwards on landing.
   keys.KeyH=true;
   const airborneHorn=keys.KeyH;
   run(250);
   const touchdownHorn=keys.KeyH, touchdownBrake=car.braking;
   keys.KeyH=false; run(1); keys.KeyH=true; run(1);
   const groundHorn=keys.KeyH, groundBrake=car.braking;
   keys.KeyH=false;
   const landed=!car.flying, held=car.vf;
   const roof=game.vehicle.air.state.rest && car.fvy===0 && car.fy===game.world.roofAt(car.x,car.z);
   keys.KeyS=false; run(2); keys.KeyS=true; run(45);
   const reverse=car.vf;
   keys.KeyS=false; keys.KeyF=true; keys.KeyH=true; run(60);
   const climbing=car.fvy>0 && !keys.KeyH && car.braking;
   keys.KeyS=true; run(90); // hover
   const y=car.fy;
   car.vx=27; car.vz=36;
   keys.KeyW=true; keys.ShiftLeft=true; run(30);
   const halfSecond=Math.hypot(car.vx,car.vz);
   run(90);
   const stopped=Math.hypot(car.vx,car.vz), nos=car.nosOn, drift=car.fy-y;
   car.vx=-6; car.vz=-8; run(45);
   const backward=Math.hypot(car.vx,car.vz);
   keys.KeyH=false; run(30);
   const resumed=car.nosOn && !car.braking && car.vf>0;
   return {roof,descent,speed,lower,landed,held,reverse,airborneHorn,touchdownHorn,
     touchdownBrake,groundHorn,groundBrake,climbing,halfSecond,stopped,nos,drift,backward,resumed};
 });
 console.log(results,errors);
 assert.ok(results.lower && results.descent < -10 && results.speed > -0.1);
 assert.ok((results.landed || results.roof) && results.held > -0.1 && results.reverse < -0.1);
 assert.ok(!results.airborneHorn && !results.touchdownHorn && results.touchdownBrake);
 assert.ok(results.groundHorn && !results.groundBrake);
 assert.ok(results.climbing && Math.abs(results.drift)<0.01);
 assert.ok(results.halfSecond>0 && results.halfSecond<35);
 assert.ok(results.stopped<0.01 && results.backward<0.01 && !results.nos && results.resumed);
 if(at.startsWith('-1267'))assert.ok(results.landed);
 assert.deepEqual(errors,[]);
 await page.close();
 }
}finally{await browser.close();srv.server.close();}
