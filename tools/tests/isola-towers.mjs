// PD_CHROME=... node tools/tests/isola-towers.mjs dist-stg
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';
const {server,port}=await startServer(resolve(process.argv[2]||'dist-stg'),'');
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser=await pp.launch({executablePath:CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  for(const [site,x,z] of [['Torre di Dentro',-10184.1,-9519.8],['Torre di Fuori',-11017.35,-10567.95]]){
    const p=await browser.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.goto('http://127.0.0.1:'+port+'/?help=0&debug&play&fixres&p2p=off&cloud=off&time=13&weather=clear&at='+[x+15,z-9,0].join(','));
    await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
    await p.evaluate(()=>game.setOnFoot(true));
    await p.waitForFunction(site=>game.driver3d()?.action==='Idle' && game.vehicle.walk.active.some(r=>r.site===site),{},site);
    const result=await p.evaluate(({site,x,z})=>{
      const {car,keys,walkPhysics}=game;
      function walk(th,hz,seconds){
        Object.assign(car,{th,footViewHeading:th,vx:0,vz:0});
        let rise=0,changes=0;
        keys.KeyW=true;
        for(let i=0;i<hz*seconds;i++){
          const prev=car.deck;
          walkPhysics(1/hz);
          if(car.deck-prev>.14)changes++;
          rise=Math.max(rise,car.deck);
        }
        keys.KeyW=false;
        return {x:car.x-x,z:car.z-z,rise,deck:car.deck,changes};
      }
      if(site==='Torre di Dentro')return [[30,0],[60,-.32],[60,0],[60,.32],[120,0]].map(([hz,offset])=>{
        Object.assign(car,{x:x-17,z:z+offset,deck:0,lift:0});
        return [walk(Math.PI/2,hz,6),walk(-Math.PI/2,hz,5)];
      });
      return [0,1,2,3].map(i=>{
        const a=Math.atan2(.57,.822)+i*Math.PI/2;
        Object.assign(car,{x:x+13*Math.sin(a),z:z+13*Math.cos(a),deck:0,lift:0});
        return walk(a+Math.PI,60,5);
      });
    },{site,x,z});
    if(site==='Torre di Dentro'){
      for(const [up,down] of result){
        // Allow for the terrain at the first step. A landing reached by
        // jumping or falling through the tower would fail these checks.
        assert.ok(up.changes>=34 && up.changes<=36,JSON.stringify(up));
        assert.ok(up.x>-5.8 && up.x<-5.1 && up.deck>8.3 && up.deck<8.8);
        assert.ok(down.x<-17 && down.deck<.02);
      }
    }else{
      // Each approach must meet the bank before reaching the hollow centre.
      for(const edge of result){
        const distance=Math.hypot(edge.x,edge.z);
        assert.ok(distance>6.7 && distance<7.9 && edge.rise<.3,JSON.stringify(edge));
      }
    }
    console.log(site,result.length,site==='Torre di Dentro'?'stair round trips':'rubble approaches');
    assert.deepEqual(errors,[]);
    await p.close();
  }
} finally {await browser.close();server.close()}
