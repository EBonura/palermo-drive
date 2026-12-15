import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
// Compare actual spawn-mask cells between the Belgio ramps. Optional
// second argument is a local build without the motorway exclusion.
import {readFileSync} from 'node:fs';
const tile=JSON.parse(readFileSync('world/tiles/-13_-16.json'));
const lines=tile.roads.filter(r=>r.n==='Raccordo per Via Belgio').map(r=>r.p);
assert.equal(lines.length,2);
async function sample(root){
  const srv=await startServer(resolve(root));
  const p=await browser.newPage();
  try{
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
    await p.goto('http://127.0.0.1:'+srv.port+'/?play&clean&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&at=-6231,-7565,0');
    await p.waitForFunction(()=>window.__peds?.N.n && !document.querySelector('#loading:not(.gone)'),{timeout:90000});
    await new Promise(r=>setTimeout(r,3000));
    return await p.evaluate(paths=>{
      const {cell}=window.__peds;
      const at=(p,z)=>{
        for(let i=0;i+3<p.length;i+=2){
          const t=(z-p[i+1])/(p[i+3]-p[i+1]);
          if(t>=0&&t<=1)return p[i]+t*(p[i+2]-p[i]);
        }
        throw Error('missing road section');
      };
      let median=0,side=0;
      for(let z=-7600;z<-7530;z+=.5){
        const [a,b]=paths.map(p=>at(p,z)).sort((x,y)=>x-y);
        for(let x=a;x<b;x+=.5)if(cell(x,z))median++;
        for(let d=18;d<38;d+=.5)side+=(cell(a-d,z)>0)+(cell(b+d,z)>0);
      }
      return {median,side};
    },lines);
  }finally{await p.close();srv.server.close()}
}
try{
  const current=await sample(process.argv[2]);console.log(current);
  if(process.argv[3]){
    const before=await sample(process.argv[3]);console.log(before);
    assert.ok(before.median>current.median);
    assert.equal(current.side,before.side);
  }
  assert.ok(current.side>100);
  assert.equal(current.median,0);
}finally{await browser.close()}
