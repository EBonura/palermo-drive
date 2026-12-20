// PD_CHROME=... node tools/tests/station-approaches.mjs dist-stg
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';
const {server,port}=await startServer(resolve(process.argv[2]||'dist-stg'),'');
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser=await pp.launch({executablePath:CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const stops=[
    {site:"Stazione Lolli",x:-1347.6,z:-908.6,heading:2},
    {site:"Stazione Fiera",x:-638.7,z:-2815.4,heading:1},
    {site:"Stazione Imperatore Federico",x:-1106.8,z:-3255.1,heading:13},
    {site:"Ex Stazione Lolli",x:-1332,z:-844.3,nx:.9265,nz:-.3763,closed:true},
  ];
  for (const stop of stops) {
    const a=stop.heading*Math.PI/8;
    const gate=stop.closed?stop:{...stop,nx:Math.sin(a),nz:Math.cos(a)};
    const p=await browser.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.goto('http://127.0.0.1:'+port+'/?help=0&debug&play&fixres&p2p=off&cloud=off&time=13&weather=clear&at='+[gate.x+11*gate.nx,gate.z+11*gate.nz,0].join(','));
    await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
    await p.evaluate(()=>game.setOnFoot(true));
    await p.waitForFunction(site=>game.driver3d()?.action==='Idle' && game.vehicle.walk.active.some(r=>r.site===site),{},gate.site);
    const result=await p.evaluate(({x,z,nx,nz,closed})=>{
      const {car,keys,walkPhysics}=game;
      function walk(side,from,dir){
        const th=Math.atan2(nx*dir,nz*dir);
        Object.assign(car,{x:x+side*nz+from*nx,z:z-side*nx+from*nz,th,footViewHeading:th,vx:0,vz:0,deck:0,lift:0});
        let rise=0;
        keys.KeyW=true;
        for(let i=0;i<360;i++){
          walkPhysics(1/120);
          rise=Math.max(rise,car.deck);
        }
        keys.KeyW=false;
        return {distance:((car.x-x)*nx+(car.z-z)*nz),rise};
      }
      // The old building is a closed facade. In front of the operating
      // stations the walker can descend to the back wall and return.
      if(closed)return [-5.7,0,5.7].map(side=>walk(side,4,-1));
      return [walk(0,4,-1),walk(0,-1,1),walk(-1.18,4,-1),walk(1.18,4,-1)];
    },gate);
    console.log(gate.site,result);
    if(gate.closed){
      for(const arch of result)assert.ok(arch.distance>.24 && arch.distance<.5 && arch.rise<.1);
    }else{
      const [inbound,outbound,...sides]=result;
      assert.ok(inbound.distance>-1.75 && inbound.distance<-1.6);
      assert.ok(outbound.distance>5);
      for(const path of [inbound,outbound])assert.ok(path.rise>.35 && path.rise<.48);
      for(const side of sides)assert.ok(side.distance>2.68 && side.distance<2.87 && side.rise<.25);
    }
    assert.deepEqual(errors,[]);
    await p.close();
  }
} finally {await browser.close();server.close()}
