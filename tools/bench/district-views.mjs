// tools/release/withbrowser.sh node tools/bench/district-views.mjs <build> <output> [spot,...] [hour] [weather]
// IDs may also be tile coordinates, e.g. -5_-18,-10_-19.
import {tileDrive,tileLook,routeOffset} from '../perf/tile-drive.mjs';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {SCENES,PAGE_DRIVER} from '../perf/drives.mjs';
import {startServer} from '../build/serve.mjs';
const require=createRequire(resolve('tools/build/package.json'));
const bounds=JSON.parse(readFileSync(new URL('../../world/manifest.json',import.meta.url))).bbox;
const weather=process.argv[6]||'clear';
assert.ok(['clear','rain','scirocco','overcast','cumulus'].includes(weather));
const out=resolve(process.argv[3]);
const bundle=readFileSync(resolve(process.argv[2],'index.html'),'utf8')
  .match(/src=["'](?:\.\/)?js\/(app\.[\w-]+\.js)["']/)?.[1];
mkdirSync(out,{recursive:true});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try{
  const shots=[];
  for(const id of (process.argv[4]||'villini,sperone,zen,brancaccio,arenella,uditore,cep,oreto,tn,sferra,foroFlight').split(',')){
    const p=await browser.newPage(),errors=[];
    try{
      const select = process.env.PD_SURVEY_STATIC==="1" ? tileLook : tileDrive;
      const scene = /^-?\d+_-?\d+$/.test(id)
        ? select(JSON.parse(readFileSync(new URL('../../world/tiles/'+id+'.json',import.meta.url))),bounds,id)
        : SCENES[id];
      assert.ok(scene?.line, 'No suitable driving segment for '+id);
      const {name,line,v,altitude}=scene;
      const [x,z,u,w]=line, hour=Number(process.argv[5]||(shots.length%2?22:13));
      const at=[x,z,Math.atan2(u-x,w-z)];
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|\[world\] task/i.test(m.text()))errors.push(m.text())});
      await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
      await p.evaluateOnNewDocument(()=>{
        let seed=42;
        Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      });
      await p.goto('http://127.0.0.1:'+port+'/?play&clean&fixres&debug&time='+hour+'&weather='+weather+'&help=0&cloud=off&p2p=off&at='+at.join(','));
      await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
      if(scene.stationary)await p.evaluate(at=>{
        // A URL freeze can fire before the terrain loads, leaving the car
        // level on a slope. Settle on the loaded surface, then hold just
        // the survey vehicle so gravity cannot roll it down a steep track.
        window.game.placeAt(...at);
        setTimeout(()=>window.game.vehicle.holdSim(true),350);
      },at);
      await new Promise(r=>setTimeout(r,3200));
      if(!scene.stationary){
        await p.evaluate(PAGE_DRIVER);
        await p.evaluate((...args)=>window.__drv.start(...args),line,v,altitude);
        await new Promise(r=>setTimeout(r,altitude?9500:2800));
      }
      // Record transient physics states with the shot. An airborne pedestrian
      // or overturned car in a still can otherwise look like a placement error.
      const status=await p.evaluate(()=>{
        const p=window.__peds,car=window.game.car;
        const state=window.__drv?.status() ?? {stationary:true,x:car.x,z:car.z};
        state.weather=window.game.weather.WX.name;
        state.wet=window.game.weather.WX.wet;
        state.airbornePeople=[];
        for(let i=0;i<(p?.N.n||0);i++)if(p.HOP[i]>.5)
          state.airbornePeople.push([p.X[i],p.Z[i],p.HOP[i]]);
        state.tumbling=(game.traffic?.debug?.vs||[]).filter(v=>v.fly)
          .map(v=>[v.x,v.z,v.fly.y,v.roll,v.pitch]);
        // Candidate overlaps only. A projected sprite can overlap the car
        // without its feet ever entering the box. Ignore grazing contacts.
        state.insideParked=[];
        window.__props?.phys.debugFootNear(state.x,state.z,55,(kind,x,z,th,l,w,c)=>{
          if(kind!=='box')return;
          const sn=Math.sin(th), cs=Math.cos(th);
          for(let i=0;i<(p?.N.n||0);i++){
            if(p.ST[i]>2)continue;
            const dx=p.X[i]-x,dz=p.Z[i]-z;
            const depth=Math.min(w*.5-Math.abs(dx*cs-dz*sn),l*.5-Math.abs(dx*sn+dz*cs));
            if(depth>.1)state.insideParked.push({i,x:p.X[i],z:p.Z[i],model:c.model,depth});
          }
        });
        return state;
      });
      assert.equal(!!status.stationary,!!scene.stationary);
      status.routeOffset=routeOffset(line,status.x,status.z);
      const file=id+'-'+hour+'.jpg';
      await p.screenshot({path:resolve(out,file),quality:91});
      console.log(id,hour,status.stationary?'static':status.dist,errors.length);
      assert.deepEqual(errors,[]);
      assert.equal(status.weather,weather);
      shots.push({name,id,hour,weather,file,status,bundle});
      writeFileSync(resolve(out,'shots.json'),JSON.stringify(shots,null,2));
    }finally{await p.close()}
  }
}finally{server.close();await browser.close()}
