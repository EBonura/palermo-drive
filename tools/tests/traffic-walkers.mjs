// Replay the gas seller crossing a pedestrian by Palazzo Alliata on the
// packaged town and real walk mask. The render loop cannot move either
// actor during this synchronous replay. No relay connection is required.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from '../build/serve.mjs';
import { footBox } from '../../src/player/foot-collisions.js';

const puppet=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppet.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--enable-gpu','--use-angle=metal']});
const srv=await startServer(path.resolve(process.argv[2]||'dist-stg'));
try {
  for(const mode of ['on','off']){
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
    await page.evaluateOnNewDocument(()=>{
      let seed=75;
      Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
      const start=performance.now();
      Date.now=()=>1765729181250+Math.floor(performance.now()-start);
      // Somebody on their feet, 4 to 18 m from the car, with room on both sides.
      window.inReach=i=>{
        const p=__peds, x=p.X[i],z=p.Z[i], d=Math.hypot(x-game.car.x,z-game.car.z);
        return p.ST[i]<=2 && d>=4 && d<=18 && [-1,-.5,0,.5,1].every(dx=>p.walkCell(x+dx,z));
      };
    });
    await page.goto('http://127.0.0.1:'+srv.port+'/?play&debug&clean&help=0&fixres&time=13&weather=clear&p2p=off&cloud=off&at=-100,100,0&streets='+mode,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)')&&window.__peds?.N.n>10,{timeout:90000});
    // The first people can all be streets away: for a moment after the loading screen nobody may be near the car yet.
    await page.waitForFunction(()=>{for(let i=0;i<__peds.N.n;i++)if(inReach(i))return true;return false;},{timeout:30000});
    const result=await page.evaluate(()=>{
      const {camera,traffic,pedestrians}=game, p=__peds;
      const trace=[];
      const ty=traffic.debug.TYPES.bummularu;
      const before=traffic.vehicles.slice();
      for(let i=0;i<p.N.n;i++){
        if(!inReach(i))continue;
        const x=p.X[i],z=p.Z[i], id=p.UID[i];
        const v={ty,streetId:9999,v:12,x,z:z-5,h:0,route:[]};
        traffic.vehicles.length=0;
        traffic.vehicles.push(v);
        // 0.6 m per frame, well above the player's 18 cm safety cap.
        for(let j=0;j<18;j++){
          v.z+=.6;
          pedestrians.update(.05,camera);
          if(p.UID[i]!==id)throw Error('walker identity changed during collision');
          trace.push({x:p.X[i],z:p.Z[i],vx:v.x,vz:v.z});
        }
        break;
      }
      traffic.vehicles.length=0;
      traffic.vehicles.push(...before);
      return {trace,L:ty.L,W:ty.W,shared:p.streetIds.some(Boolean)};
    });
    assert.equal(result.shared,mode==='on');
    assert.equal(result.trace.length,18);
    const collisions=result.trace.filter(pt=>footBox(pt,pt.vx,pt.vz,0,result.L,result.W,.29,true));
    console.log({mode,samples:result.trace.length,overlaps:collisions.length});
    assert.deepEqual(collisions,[]);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); srv.server.close(); }
