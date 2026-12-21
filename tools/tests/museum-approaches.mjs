// Museum and Kalsa street approaches. Real walking physics with parked traffic.
// PD_CHROME=... node tools/tests/museum-approaches.mjs dist-stg
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';
const {server,port}=await startServer(resolve(process.argv[2]||'dist-stg'),'');
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser=await pp.launch({executablePath:CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  for(const gate of [
    {site:"Museo di Geologia Gemmellaro",x:-146.35,z:747.8,nx:.20681217,nz:.97838066},
    {site:"Museo di Zoologia Döderlein",x:919.6,z:399.95,nx:-.847758,nz:.530383},
    {site:"Palazzo Fatta",x:594.8,z:-199,nx:.93655406,nz:.35052316,
     offsets:[-6.85,-2.28,2.28,6.85],meshes:4,tri:520,half:8.5},
    {site:"Teatro Santa Cecilia",x:380.15,z:174.5,nx:-.9188401,nz:-.39463004,
     offsets:[-3.62,0,3.62],tri:700,half:5.5,stairs:true}
  ]) {
    const p=await browser.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    const park=13;
    await p.goto('http://127.0.0.1:'+port+'/?help=0&debug&play&fixres&p2p=off&cloud=off&time=13&weather=clear&at='+[gate.x+park*gate.nx,gate.z+park*gate.nz,0].join(','));
    await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:65000});
    await p.evaluate(()=>game.setOnFoot(true));
    await p.waitForFunction(site=>game.driver3d()?.action==='Idle' && game.scene.getObjectByName(site),{},gate.site);
    // Also wait for the street layer. An empty prop grid would hide the
    // original problem while the landmark mesh is already on screen.
    await p.waitForFunction(({x,z})=>{
      let count=0;
      for(const row of game.props.grid.values())for(const c of row){
        if(Math.hypot(c.x-x,c.z-z)<28 && ++count>=3)return true;
      }
      return false;
    },{},gate);
    await p.waitForFunction(({x,z})=>[...__props.jobs.values()].some(job=>
      job.t.i===Math.floor(x/500) && job.t.j===Math.floor(z/500) && job.phase===3
    ),{},gate);
    const result=await p.evaluate(({x,z,nx,nz,site,offsets=[-.8,0,.8],half=2.3})=>{
      const {car,keys,walkPhysics}=game;
      function walk(side,from,dir){
        const th=Math.atan2(nx*dir,nz*dir);
        if(dir<0)Object.assign(car,{x:x+side*nz+from*nx,z:z-side*nx+from*nz,vx:0,vz:0,deck:0,lift:0});
        // Turn around on the actual landing without resetting the walker.
        Object.assign(car,{th,footViewHeading:th});
        let rise=car.deck;
        keys.KeyW=true;
        for(let i=0;i<250;i++){
          walkPhysics(1/120);
          rise=Math.max(rise,car.deck);
        }
        keys.KeyW=false;
        return {side:((car.x-x)*nz-(car.z-z)*nx),distance:((car.x-x)*nx+(car.z-z)*nz),rise};
      }
      const group=game.scene.getObjectByName(site),blocked=[];
      for(const row of game.props.grid.values())for(const c of row){
        const dx=c.x-x,dz=c.z-z,side=dx*nz-dz*nx,out=dx*nx+dz*nz;
        if(Math.abs(side)<half && out>-.3 && out<6.2)blocked.push(c.model);
      }
      const routes=offsets.map(offset=>({
        offset,inbound:walk(offset,6,-1),outbound:walk(offset,0,1)
      }));
      return {tri:group.userData.tris,meshes:group.children.length,blocked,routes};
    },gate);
    console.log(gate.site,JSON.stringify(result));
    assert.deepEqual(errors,[]);
    assert.deepEqual(result.blocked,[],gate.site+' blocked');
    assert.ok(result.meshes<=(gate.meshes??2) && result.tri>0 && result.tri<=(gate.tri??560),gate.site+' geometry');
    for(const {offset,inbound,outbound} of result.routes){
      assert.ok(inbound.distance>.24 && inbound.distance<.43,gate.site+' doorway');
      assert.ok(outbound.distance>6.5,gate.site+' return to street');
      for(const path of [inbound,outbound]){
        assert.ok(Math.abs(path.side-offset)<.24,gate.site+' lateral drift');
        assert.ok(gate.stairs ? path.rise>.36 && path.rise<.55 : path.rise>.17 && path.rise<.32,gate.site+' step');
      }
    }
    await p.close();
  }
} finally {await browser.close();server.close()}
