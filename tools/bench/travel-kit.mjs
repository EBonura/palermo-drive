// tools/release/withbrowser.sh node tools/bench/travel-kit.mjs <local-build> [output-dir]
import {mkdirSync,writeFileSync} from 'node:fs';
import {STREET_MODELS,vehicleTypeForStreetModel} from '../../src/online/street-codes.js';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const require = createRequire(resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({
  executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']
});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', e=>{errors.push(e.message);console.error(e.message)});
  await p.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?veh=autobus&parts=swim:galleggianti,fly:ali,line:806&time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=472,607,1.97');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:50000});
  const out=process.argv[3];
  if(out)mkdirSync(out,{recursive:true});
  await new Promise(r=>setTimeout(r,2500));
  const results=await p.evaluate(types=>{
    const {vehicle:v,car:c,scene,camera,traffic,keys}=game;
    const models=scene.children.filter(m=>m.name?.startsWith('traffic_')&&!m.name.includes('_lod')).map(m=>m.name.slice(8)).filter(m=>traffic.streetLook(m));
    const coaches=traffic.vehicles.filter(v=>v.name==='tourCoach').map(v=>[v.v,v.route.length,!v.plan]);
    const water=v.water;
    let sea;
    for(let x=1500;x<5000&&!sea;x+=100)if(water.isWater(x,0))sea=x;
    if(!sea)throw Error('no water');
    function check(model){
      if(!c.wings||!c.floats||!document.documentElement.classList.contains('pd-wings'))throw Error(model+' equipment');
      const {x,z}=c;
      keys.KeyF=true;
      v.air.step(1/60,game.groundY(x,z));
      if(!c.flying)throw Error('no flight '+model);
      keys.KeyF=false;v.air.reset();
      c.x=sea;c.z=0;
      water.step(.2);
      if(!Number.isFinite(water.floorAt(sea,0))||c.wet<.9)throw Error('no flotation '+model);
      c.x=x;c.z=z;water.reset();
    }
    game.setOnFoot(false);
    check('owned bus');
    for(const m of models){
      const type=types[m];
      if(!type)throw Error('missing network model '+m);
      const data=traffic.streetLook(m);
      if(!v.takeStreetVehicle(type,data))throw Error(m);
      const kit=scene.getObjectByName('street-travel-kit');
      if(!kit)throw Error('no kit '+m);
      kit.geometry.computeBoundingSphere();
      if(!Number.isFinite(kit.geometry.boundingSphere.radius))throw Error('geometry '+m);
      check(m);
      const record=v.detachParked({x:c.x,z:c.z,th:c.th});
      if(!v.attachParked(record))throw Error('re-entry '+m);
      check(m);
    }
    v.restoreOwn();
    return {coaches,count:models.length};
  },Object.fromEntries(STREET_MODELS.map(m=>[m,vehicleTypeForStreetModel(m)])));
  assert.equal(results.count,STREET_MODELS.length);
  console.log(results);
  for(const model of await p.evaluate(()=>game.vehicle.VEHICLES.map(v=>v.id))){
    await p.evaluate(m=>{game.vehicle.garage.setVehicle(m);game.vehicle.garage.setPart("swim","galleggianti");game.vehicle.garage.setPart("fly","ali")},model);
    await new Promise(r=>setTimeout(r,1100));
    const result=await p.evaluate(model=>{
      const {vehicle:v,car:c,camera:cam,renderer,scene}=game;
      if(!v.rig.A.wing || !c.wings || !c.floats)throw Error('kit '+model);
      if(v.rig.A.kind==='bike'){
        v.camState.mode=2;
        for(const lean of [-.7,.7]){
          c.lean=lean;c.pitch=c.roll=0;
          v.updateVisual(.016);v.updateCamera(.016);
          const m=cam.matrixWorld.elements;cam.updateMatrixWorld();
          const roll=Math.atan2(m[1],m[5]), bank=v.rig.lean.rotation.z;
          if(Math.abs(bank)<.2||Math.abs(roll+bank*.25)>.012)throw Error(model+' roll '+roll+' bank '+bank);
        }
      }
      c.lean=0;v.camState.mode=0;v.updateVisual(.016);v.updateCamera(.016);
      const g=v.rig.root, len=v.rig.A.len, k=Math.max(2.6,len*.88);
      cam.position.set(k*.77,k*.46,k*.93).applyQuaternion(g.quaternion).add(g.position);
      cam.lookAt(g.position.x,g.position.y+(len>7?1.6:.83),g.position.z);
      cam.near=.04;cam.fov=58;cam.updateProjectionMatrix();
      renderer.render(scene,cam);
      return {img:renderer.domElement.toDataURL('image/jpeg',.9),tris:v.rig.tpl.tris};
    },model);
    console.log(model,result.tris);
    if(out)writeFileSync(resolve(out,model+'.jpg'),Buffer.from(result.img.split(',')[1],'base64'));
  }
  console.log("coaches at end",await p.evaluate(()=>game.traffic.vehicles.filter(v=>v.name==="tourCoach").map(v=>[v.v,v.route.length,!v.plan])));
  if(out){
    const shots=await p.evaluate(()=>{
      const {traffic,camera:cam,renderer,scene,groundY}=game, pictures=[];
      for(const v of traffic.vehicles.filter(v=>v.name==='tourCoach')){
        const y=groundY(v.x,v.z);
        for(const side of [-1,1]){
          cam.position.set(v.x+Math.sin(v.h)*11+side*Math.cos(v.h)*8,y+4.4,v.z+Math.cos(v.h)*11-side*Math.sin(v.h)*8);
          cam.lookAt(v.x,y+1.6,v.z);cam.updateMatrixWorld();
          traffic.draw(cam,cam.up,false);
          renderer.render(scene,cam);
          pictures.push(renderer.domElement.toDataURL('image/jpeg',.9));
        }
      }
      return pictures;
    });
    shots.forEach((img,i)=>writeFileSync(resolve(out,'coach'+i+'.jpg'),Buffer.from(img.split(',')[1],'base64')));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close()}
