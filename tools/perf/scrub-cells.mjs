// tools/release/withbrowser.sh node tools/perf/scrub-cells.mjs <build> <out> [hour]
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
  await p.goto('http://127.0.0.1:'+port+'/?'+(plain?'detail=off&':'')+(process.argv.includes('--local')?'localmasks&':'')+'time='+Number(hour)+'&weather=clear&keepgeo&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=-3178.2,-9188.7,-.44269259');
  await p.waitForFunction(()=>window.game?.markets && !document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(resolve=>setTimeout(resolve,3200));
  const counts=await p.evaluate(async ()=>{
    const cells=[];
    game.scene.traverse(m=>{
      if(m.name!=='prop_spr')return;
      const g=m.geometry;
      const buffers=m.isInstancedMesh?[m.instanceMatrix,m.instanceColor]:[g.attributes.plant,g.attributes.plantTint];
      cells.push({count:m.isInstancedMesh?m.count:g.instanceCount,
        bytes:buffers.reduce((n,b)=>n+b.array.byteLength,0),geometry:m.isInstancedMesh?0:
          ['position','normal','uv'].reduce((n,k)=>n+g.attributes[k].array.byteLength,g.index.array.byteLength)});
    });
    const draws=new Set();
    const render=game.renderer.renderBufferDirect;
    game.renderer.renderBufferDirect=function(camera,scene,g,mat,m){
      if(m.name==='prop_spr')draws.add(m.id);
      return render.apply(this,arguments);
    };
    try{for(let i=0;i<30;i++)await new Promise(requestAnimationFrame);}
    finally{game.renderer.renderBufferDirect=render;}
    return {cells:cells.length,submitted:draws.size,plants:cells.reduce((n,c)=>n+c.count,0),
      geometry:cells.reduce((n,c)=>n+c.geometry,0),bytes:cells.reduce((n,c)=>n+c.bytes,0)};
  });
  await p.screenshot({path:path.join(out,'valdesi-'+hour+'.jpg'),quality:94});
  console.log({counts,errors});
  assert.ok(counts.plants>0&&counts.submitted>0);
  assert.equal(counts.bytes,counts.plants*(process.argv.includes('--baseline')?76:process.argv.includes('--float-tint')?32:20));
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.close();
}
