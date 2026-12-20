// PD_CHROME=... node tools/tests/sferracavallo.mjs dist-stg
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';
const {server,port}=await startServer(resolve(process.argv[2]||'dist-stg'),'');
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser=await pp.launch({executablePath:CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:'+port+'/?help=0&debug&play&fixres&p2p=off&cloud=off&time=13&weather=clear&at=-7446,-9405,0');
  await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
  await p.evaluate(()=>game.setOnFoot(true));
  await p.waitForFunction(()=>game.driver3d()?.action==='Idle');
  // Stand between the two bounds while the streamed foot indices settle.
  await p.evaluate(()=>Object.assign(game.car,{x:-7452,z:-9390,deck:0,lift:0,vx:0,vz:0}));
  await p.waitForFunction(()=>game.driver3d()?.action==='Idle' && game.sea.stats().windowReady &&
    ['Tonnara di Sferracavallo','Sferracavallo harbour mole'].every(site=>game.vehicle.walk.active.some(r=>r.site===site)));
  const data=await p.evaluate(()=>{
    const {groundY,car,keys,walkPhysics,world,sea}=game;
    let samples=0,wet=0,high=-Infinity,low=Infinity;
    for(let x=-7644.9;x<-7465;x+=.5)for(let z=-9411.9;z<(x<-7637?-9384:-9398);z+=.5){
      samples++;
      if(!world.isLand(x,z)||sea.isWater(x,z)||sea.shoreAt(x,z)>0)wet++;
      const h=groundY(x,z);
      low=Math.min(low,h);high=Math.max(high,h);
    }
    function walk(x,z,th,duration){
      Object.assign(car,{x,z,th,footViewHeading:th,vx:0,vz:0,deck:0,lift:0});
      let height=0,swim=0;
      keys.KeyW=true;
      for(let i=0;i<duration*60;i++){
        walkPhysics(1/60);
        height=Math.max(height,car.deck);
        if(car.swim)swim++;
      }
      keys.KeyW=false;
      return {x:car.x,z:car.z,height,swim,deck:car.deck};
    }
    const march=[walk(-7463,-9405,-Math.PI/2,42),walk(-7629,-9405,Math.PI/2,42)];
    const doors=[];
    for(const [x,z,dx,dz] of [[-7434.6,-9378.1,-6,9.8],[-7421.15,-9399.8,6,-9.9]]){
      const l=Math.hypot(dx,dz),nx=dx/l,nz=dz/l;
      for(const offset of [0,.55,-.55]){
        const a=walk(x+3.8*nx+offset*nz,z+3.8*nz-offset*nx,Math.atan2(-nx,-nz),2);
        doors.push({stop:(a.x-x)*nx+(a.z-z)*nz,height:a.height,deck:a.deck});
      }
    }
    return {samples,wet,low,high,march,doors,water:sea.isWater(-7538,-9383)};
  });
  console.log(JSON.stringify(data));
  assert.deepEqual(errors,[]);
  assert.ok(data.samples>10000);
  assert.equal(data.wet,0);
  assert.equal(data.low,2.36);
  assert.equal(data.high,data.low);
  assert.equal(data.water,true,'The open harbour must still be water');
  for(const run of data.march)assert.equal(run.swim,0);
  assert.ok(data.march[0].x < -7625 && data.march[1].x > -7465);
  for(const path of data.doors){
    assert.ok(path.stop>.27 && path.stop<.4,'Stop at the door');
    assert.ok(path.height>.31 && path.height<.46 && path.deck>.3,'Climb both treads');
  }
}finally{await browser.close();server.close()}
