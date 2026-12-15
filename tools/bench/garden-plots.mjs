// tools/release/withbrowser.sh node tools/bench/garden-plots.mjs BUILD [comparison build]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
async function survey(dir) {
  const srv=await startServer(resolve(dir));
  const results=[];
  try {
    for(const [x,z] of [[-4780,-9279],[-4100,-9640],[3735,3892]]){
      const p=await browser.newPage(), errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
      await p.evaluateOnNewDocument(()=>{let seed=42;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});
      await p.goto('http://127.0.0.1:'+srv.port+'/?play&clean&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&at='+[x,z,0].join(','));
      const i=Math.floor(x/500),j=Math.floor(z/500);
      await p.waitForFunction((i,j)=>Array.from(window.__props?.jobs.values()||[]).some(q=>q.t.i===i&&q.t.j===j&&q.phase===3),{timeout:90000},i,j);
      const stats=await p.evaluate((i,j,x,z)=>{
        const q=[...window.__props.jobs.values()].find(q=>q.t.i===i&&q.t.j===j);
        let count=0,near=0,area=0,tall=0,hash=17,cells=0;
        for(const m of q.inst.meshes){
          if(m.name!=='prop_spr')continue;
          const {plant,plantTint}=m.geometry.attributes;
          cells++;
          for(const a of [plant,plantTint])for(const b of new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength))hash=Math.imul(hash^b,16777619);
          count+=plant.count;
          for(let n=0;n<plant.count;n++){
            if(Math.hypot(x-plant.getX(n),z-plant.getZ(n))>55)continue;
            const h=plant.getW(n);
            near++;area+=h*h;
            if(h>2)tall++;
          }
        }
        return {i,j,count,near,area:Math.round(area),tall,hash,cells};
      },i,j,x,z);
      console.log(JSON.stringify(stats));
      assert.ok(stats.count>0 && stats.near>0);
      assert.deepEqual(errors,[]);
      results.push(stats);
      await p.close();
    }
    return results;
  } finally {srv.server.close()}
}
try {
  const current=await survey(process.argv[2]);
  if(process.argv[3]){
    const old=await survey(process.argv[3]);
    for(const k of [0,1]){
      assert.ok(current[k].area<old[k].area);
      assert.ok(current[k].count<=old[k].count);
    }
    assert.deepEqual(current[2],old[2]);
  }
}finally{await browser.close()}
