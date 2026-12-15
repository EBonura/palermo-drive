// tools/release/withbrowser.sh node tools/bench/driver-view.mjs <local-build> [output-dir]
import {mkdirSync,writeFileSync} from 'node:fs';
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
  p.on('pageerror', e=>errors.push(e.message));
  await p.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=1434,243.9,-2.61');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});
  const out=process.argv[3];
  if(out)mkdirSync(out,{recursive:true});
  await new Promise(r=>setTimeout(r,3000));
  for(const model of ['tascia','autobus','calessino','camion','cassone','lapa50','vespa','scooterone','motorino']){
    await p.evaluate(m=>{game.setOnFoot(false);if(!game.vehicle.takeStreetVehicle(m))throw Error(m)},model);
    for(const mode of await p.evaluate(()=>game.vehicle.cameraCar()) ? [1,2,4,5] : [2]){
      await p.evaluate(m=>game.vehicle.camState.mode=m,mode);
      await new Promise(r=>setTimeout(r,380));
      if(mode===1 && (model==='tascia'||model==='autobus')){
        // Follow the top of the rim in screen space, including the bus wheel's tilt.
        for(const [key,sign] of [['a',-1],['d',1]]){
          await p.keyboard.down(key);
          try {
            await p.waitForFunction(({sign,model})=>{
              const {scene,camera,car}=game;
              const wheel=scene.getObjectByName(model==='autobus'?'cockpit-bus-wheel':'cockpit-car-wheel');
              if(!wheel || car.steer*sign>-.1)return false;
              const x=y=>wheel.position.clone().set(0,y,0).applyMatrix4(wheel.matrixWorld).project(camera).x;
              return (x(.18)-x(0))*sign>.003;
            },{timeout:4000},{sign,model});
          } finally { await p.keyboard.up(key); }
        }
        await p.waitForFunction(()=>Math.abs(game.car.steer)<.001,{timeout:4000});
        console.log(model,'wheel follows left and right steering and recentres');
      }
      let parked;
      for(const speed of [0,45]){
        const sample=await p.evaluate(({speed,mode,capture})=>{
          const {vehicle:v,car:c,camera:cam,renderer,scene}=game;
          const {x,z,th}=c,s=Math.sin(th),co=Math.cos(th);
          for(let i=0;i<=60;i++){
            Object.assign(c,{x:x+s*(i-60)*speed/60,z:z+co*(i-60)*speed/60,vx:s*speed,vz:co*speed,vf:speed,nosAmt:speed?1:0});
            v.updateVisual(1/60); v.updateCamera(1/60);
          }
          const body=v.beginBodyLens();
          renderer.render(scene,cam);
          // Measure a point on the dash and one on the real body in screen space.
          const points=[];
          const cabin=scene.getObjectByName('player-cockpit');
          if(cabin?.visible)points.push(...cam.position.clone().set(.3,-.4,-1.5).applyMatrix4(cabin.matrixWorld).project(cam).toArray().slice(0,2));
          if(v.rig.root.visible)points.push(...cam.position.clone().set(.4,1,v.rig.A.len/2+2).applyMatrix4(v.rig.root.matrixWorld).project(cam).toArray().slice(0,2));
          v.endBodyLens(body);
          if(!v.rig.root.matrixAutoUpdate)throw Error('lens left applied');
          const pos=cam.position.clone().sub(v.rig.root.position);
          const rez={pose:[pos.x*s+pos.z*co,pos.x*co-pos.z*s,pos.y],points,fov:cam.fov,
            img:capture && renderer.domElement.toDataURL('image/jpeg',.9)};
          Object.assign(c,{x,z,vx:0,vz:0,vf:0,nosAmt:0});
          return rez;
        },{speed,mode,capture:!!out});
        const {img,pose,points,fov}=sample;
        if(!speed)parked=sample;
        else {
          const error=(actual,ref)=>Math.max(...actual.map((v,i)=>Math.abs(v-ref[i])));
          const shift=error(pose,parked.pose), drift=error(points,parked.points);
          console.log(model,mode,'seat drift (m)',shift.toFixed(4),'projection drift (NDC)',drift.toFixed(5));
          assert.ok(shift<.005 && drift<.002 && fov>parked.fov+10);
        }
        if(out)writeFileSync(resolve(out,model+mode+'-'+speed+'.jpg'),Buffer.from(img.split(',')[1],'base64'));
      }
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();server.close()}
