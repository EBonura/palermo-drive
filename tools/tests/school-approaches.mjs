// PD_CHROME=... node tools/tests/school-approaches.mjs dist-stg
import {SCHOOLS} from '../../src/landmarks/schools-data.js';
import {withCampusFront} from '../../src/landmarks/school-front-anchors.js';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';
const {server,port}=await startServer(resolve(process.argv[2]||'dist-stg'),'');
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser=await pp.launch({executablePath:CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const ids=['w80743059','w1427633603','w80920170','w1242785918'];
  const stops=ids.map(id=>withCampusFront(SCHOOLS.find(s=>s.osm===id)));
  for(const {wall:[x,z,nx,nz],n,gate,gateNormal} of stops){
    const site='school '+n[0];
    const p=await browser.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.goto('http://127.0.0.1:'+port+'/?help=0&debug&play&fixres&p2p=off&cloud=off&time=13&weather=clear&at='+[x+11*nx,z+11*nz,0].join(','));
    await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
    await p.evaluate(()=>game.setOnFoot(true));
    await p.waitForFunction(()=>game.driver3d()?.action==='Idle');
    await new Promise(r=>setTimeout(r,1200));
    const results=await p.evaluate(({x,z,nx,nz,gate,gateNormal})=>{
      const {keys,car,walkPhysics}=game;
      function walk(ux,uz,dir,from,ox=x,oz=z){
        const th=Math.atan2(ux*dir,uz*dir);
        Object.assign(car,{x:ox+ux*from,z:oz+uz*from,th,footViewHeading:th,vx:0,vz:0,deck:0,lift:0});
        keys.KeyW=true;
        let rise=0;
        for(let i=0;i<1200;i++){
          walkPhysics(1/120);
          rise=Math.max(rise,car.deck);
        }
        keys.KeyW=false;
        return [(car.x-ox)*ux+(car.z-oz)*uz,(car.x-ox)*uz-(car.z-oz)*ux,rise].map(t=>+t.toFixed(2));
      }
      const dist=Math.hypot(gate[0]-x,gate[1]-z), span=dist+5;
      const u=(gate[0]-x)/dist, v=(gate[1]-z)/dist;
      const paths=[walk(u,v,-1,span),walk(u,v,1,1),walk(nx,nz,-1,1.7)];
      // The separate approach to San Francesco turns at its courtyard gate.
      if(gateNormal){
        const [gx,gz]=gateNormal, ox=gate[0]+3*gx, oz=gate[1]+3*gz;
        paths.push(walk(-gz,gx,1,0,ox,oz),walk(-gz,gx,-1,38,ox,oz));
      }
      return paths;
    },{x,z,nx,nz,gate,gateNormal});
    console.log(site,results);
    const [[stop,drift],[exit],[door,side,rise]]=results;
    assert.ok(stop>0 && stop<.65 && Math.abs(drift)<2.3,site+' blocked approach');
    assert.ok(exit>Math.hypot(gate[0]-x,gate[1]-z)+.5,site+' blocked exit');
    assert.ok(door>.2 && door<.55 && Math.abs(side)<.18 && rise>.21 && rise<.45,site+' door or steps');
    if(gateNormal) assert.ok(results[3][0]>35 && results[4][0]<1,site+' blocked side lane');
    assert.deepEqual(errors,[]);
    await p.close();
  }
} finally {await browser.close();server.close()}
