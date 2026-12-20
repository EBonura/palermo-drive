// PD_CHROME=... node tools/tests/historic-gates.mjs dist-stg
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';
const {server,port}=await startServer(resolve(process.argv[2]||'dist-stg'),'');
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser=await pp.launch({executablePath:CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const gates=[
    {site:"Porta dei Leoni",x:-1506.85,z:-3450.9,nx:-.69,nz:.724,side:4.55,edge:2,pier:1,limit:2.5},
    {site:"Porta di Vicari",x:330.17,z:616.38,nx:.413,nz:.911,side:9.25,pier:1,limit:2.6},
    {site:"Porta Mazzara",x:-494.65,z:788.75,nx:.702,nz:-.712,side:2,approach:3.5,pier:1.5,limit:1.95,rail:true},
    {site:"Porta Nuova",x:-750.8,z:395.6,nx:.907,nz:-.42,side:5.65,approach:12,pier:8.9,edge:2.2},
    {site:"Porta Sant'Agata",x:39.8,z:674.4,nx:.24,nz:.9708,side:3},
    {site:"Porta Carini, west pylon",x:-659.9,z:-386.1,nx:-.246,nz:-.969,side:6.1},
    {site:"Porta Reale",x:1130.15,z:140.6,nx:.465,nz:.885,side:8.2},
    {site:"Porta dei Greci",x:1114.85,z:-47.85,nx:.7478,nz:-.66395,side:4,approach:10.5,pier:7.15,edge:2},
    {site:"Porta Felice",x:875.8,z:-435.975,nx:.8821,nz:-.4711,approach:9.7,side:14,pier:6.5,basin:9.5},
  ];
  for (const gate of gates) {
    const p=await browser.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.goto('http://127.0.0.1:'+port+'/?help=0&debug&play&fixres&p2p=off&cloud=off&time=13&weather=clear&at='+[gate.x+11*gate.nx,gate.z+11*gate.nz,0].join(','));
    await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
    await p.evaluate(()=>game.setOnFoot(true));
    await p.waitForFunction(site=>game.driver3d()?.action==='Idle' && game.vehicle.walk.active.some(r=>r.site===site),{},gate.site);
    const result=await p.evaluate(({x,z,nx,nz,side,edge,basin,rail,approach=5})=>{
      const {car,keys,walkPhysics}=game;
      function pass(side,dir,alongFence=false){
        const ax=alongFence?-nz:nx, az=alongFence?nx:nz;
        const yaw=Math.atan2(-ax,-az);
        const th=dir===1?yaw:yaw+Math.PI;
        Object.assign(car,{x:x+side*az+approach*ax*dir,z:z-side*ax+approach*az*dir,th,footViewHeading:th,vx:0,vz:0,deck:0,lift:0});
        let rise=0;
        keys.KeyW=true;
        for(let i=0;i<88*approach;i++){
          walkPhysics(1/120);
          rise=Math.max(rise,car.deck);
        }
        keys.KeyW=false;
        return {distance:dir*((car.x-x)*ax+(car.z-z)*az),rise};
      }
      // At Mazzara a railing protects the ruin. Walk along the pavement in
      // both directions and approach the fence at the arch and on each side.
      if (rail) return {
        through:[pass(2.6,1,true),pass(2.6,-1,true)],
        blocked:[pass(-side,1),pass(0,1),pass(side,1)],steps:[],
      };
      const through=[pass(0,1),pass(0,-1)], blocked=[pass(-side,1),pass(side,1)];
      if(edge) {
        for(const dir of [-1,1]) through.push(pass(-edge,dir),pass(edge,dir));
        blocked.push(pass(-side,-1),pass(side,-1));
      }
      // Climb the seafront steps on both pylons. The curb accounts for
      // 15 cm of the height on the north side. The rim should stop the player after the climb.
      const steps=basin ? [pass(-basin,1),pass(basin,1)] : [];
      return {through,blocked,steps};
    },gate);
    console.log(gate.site,result);
    const approach=gate.approach??5;
    for (const r of result.through) assert.ok(r.distance<2-approach && r.rise<.25);
    for (const r of result.blocked) assert.ok(r.distance>(gate.pier??.3) && r.distance<(gate.limit??approach-.2) && r.rise<.25);
    for (const r of result.steps) assert.ok(r.distance>6.9 && r.distance<7.6 && r.rise>.46 && r.rise<.69);
    assert.deepEqual(errors,[]);
    await p.close();
  }
} finally {await browser.close();server.close()}
