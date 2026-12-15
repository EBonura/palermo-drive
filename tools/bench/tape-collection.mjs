// tools/release/withbrowser.sh node tools/bench/tape-collection.mjs <build>
// Offline, throwaway browser profile only. Exercise every baked collection
// point without moving the world streamer, then reload the completed save.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
const require=createRequire(resolve('tools/build/package.json'));
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await p.goto('http://127.0.0.1:'+port+'/?time=13&play&debug&help=0&p2p=off&cloud=off&at=1434,243.9,-2.61');
  const ready=()=>p.waitForFunction(()=>window.game?.tapes&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await ready();
  const results=await p.evaluate(()=>{
    const {tapes,scene}=game, points=tapes.map();
    const groups=()=>scene.children.filter(m=>m.userData?.bm&&m.userData?.s&&m.userData?.m);
    const faces=new Set();
    for(const pt of points){
      tapes.update(.02,{x:pt.x+10,z:pt.z});
      for(const group of groups())faces.add(group.userData.m.material.map.uuid);
      tapes.update(.02,pt);
      tapes.update(.6,pt);
    }
    return {...tapes.progress(),points:points.length,faces:faces.size,active:groups().length};
  });
  assert.deepEqual(results,{total:31,found:31,points:31,faces:1,active:0});
  await p.reload();
  await ready();
  const loaded=await p.evaluate(()=>{
    for(const pt of game.tapes.map())game.tapes.update(.1,pt);
    return {...game.tapes.progress(),visible:game.scene.children.some(m=>m.userData?.bm&&m.userData?.s&&m.userData?.m)};
  });
  assert.deepEqual(loaded,{total:31,found:31,visible:false});
  assert.deepEqual(errors,[]);
  console.log({results,loaded});
}finally{await browser.close();server.close()}
