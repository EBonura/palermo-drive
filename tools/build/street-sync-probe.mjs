// tools/release/withbrowser.sh node tools/build/street-sync-probe.mjs dist-stg
// Microbenchmark only. Sample a loaded pedestrian mask, then time the position
// maths in isolation. No AI, streaming, GPU or live relay in this measurement.
import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';
import { VENDOR_ROUTES } from '../../src/traffic/vendor-routes.js';
import { timeline, sampleStreet } from '../../src/traffic/street-timeline.js';
const browser=await puppeteer.launch({executablePath:CHROME,args:GPU_ARGS});
const {server,port}=await startServer(path.resolve(process.argv[2]||'dist-stg'));
try {
  const game=await browser.newPage();
  await game.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await game.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&time=13&weather=clear&p2p=off&cloud=off&at=160,-190,0',{waitUntil:'domcontentloaded'});
  await game.waitForFunction(()=>window.__peds?.N.n>0&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  const walks=await game.evaluate(()=>{
    const {walkCell}=window.__peds, paths=[];
    for(let x=60;x<260;x+=3) for(let z=-290;z<-90;z+=3){
      if(walkCell(x,z)!==1) continue;
      for(let angle=0;angle<Math.PI;angle+=Math.PI/8){
        const dx=Math.cos(angle), dz=Math.sin(angle);
        let d=0;
        while(d<20 && walkCell(x+dx*d,z+dz*d)===1) d+=.5;
        if(d<7) continue;
        const ex=x+dx*(d-.5),ez=z+dz*(d-.5);
        paths.push([x,z,ex,ez,ex,ez,x,z]);break;
      }
    }
    return paths;
  });
  await game.close();
  assert.ok(walks.length>0);
  console.log('Sample pavement paths',walks.length);
  const build=async(reverse)=>{
    const p=await browser.newPage();
    await p.addScriptTag({content:timeline.toString()+'\n'+sampleStreet.toString()});
    await p.evaluate(({roads,walks,reverse})=>{
      window.actors=[];
      for(let i=0;i<1060;i++){
        const id=reverse?1059-i:i, ped=id>=60;
        const pts=ped?walks[id%walks.length]:roads[id%roads.length];
        const ms=[];
        for(let j=0;j<pts.length;j+=2){
          const k=(j+2)%pts.length,d=Math.hypot(pts[k]-pts[j],pts[k+1]-pts[j+1]);
          ms.push(d ? Math.max(1,Math.round(1000*d/(ped?1.35:12))) : 1500);
        }
        actors.push({id,path:timeline(pts,ms),phase:(Math.imul(id,2654435761)>>>0),pose:{x:0,z:0,h:0,v:0}});
      }
      window.step=now=>{for(const a of actors)sampleStreet(a.path,a.phase,now,a.pose);};
      window.snapshot=now=>{step(now);return actors.map(a=>a.pose);};
    },{roads:VENDOR_ROUTES.slice(0,60),walks,reverse});
    return p;
  };
  const a=await build(false),epoch=Date.UTC(2026,11,18);
  await a.evaluate(t=>{for(let i=0;i<600;i++)step(t+i*1000/60);},epoch);
  const b=await build(true);
  for(const t of [epoch+10000,epoch+10317,epoch+9750307]){
    const left=await a.evaluate(t=>snapshot(t),t);
    const right=await b.evaluate(t=>snapshot(t),t);
    assert.deepEqual(left,right.reverse());
  }
  console.log('3180 matches including reverse load order and resume');
  await b.close();
  const cdp=await a.createCDPSession();
  for(const rate of [1,4,16]){
    await cdp.send('Emulation.setCPUThrottlingRate',{rate});
    console.log(rate,await a.evaluate(t=>{
      const ms=[];
      for(let batch=0;batch<55;batch++){
        const start=performance.now();
        for(let i=0;i<20;i++)step(t+(20*batch+i)*1000/60);
        if(batch>=5)ms.push((performance.now()-start)/20);
      }
      ms.sort((a,b)=>a-b);
      return {medianBatchMsPerFrame:ms[25],p95BatchMsPerFrame:ms[47]};
    },epoch));
  }
}finally{await browser.close();server.close();}
