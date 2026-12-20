// PD_CHROME=… node tools/tests/vittorie.mjs <packaged-site>
// Exercise the actual streamed walls, foot controller and pedestrian walk mask.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from '../build/serve.mjs';
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const {server,port}=await startServer(resolve(process.argv[2]||'dist'),'');
const browser=await pp.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  // Park clear of the entrance. The abandoned player vehicle is still solid.
  await p.goto('http://127.0.0.1:'+port+'/?play&debug&fixres&help=0&time=13&weather=clear&cloud=off&p2p=off&at=-102,-230,1.79',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.game?.scene?.getObjectByName('Galleria delle Vittorie')&&!document.querySelector('#loading:not(.gone)'),{timeout:85000});
  await p.evaluate(()=>game.setOnFoot(true));
  await p.waitForFunction(()=>game.car.onFoot && game.driver3d()?.action==='Idle' && game.pedestrians.walkAt(-21,-231));
  const report=await p.evaluate(()=>{
    const {keys,car,pedestrians}=game;
    const g=game.scene.getObjectByName('Galleria delle Vittorie');
    const streets=[[-94,-214],[-26.2,-251],[-14.65,-208.5],[-1.65,-231.6]], centre=[-21.1,-230.8];
    const routes=[];
    for(const street of streets)for(const [start,end] of [[street,centre],[centre,street]]){
      const [x,z]=start,[tx,tz]=end;
      Object.assign(car,{x,z,footViewHeading:Math.atan2(tx-x,tz-z),vx:0,vz:0});
      keys.KeyW=keys.ShiftLeft=true;
      let ticks=0,blocked=0;
      while(ticks++<560 && Math.hypot(car.x-tx,car.z-tz)>.2){
        game.walkPhysics(1/60);
        if(!pedestrians.walkAt(car.x,car.z)) blocked++;
      }
      keys.KeyW=keys.ShiftLeft=false;
      routes.push({start,end,blocked,miss:Math.hypot(car.x-tx,car.z-tz)});
    }
    return {routes,meshes:g.children.length,triangles:g.children.reduce((n,m)=>n+m.geometry.index.count/3,0)};
  });
  assert.deepEqual(errors,[]);
  for (const route of report.routes) {
    assert.ok(route.miss<.21,JSON.stringify(route));
    assert.equal(route.blocked,0,JSON.stringify(route));
  }
  assert.ok(report.triangles<5000 && report.meshes<=12);
  console.log(report);
} finally { await browser.close();server.close(); }
