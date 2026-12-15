// tools/release/withbrowser.sh node tools/bench/parking-kerb.mjs BUILD [--baseline]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try{
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&fixres&time=13&cloud=off&p2p=off&help=0&at=-2286,3040,3');
  await page.waitForFunction(()=>window.__props && [...__props.jobs.values()].some(j=>j.t.i===-5 && j.t.j===6 && j.phase===3) && !document.querySelector('#loading:not(.gone)'),{timeout:90000});
  const {readFileSync}=await import('node:fs');
  const road=JSON.parse(readFileSync('world/tiles/-5_6.json')).roads.find(r=>r.n?.includes('Palermo-Sciacca'));
  const stats=await page.evaluate(({p,cw})=>{
    const lane=[],outer=[];
    __props.phys.debugFootNear(-2290,3072,100,(kind,x,z,th,l,w,c)=>{
      if(kind!=='box'||z<3010||z>3120)return;
      let d=Infinity;
      for(let i=2;i<p.length;i+=2){
        const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],a=x-p[i-2],b=z-p[i-1];
        const t=Math.max(0,Math.min(1,(a*dx+b*dz)/(dx*dx+dz*dz||1)));
        d=Math.min(d,Math.hypot(a-t*dx,b-t*dz));
      }
      (d<cw/2 ? lane:outer).push([c.model,Math.round(x),Math.round(z),+d.toFixed(2)]);
    });
    return {lane,outer:outer.length};
  },road);
  console.log(stats);
  assert.deepEqual(errors,[]);
  if(!process.argv.includes('--baseline')){
    assert.equal(stats.lane.length,0);
    assert.ok(stats.outer>0);
  }
} finally {server.close();await browser.close()}
