// tools/release/withbrowser.sh node tools/perf/forecourts.mjs <build> <out> [hour]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const [root,out,hour='13'] = process.argv.slice(2);
const plain=process.argv.includes('--plain');

assert.ok(root && out && +hour>=0 && +hour<24,'Expected build, screenshot directory and hour');
await mkdir(out,{recursive:true});
const {server,port} = await startServer(path.resolve(root),'');
let browser;
try {
  browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,
    args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const p = await browser.newPage(), errors=[];
  p.on('console',m=>{ if(m.type()==='error' && /shader|WebGL/i.test(m.text())) errors.push(m.text().slice(-600)); });
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if (r.status()>=400) errors.push([r.url(),r.status()]);});
  await p.setViewport({width:1152,height:648,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?'+(plain?'detail=off&':'')+(process.argv.includes('--local')?'localmasks&':'')+'time='+Number(hour)+'&weather=clear&keepgeo&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=-5321,-1633,0');
  await p.waitForFunction(()=>window.game?.markets && !document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(resolve=>setTimeout(resolve,3200));
  const n=await p.evaluate(()=>{
    let n=0;
    game.scene.traverse(m=>{if(m.name==='prop_fuel')n++;});
    return n;
  });
  assert.ok(n>0);
  for(const [id,eye,target] of [
    ['road',[22,3,-20],[3,2,0]], ['pump',[7,1.5,-5],[5.4,1,-2.25]],
    ['rates',[22,4,-13],[15,4,-11.5]], ['kiosk',[5,1.6,3.6],[6,1.5,7.1]],
    ['under',[-7,1.7,-7],[0,2.5,0]]
  ]){
    await p.evaluate(async ({eye,target})=>{
      const x=-5321.3,z=-1619.6,y=game.groundY(x,z)+(game.world.raised(x,z)?.15:0);
      const pos=([a,b,c])=>[x+a*.8696+c*.4938,y+b,z-a*.4938+c*.8696];
      game.filmCam=cam=>{
        cam.position.set(...pos(eye));
        cam.lookAt(...pos(target)); cam.near=.15; cam.fov=48; cam.updateProjectionMatrix();
      };
      for(let i=0;i<25;i++) await new Promise(requestAnimationFrame);
    },{eye,target});
    await p.screenshot({path:path.join(out,id+'.jpg'),quality:94});
  }
  console.log({n,errors});
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.close();
}
