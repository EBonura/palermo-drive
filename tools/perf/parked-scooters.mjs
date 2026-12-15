// tools/release/withbrowser.sh node tools/perf/parked-scooters.mjs <build> <out> [hour] [--baseline]
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const [root,out,hour='13'] = process.argv.slice(2);
const plain=process.argv.includes('--plain');
const baseline=process.argv.includes('--baseline');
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
  await p.goto('http://127.0.0.1:'+port+'/?'+(plain?'detail=off&':'')+(process.argv.includes('--local')?'localmasks&':'')+'time='+Number(hour)+'&weather=clear&keepgeo&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=-2682,-9072,2.2');
  await p.waitForFunction(()=>window.game?.markets && !document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(resolve=>setTimeout(resolve,3200));
  const pose=await p.evaluate(()=>{
    const candidates=[];
    for(const cell of window.__props.phys.grid.values())for(const c of cell){
      if(c?.model!=='scooter'||!c.im||c.dead)continue;
      const gaps=[.62,-.58].map(u=>{
        const x=c.x+Math.sin(c.rot)*u,z=c.z+Math.cos(c.rot)*u;
        return c.y-game.groundY(x,z)-(game.world.raised(x,z)?.15:0);
      });
      candidates.push({x:c.x,z:c.z,gaps});
    }
    const d=c=>Math.hypot(c.x+2585,c.z+8991);
    candidates.sort((a,b)=>d(a)-d(b));
    return {count:candidates.length,row:candidates.filter(c=>d(c)<4)};
  });
  console.log(JSON.stringify(pose));
  assert.ok(pose.count);
  if(!baseline){
    assert.ok(pose.row.length>=3);
    for(const c of pose.row){
      assert.ok(c.gaps.every(v=>Math.abs(v)<.046),JSON.stringify(c));
      for(const b of pose.row)if(b!==c)assert.ok(Math.hypot(b.x-c.x,b.z-c.z)>.85);
    }
  }
  const x=-2585.6,z=-8991.3,rot=2.64;
  for(const [id,d] of [['near',3.8],['street',12],['far',42]]){
    console.log(id,await p.evaluate(async ({x,z,rot,d})=>{
      const y=game.groundY(x,z);
      game.filmCam=cam=>{
        cam.position.set(x+Math.sin(rot+1.1)*d,y+1.3+.15*d,z+Math.cos(rot+1.1)*d);
        cam.lookAt(x,y+.72,z); cam.near=.2; cam.fov=47; cam.updateProjectionMatrix();
      };
      const frames=[],calls=[],tris=[];
      let t;
      for(let i=0;i<152;i++){
        const now=await new Promise(requestAnimationFrame);
        if(i>=32){
          frames.push(now-t);
          calls.push(game.renderer.info.render.calls);
          tris.push(game.renderer.info.render.triangles);
        }
        t=now;
      }
      const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
      const tiers=[];
      game.scene.traverse(m=>{
        if(m.name!=='prop_scooter'||!m.userData.streetLevels||tiers.length)return;
        for(const g of m.userData.streetLevels)tiers.push((g.index||g.attributes.position).count/3);
      });
      return {calls:median(calls),tris:median(tris),slow:frames.filter(x=>x>25).length,tiers};
    },{x,z,rot,d}));
    await p.screenshot({path:path.join(out,id+'.jpg'),quality:94});
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.close();
}
