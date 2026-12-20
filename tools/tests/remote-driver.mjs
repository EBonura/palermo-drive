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
    export {createAppearance,APP} from './src/online/appearance.js';
    export {driver} from './src/garage/driver.js';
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
    const spec={...defaults,hat:'coppola',topCol:'red',chain:true,top:'sugo',braces:true,leftArm:'Marina',faceInk:'star',tall:true,scar:true};
    const look=packLook(spec,manifest);
    const decoded=playerLook(look);
    check(decoded.hat==='coppola' && decoded.topCol==='red' && decoded.chain,'look');
    check(decoded.tall && decoded.scar && decoded.top==='sugo' && decoded.braces && decoded.leftArm==='Marina' && decoded.faceInk==='star','3D wardrobe');
    // The direct relay quota is shared with the actual challenge and hits.
    const {createAppearance,driver,APP}=test;
    const original=driver.spec;
    let active=defaults, redraws=0, allowed=true;
    driver.spec=()=>active;
    const messages=[], other={handle:91,shown:true,x:800,z:0,far:true}, remote={shown:true}, car={x:0,z:0,onFoot:true};
    const app=createAppearance({
      car,others:new Map([[91,other]]), show:()=>redraws++,
      send:(h,b)=>{check(h===91 && b.length<=8,'wire limit');if(allowed)messages.push(b);return allowed;}
    });
    app.update(1);
    check(!messages.length,'far map dot');
    other.x=399;
    app.update(2); app.update(2000);
    check(messages.length===1 && messages.pop()[0]===APP.LOOK,'ordinary driver cost');
    car.onFoot=false; car.type='vespa';
    app.update(2500);
    check(!messages.length,'clothes resent on boarding');
    app.update(10002);
    check(messages.length===1 && messages.pop()[0]===APP.LOOK,'retry');
    active=spec; allowed=false;
    app.update(10003);
    allowed=true; app.update(10004);
    const [ink,base]=messages.splice(0);
    check(ink[0]===APP.INK && ink.length===5 && base[0]===APP.LOOK,'optional ink');
    check(app.receive(remote,base) && app.receive(remote,ink) && remote.look.join()===look.join(),'late ink');
    check(app.receive(remote,ink) && redraws===2,'duplicate ink');
    const reversed={shown:true};
    check(app.receive(reversed,ink) && app.receiveLook(reversed,Uint8Array.from([24,...app.battleLook(91)])) && reversed.look.join()===look.join(),'battle look');
    check(!app.receive(remote,ink.slice(0,4)) && !app.receive(remote,Uint8Array.from([APP.INK,0,0,0,128,0])),'bad ink');
    active={...spec,leftArm:'none',faceInk:'none',scar:false,tall:false};
    app.update(10005);
    check(messages.length===1 && app.receive(remote,messages.pop()) && remote.look.length===7,'clear ink');
    app.update(20005); app.update(140005);
    check(messages.filter(m=>m[0]===APP.INK).length===1,'clear retries once');
    driver.spec=original;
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
    check(actor.children[0].children[0].scale.y>1,'tall pedestrian');
    check(tick(9)==='Sprint','sprint');
    const texture=root=>root.children[0].children[0].material.map.image.toDataURL();
    const walking=texture(actor);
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
      check(actor.children[0].children[0].scale.y===1,'cab height '+type);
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
    check(texture(scene.getObjectByName('sfida_rival'))===walking,'same wardrobe in combat');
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
