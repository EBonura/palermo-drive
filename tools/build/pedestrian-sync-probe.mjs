// tools/release/withbrowser.sh node tools/build/pedestrian-sync-probe.mjs dist-stg
import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';
const browser=await puppeteer.launch({executablePath:CHROME,args:GPU_ARGS});
const {server,port}=await startServer(path.resolve(process.argv[2]||'dist-stg'));
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message);});
  await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  for (const site of ['17,0','-2737,883','-2682,-9072']) for (const sync of ['on','off']){
    await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&weather=clear&p2p=off&cloud=off&time=13&at='+site+',0&streets='+sync,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__peds?.N.n>0&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
    const data=await page.evaluate(async()=>{
      const {streetIds:ids,ST,N,V,X,Z,stats,cell}=window.__peds;
      const next=()=>new Promise(requestAnimationFrame);
      for(let j=0;j<120;j++)await next();
      const times=[];
      for(let j=0;j<90;j++){await next();times.push(stats.ms);}
      const n=N.n, shared=new Set(ids.slice(0,n).filter(Boolean)).size;
      let walking=0, blocked=0, near=0;
      for(let i=0;i<n;i++){
        if(V[i]>.1)walking++;
        if(!cell(X[i],Z[i]))blocked++;
        if(Math.hypot(X[i]-game.car.x,Z[i]-game.car.z)<50)near++;
      }
      times.sort((a,b)=>a-b);
      const replay=game.pedestrians.applyStreetEvent;
      const i=ids.findIndex((id,i)=>id&&ST[i]<3);
      let hit=false;
      if (i!==-1){
        if(replay(ids[i],'hit',4,3,10,X[i]+40,Z[i])) throw Error('accepted distant hit');
        hit=replay(ids[i],'hit',4,3,10,X[i],Z[i],.2)&&window.__peds.HOP[i]>1&&ST[i]===4&&!replay(ids[i],'hit',4,3,10,X[i],Z[i]);
      }
      const bathers=window.__peds.beach.bathers;
      const w=bathers.find(b=>b.id&&b.st===0);
      if(w && !replay(w.id,'hit',2,3,7,w.x,w.z))throw Error('swimmer hit');
      let dodge;
      if (i!==-1 && Math.abs(game.car.x-17)<50) {
        const {streetPaths,streetTime,stepDodgeChecks}=window.__peds;
        const projection=k=>{
          const p=streetPaths[k],t=(streetTime()+p.phase)%p.period;
          const d=Math.max(0,Math.min(t,2*p.travel-t))*p.speed;
          return Math.hypot(X[k]-p.x-p.dx*d,Z[k]-p.z-p.dz*d);
        };
        const movers=[];
        for(let j=0;j<n&&movers.length<8;j++) if(ids[j]&&ST[j]<2){
          stepDodgeChecks(.05,{x:X[j]-.3,z:Z[j]-4,vx:0,vz:12},12);
          if(ST[j]===3)movers.push(ids[j]);
        }
        const begin=streetTime();
        while(streetTime()-begin<6)await next();
        const distances=movers.map(id=>ids.indexOf(id)).filter(i=>i>=0).map(projection);
        dodge={count:movers.length,back:distances.filter(d=>d<.3).length,distances};
      }
      return {n,shared,walking,near,blocked,hit,dodge,bathers:bathers.length,syncedBeach:!!w,median:times[45],p95:times[85]};
    });
    console.log(site,sync,JSON.stringify(data));
    assert.equal(data.hit,sync==='on');
    assert.ok(data.n>0&&data.walking>0);
    assert.equal(errors.length,0);
  }
}finally{await browser.close();server.close();}
