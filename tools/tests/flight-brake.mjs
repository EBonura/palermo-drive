// Run on packaged builds via tools/release/withbrowser.sh node tools/tests/flight-brake.mjs dist-stg
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
const puppet=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppet.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--enable-gpu','--use-angle=metal']});
const srv=await startServer(path.resolve(process.argv[2]||'dist-stg'));
try {
 const page=await browser.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
 await page.goto('http://127.0.0.1:'+srv.port+'/?play&debug&clean&help=0&fixres&time=13&weather=clear&p2p=off&cloud=off&at=160,-190,0',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
 const results=await page.evaluate(()=>{
   const {car,physics,keys}=window.game;
   const run=n=>{for(let i=0;i<n;i++){ car.wings=true; physics(1/60); }};
   keys.KeyF=true; run(180);
   const top=car.fy;
   keys.KeyF=false; keys.KeyS=true; run(100);
   const descent=car.fvy, speed=car.vf, lower=car.fy<top;
   run(250);
   const landed=!car.flying, held=car.vf;
   keys.KeyS=false; run(2); keys.KeyS=true; run(45);
   return {descent,speed,lower,landed,held,reverse:car.vf};
 });
 console.log(results,errors);
 assert.ok(results.lower && results.descent < -10 && results.speed > -0.1);
 assert.ok(results.landed && results.held > -0.1 && results.reverse < -0.1);
 assert.deepEqual(errors,[]);
}finally{await browser.close();srv.server.close();}
