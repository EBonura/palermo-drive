// tools/release/withbrowser.sh node tools/tests/sound-dawn.mjs <built site>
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
  await p.goto('http://127.0.0.1:'+port+'/?debug&play&help=0&p2p=off&cloud=off&time=21&at=50.8,80.5,0');
  await p.waitForFunction(()=>window.__sound && window.__dancehall?.api.open() && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  await p.evaluate(()=>{
    const {x,z}=game.car;
    const slot=Object.assign(__sound.slot,{x,z,quoted:{d:1900,len:2660,pay:22}});
    __missions.X.start(slot);
  });
  await p.waitForFunction(()=>__sound.run?.phase==='ride',{timeout:8000});
  await p.evaluate(()=>game.dayNight.jumpTo(4.1));
  await p.waitForFunction(()=>!__dancehall.state().night && Math.abs(game.dayNight.time.hour-4.1)<.01,{timeout:6000});
  const delivery=await p.evaluate(()=>{
    const {X}=__missions, r=__sound.run;
    const {x,z}=__dancehall.api.dest;
    Object.assign(game.car,{x,z,vx:0,vz:0,vf:0});
    X.kinds.sound.update(.016);
    return {ok:r.ok,pay:r.total,phase:r.phase,hour:game.dayNight.time.hour};
  });
  console.log(delivery);
  assert.ok(delivery.ok && delivery.pay>0 && delivery.phase==='drop' && Math.abs(delivery.hour-4.1)<.01);
  assert.deepEqual(errors,[]);
} finally {await b.close();server.close()}
