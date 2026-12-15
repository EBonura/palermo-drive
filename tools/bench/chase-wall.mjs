// tools/release/withbrowser.sh node tools/bench/chase-wall.mjs <local-build> [baseline]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const require = createRequire(resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({
  executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']
});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=2572.16,7583.4,1.429');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(r=>setTimeout(r,2000));
  const result=await p.evaluate(()=>{
    const {camera,vehicle,updateCamera,placeAt}=game;
    placeAt(2572.16,7583.4,1.429);
    vehicle.holdSim(true);
    const samples=[];
    for (const mode of [3,0,3]) {
      vehicle.camState.mode=mode;
      for(let i=0;i<180;i++)updateCamera(1/60);
      const {x,z}=camera.position;
      const dx=2596.8-2562.8,dz=7583.6-7581;
      const clearance=((z-7581)*dx-(x-2562.8)*dz)/Math.hypot(dx,dz);
      samples.push({mode,x,z,clearance,near:camera.near});
    }
    const times=[];
    for(let n=0;n<9;n++){
      const start=performance.now();
      for(let i=0;i<1000;i++)updateCamera(1/60);
      times.push(performance.now()-start);
    }
    return {samples,usPerUpdate:times.sort((a,b)=>a-b)[4]};
  });
  console.log(result);
  assert.deepEqual(errors,[]);
  const [far,near,again]=result.samples;
  assert.ok(Math.abs(far.clearance-again.clearance)<.05);
  if (process.argv[3] !== 'baseline') assert.ok(far.clearance>2.8 && near.clearance<2);
} finally { await browser.close(); server.close(); }
