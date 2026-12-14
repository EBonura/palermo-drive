// tools/release/withbrowser.sh node tools/perf/market-check.mjs <local build> <output folder> [hour]
// A daytime visual and timing sample followed by lifecycle checks in an isolated local page.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const [root,out,hour='13'] = process.argv.slice(2);
assert.ok(root && out && +hour>6.5 && +hour<20.5,'Expected build, screenshot directory and market opening hour');
await mkdir(out,{recursive:true});
const {server,port} = await startServer(path.resolve(root),'');
let browser;
try {
  browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,
    args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const p = await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if (r.status()>=400) errors.push([r.url(),r.status()]);});
  await p.setViewport({width:1152,height:648,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?time='+Number(hour)+'&weather=clear&keepgeo&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=338,-274,3.14');
  await p.waitForFunction(()=>window.game?.markets && !document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(resolve=>setTimeout(resolve,3200));
  for (const [id,...pose] of [
    ['fish',350.8,-264.2,2.1,.55,1.4,51],['meat',335.5,-258.6,1.65,.84,2.2,48],
    ['wide',350.8,-264.2,2.6,5,8,52],['fish-street',324.8,-293.5,1.6,2.1,.3,48],
    ['fruit',322.7,-336.7,1.79,2.1,-.33,50],['awning',320.6,-355.5,3.5,3,-.89,52]
  ]) {
    const sample = await p.evaluate(async ([x,z,h,dx,dz,f])=>{
      const y=game.groundY(x,z);
      game.filmCam=cam=>{
        cam.position.set(x+dx,y+h,z+dz);
        cam.lookAt(x,y+(h>3?1.62:1.02),z); cam.fov=f; cam.updateProjectionMatrix();
      };
      const frames=[],calls=[],triangles=[];
      let prev;
      for(let i=0;i<254;i++){
        const now=await new Promise(requestAnimationFrame);
        if(i>=44){
          frames.push(now-prev);
          calls.push(game.renderer.info.render.calls);
          triangles.push(game.renderer.info.render.triangles);
        }
        prev=now;
      }
      const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
      return {fps:1000*frames.length/frames.reduce((a,b)=>a+b),slow:frames.filter(x=>x>25).length,
        calls:median(calls),triangles:median(triangles)};
    },pose);
    console.log(id,sample);
    await p.screenshot({path:path.join(out,id+'.jpg'),quality:95});
  }
  console.log(await p.evaluate(()=>{
   const {markets:m,hooks,camera,pedestrians,scene}=game;
   const check=(x,msg)=>{if(!x)throw Error(msg)};
   const live=()=>m.stats().reduce((sum,s)=>sum+s.vendors,0);
   const count=[];
   for(const mk of m.markets){
     const [x,z]=mk.S[0];
     camera.position.set(x,6,z);m.update(1);m.update(1);
     count.push(live());check(live()>0&&live()<=36,'bad population');
     for(let kind=0;kind<5;kind++){
       const e=mk.ent.find(e=>e.part===1&&mk.S[e.i][3]===kind);
       const hit=()=>hooks.breakFence(e.segs[0],6,0,1,{vx:0,vz:-6,th:0});
       check(hit()&&!hit(),'repeat smash');check(mk.dead[e.i]&1,'missing dead bit');
     }
     camera.position.set(1e4,10,1e4);m.update(.6);check(live()===0,'population leak');
   }
   const night=pedestrians.night;
   camera.position.set(330,4,-250);
   pedestrians.night=()=>({hour:22});m.update(.6);check(m.markets.every(m=>!m.on),'night open');
   pedestrians.night=night;m.update(.6);check(live()>0,'no vendors');
   const wrecks=scene.children.filter(o=>o.name==='market_wreck');
   check(wrecks.length===10&&wrecks.every(o=>o.count===3),'wreck grouping');
   return {count,stats:m.stats(),wrecks:wrecks.length};
  }));
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.close();
}
