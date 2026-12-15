// tools/release/withbrowser.sh node tools/bench/rubble-scale.mjs BUILD
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
async function survey(dir) {
  const srv=await startServer(resolve(dir));
  try {
    for(const [x,z] of [[305,-3781]]){
      const p=await browser.newPage(), errors=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
      await p.evaluateOnNewDocument(()=>{let seed=42;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});
      await p.goto('http://127.0.0.1:'+srv.port+'/?play&clean&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&at='+[x,z,0].join(','));
      const i=Math.floor(x/500),j=Math.floor(z/500);
      await p.waitForFunction((i,j)=>Array.from(window.__props?.jobs.values()||[]).some(q=>q.t.i===i&&q.t.j===j&&q.phase===3),{timeout:90000},i,j);
      const stats=await p.evaluate((i,j,x,z)=>{
        const q=[...window.__props.jobs.values()].find(q=>q.t.i===i&&q.t.j===j);

        const results=[];
        for(const m of q.inst.meshes){
          if(!m.name.startsWith('prop_rubble'))continue;
          const a=m.instanceMatrix.array;
          for(let k=0;k<m.count;k++){
            const X=a[k*16+12],Z=a[k*16+14]
            if(Math.hypot(x-X,z-Z)<22)results.push([m.name,X.toFixed(1),Z.toFixed(1),a[k*16+5]]);
          }
        }
        return results;
      },i,j,x,z);
      assert.deepEqual(errors,[]);
      for(const [model,,,scale] of stats)assert.ok(scale>=.549 && scale<=1.181,model+' scale '+scale);
      const cells=name=>stats.filter(([m])=>m===name).map(row=>row.slice(1));
      const full=cells('prop_rubble2');
      assert.ok(full.length>=2,'Missing the Rampolla cluster');
      for(const suffix of ['_lo','_lo2'])assert.deepEqual(cells('prop_rubble2'+suffix),full);
      console.log('Rampolla',full.length,'clusters, maximum scale',Math.max(...stats.map(row=>row[3])));
      await p.close();
    }
  }finally{srv.server.close()}
}
try{await survey(process.argv[2])}finally{await browser.close()}
