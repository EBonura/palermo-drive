// PD_CHROME=... node tools/tests/massimo-walk.mjs dist-stg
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
  await p.goto('http://127.0.0.1:'+port+'/?help=0&debug&play&fixres&p2p=off&cloud=off&time=13&weather=clear&at=-290,-517,-1.11');
  await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
  await p.evaluate(()=>game.setOnFoot(true));
  await p.waitForFunction(()=>game.driver3d()?.action==='Idle' && game.vehicle.walk.active.some(r=>r.site==='Teatro Massimo'));
  const result=await p.evaluate(()=>{
    const {car,vehicle,keys,walkPhysics}=game;
    const dx=.898,dz=-.44, yaw=Math.atan2(-dx,-dz);
    const along=()=>dx*(car.x+377.05)+dz*(car.z+486.46);
    const start=r=>Object.assign(car,{x:-377.05+r*dz+89*dx,z:-486.46-r*dx+89*dz,th:yaw,footViewHeading:yaw,vx:0,vz:0,deck:0,lift:0});
    function move(){
      let rise=0;
      keys.KeyW=true;
      for(let i=0;i<620;i++){
        const h=car.deck;
        walkPhysics(1/120);
        rise=Math.max(rise,car.deck-h);
      }
      keys.KeyW=false;
      return {position:along(),height:car.deck,rise};
    }
    start(-3.7);
    const up=move();
    Object.assign(car,{th:yaw+Math.PI,footViewHeading:yaw+Math.PI,vx:0,vz:0});
    const down=move();
    start(-3.7+12);
    const lion=move();
    vehicle.updateWalk({x:car.x,z:car.z,onFoot:false},.016);
    return {up,down,lion,released:!vehicle.walk.active.length};
  });
  console.log(result);
  const {up,down,lion,released}=result;
  assert.ok(up.position<77.5 && up.position>75 && up.height>3.4 && up.rise<.25);
  assert.ok(down.position>87 && down.height<.2);
  assert.ok(lion.position>85 && lion.height<.3);
  assert.ok(released);
  assert.deepEqual(errors,[]);
} finally {await browser.close();server.close()}
