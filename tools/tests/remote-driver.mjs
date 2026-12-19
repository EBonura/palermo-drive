// PD_CHROME=/path/to/chrome node tools/tests/remote-driver.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three';
    export {createRemotes} from './src/online/remotes.js';
    export {buildVehicleModel} from './src/player/vehicle-models.js';
    export {seatDisplayDriver} from './src/player/display-driver.js';
    export {VEHICLES} from './src/garage/garage.js';
    export {STREET_MODELS} from './src/online/street-codes.js';
    export {createRivalSprite} from './src/sciarra/rival-sprite.js';
    export {blowCode,blowRoll} from './src/sciarra/watch.js';
    export {packLook} from './src/sciarra/look-wire.js';
    export {playerLook} from './src/online/remote-driver.js';
    export {default as manifest} from './assets/peds/lpc/driver/driver.json';
    export {defaults} from './src/player/character/garage.js';`,resolveDir:process.cwd()},
  define:{'import.meta.url':JSON.stringify(import.meta.url)},bundle:true,write:false,globalName:'test',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.evaluate(()=>{window.PALERMO_DATA={bounds:[-1,-1,1,1]}});
  await page.addScriptTag({content:outputFiles[0].text});
  const stats=await page.evaluate(()=>{
    const {T,createRemotes,buildVehicleModel,VEHICLES,STREET_MODELS,createRivalSprite,blowRoll,blowCode,packLook,playerLook,manifest,defaults}=test;
    function check(ok,msg) { if (!ok) throw new Error(msg); }
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(51,1,.1,500);
    const renderer=new T.WebGLRenderer();
    renderer.setSize(360,360);
    camera.position.set(0,1.5,6);
    camera.lookAt(0,1,0);
    const geometry=new T.BoxGeometry(),material=new T.MeshBasicMaterial();
    const traffic={streetLook:()=>({geometry,material,extras:[]})};
    const players=createRemotes({scene,camera,traffic,groundY:()=>0,raisedMask:()=>false,CURB:.12,
      vehicle:{buildVehicleModel},mapMarkers:[]});
    let now=1000;
    const peer=players.ensure(91);
    const look=packLook({...defaults,hat:'coppola',topCol:'red',chain:true},manifest);
    const decoded=playerLook(look);
    check(decoded.hat==='coppola' && decoded.topCol==='red' && decoded.chain,'look');
    const info=(type,bytes=look)=>players.setInfo(peer,'Test',0,type,{},bytes);
    const tick=(v=0)=>{
      now+=250;
      players.addSnap(peer,{t:now,x:0,z:0,th:.1,v,steer:.1,roll:0,lean:0,fl:0});
      players.update(1/30,now+450);
      const root=peer.avatar?.root;
      check(root?.visible && root.children[0].children[0].isSkinnedMesh,'missing actor '+peer.type);
      root.updateMatrixWorld(true);
      for (const b of root.children[0].children[0].skeleton.bones)
        check(b.matrixWorld.elements.every(Number.isFinite),'NaN '+peer.type);
      return root.userData.gait;
    };
    info('foot',null);
    check(tick()==='Idle','idle');
    const actor=peer.avatar.root, first=actor.children[0];
    players.say(peer,'Ciao',now,30000);
    info('foot');
    check(tick(4)==='Walk' && first!==actor.children[0],'walk and look update');
    check(tick(9)==='Sprint','sprint');
    peer.fight=128; peer.fightRoll=0;
    check(tick()==='guard','watch guard');
    peer.fightRoll=blowRoll(blowCode(0,true,0,1));
    check(tick()==='slap','watch hit');
    peer.fight=0;
    const types=VEHICLES.map(v=>v.id).filter(t=>t!=='sulky').concat(STREET_MODELS.map(s=>'street:'+s));
    for (const type of types) {
      info(type);
      const gait=tick();
      check(['drive','Ride','Pedal','Stand'].includes(gait),'seat '+type+' '+gait);
      check(peer.model.root.visible && !peer.model.driverMesh?.visible,'driver sprite '+type);
      check(peer.avatar.root===actor && peer.tag.parent===peer.model.root && peer.bubble.sprite.parent===peer.model.root,'attachment '+type);
    }
    info('foot');
    check(tick()==='Idle','dismount');
    players.setFar(peer,true);
    check(!actor.parent && !peer.avatar,'far');
    players.setFar(peer,false);
    check(tick()==='Idle','return');
    players.remove(peer.id);
    players.update(1,now);
    check(!scene.getObjectByName('Remote player'),'cleanup');
    let ready=false;
    for (const {id:type} of VEHICLES) {
      const rig=buildVehicleModel({type},false,true);
      test.seatDisplayDriver(rig,defaults);
      const seated=rig.root.getObjectByName('Seated driver');
      check(seated && !seated.isSkinnedMesh && seated.material.map.image.width,'baked rider '+type);
      rig.pose({t:2,lean:.1,steer:.2});
      const box=new T.Box3().setFromObject(seated);
      check(box.max.y>1 && box.max.y<3 && box.min.y>-.45,'seat placement '+type+' '+box.min.y+' '+box.max.y);
      rig.dispose();
      check(!seated.parent,'display cleanup '+type);
    }
    const rival=createRivalSprite({scene,camera,look,onReady:()=>ready=true});
    check(ready,'rival');
    for (const pose of ['run','guard','kick','down']) {
      const c={x:0,y:0,z:0,th:Math.PI,roll:pose==='down'?Math.PI/2:0,fight:{pose,phase:.5}};
      rival.update(c,0,1/60);
      check(c.fight.solid,'KO marker '+pose);
      renderer.render(scene,camera);
      check(renderer.info.render.triangles>350,'rival geometry '+pose);
    }
    rival.dispose();
    check(!scene.getObjectByName('sfida_rival'),'rival cleanup');
    return {vehicles:types.length,look:decoded.hat};
  });
  assert.deepEqual(errors,[]);
  console.log(stats);
} finally {
  await browser.close();
}
