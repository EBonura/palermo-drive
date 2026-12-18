// tools/release/withbrowser.sh node tools/tests/flight-camera.mjs <built site>
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
import assert from 'node:assert/strict';
const b=await createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core').launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]));
try {
  const p=await b.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:'+port+'/?debug&play&help=0&p2p=off&cloud=off&time=13&at=50.8,80.5,0');
  await p.waitForFunction(()=>window.game?.car && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  const result=await p.evaluate(()=>{
    const {car,camera,updateCamera,groundY}=game;
    Object.assign(car,{flying:true,wings:true,agl:70,fy:groundY(car.x,car.z)+70,lift:70,
      vx:0,vz:45,vf:45,th:0,w:0,hop:0});
    return [0,1].map(nosAmt=>{
      car.nosAmt=nosAmt;
      for(let i=0;i<360;i++)updateCamera(1/60);
      const at=camera.position.clone(),rot=camera.quaternion.clone();
      let drift=0,angle=0;
      for(let i=0;i<120;i++){
        updateCamera(1/60);
        drift=Math.max(drift,at.distanceTo(camera.position));
        angle=Math.max(angle,rot.angleTo(camera.quaternion));
      }
      return {nosAmt,drift,angle,height:at.y-car.fy};
    });
  });
  console.log(result);
  assert.deepEqual(errors,[]);
  for(const r of result)assert.ok(r.drift<.001 && r.angle<.0001 && Math.abs(r.height)<20);
}finally{server.close();await b.close();}
