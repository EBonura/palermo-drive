// Run on a local package or staging with PD_CHROME set. Simulate only
// pedestrian proximity and keep the player within one metre of the start.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const target=process.argv[2] || 'dist-stg';
const local=!target.startsWith('https://');
const sv=local ? await startServer(resolve(target),'') : null;
const base=local ? 'http://127.0.0.1:'+sv.port : target;
const browser=await pp.launch({executablePath:process.env.PD_CHROME,args:['--enable-gpu','--use-angle=metal','--mute-audio']});
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/?play&debug&help=0&p2p=off&cloud=off&time=13&weather=clear',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.pdPolice && window.game?.pedestrians && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  await page.evaluate(()=>game.setOnFoot(true));
  await new Promise(r=>setTimeout(r,1250));
  await page.evaluate(()=>{
    const car=game.car, {x,z}=car;
    game.pedestrians.near=(_x,_z,r)=>r===11?5:r===6?2:0;
    window.testHeat={fast:0,counts:{}};
    addEventListener('pd-chaos',({detail:{kind}})=>{testHeat.counts[kind]=(testHeat.counts[kind]||0)+1;});
    setInterval(()=>{
      if(Math.hypot(car.x-x,car.z-z)>1){car.x=x;car.z=z;}
      if(car.onFoot && Math.hypot(car.vx,car.vz)>6.5)testHeat.fast++;
    },30);
  });
  await page.keyboard.down('ShiftLeft');await page.keyboard.down('KeyW');
  await page.waitForFunction(()=>testHeat.fast>=200,{timeout:18000});
  await page.keyboard.up('KeyW');await page.keyboard.up('ShiftLeft');
  const sprint=await page.evaluate(()=>({...testHeat,heat:pdPolice.heat()}));
  console.log({sprint});
  assert.equal(sprint.heat,0);
  assert.ok(!sprint.counts.market && !sprint.counts.sidewalk);
  await page.evaluate(()=>game.setOnFoot(false));
  await page.keyboard.down('KeyW');
  await page.waitForFunction(()=>!game.car.onFoot && testHeat.counts.market>0 && pdPolice.heat()>0,{timeout:12000});
  await page.keyboard.up('KeyW');
  assert.deepEqual(errors,[]);
  console.log('Driving through the same simulated crowd still adds heat.');
} finally { await browser.close();sv?.server.close(); }
