// PD_CHROME=/path/to/chrome node tools/tests/vehicle-rider.mjs [capture-dir]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three';
    export {buildLocalRig,buildVehicleModel} from './src/player/vehicle-models.js';
    export {createCharacter3D} from "./src/player/character3d.js";
    export {rideVehicle,boardingPoint} from "./src/player/vehicle-rider.js";
    export {buildModels,withCabins,makeMaterial} from './assets/traffic/models.js';
    export {VEHICLE_FAMILIES,buildParametricTrafficGeometry} from './src/vehicles/parametric-vehicles.js';
    export {localDriver} from './src/player/local-driver.js';
    export {STREET_MODELS,vehicleTypeForStreetModel} from "./src/online/street-codes.js";
    export {defaults} from './src/player/character/garage.js';`,resolveDir:process.cwd()},
  define:{'import.meta.url':JSON.stringify(import.meta.url)},bundle:true,write:false,globalName:'test',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.stack)});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text())}});
  await page.evaluate(()=>{window.PALERMO_DATA={bounds:[-1,-1,1,1]}});
  await page.addScriptTag({content:outputFiles[0].text});
  const out=process.argv[2];
  const {images,stats}=await page.evaluate(capture=>{
    const {T,buildLocalRig,buildVehicleModel,defaults}=test;
    const renderer=new T.WebGLRenderer({antialias:true});
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(43,1.45,.08,120);
    scene.background=new T.Color('#b4d0dd');
    const sun=new T.DirectionalLight(0xffeed4,2.5);
    sun.position.set(3,4,2);
    scene.add(sun,new T.HemisphereLight(0xffffee,0xc1c9e0,2));
    const images={},stats={};
    renderer.setSize(740,510);
    const model=test.createCharacter3D(defaults);
    scene.add(model.root);
    const actor=model.root.children[0],mesh=actor.children[0],bones=mesh.skeleton.bones;
    const pos=new T.Vector3();
    function check(){
      if(model.root.children[0]!==actor) throw Error('new actor while riding');
      model.root.updateMatrixWorld(true);
      for(const b of bones) if(!b.matrixWorld.elements.every(Number.isFinite)) throw Error(b.name);
    }
    const car={steer:0,vx:0,vz:0,th:0,x:0,z:0,spin:0,movingParts:{close(){},setTarget(){}}};
    const env={scene:new T.Scene(),driver:{spec:()=>({...defaults,hat:"coppola",body:"female",hair:"bun"}),onChange(){}},car,sun,shadow:new T.Group(),
      vehicle:{camState:{},lapaCab(){return this.riderBody ? null : this.rig.cab||null;}}};
    const driver=test.localDriver(env),local=env.scene.children[0];
    const sprite=new T.Group();
    const models=test.withCabins(test.buildModels), mat=test.makeMaterial();
    for(const id of Object.keys(test.VEHICLE_FAMILIES)) models[id]=test.buildParametricTrafficGeometry(id,{lodLevel:1,shell:true});
    function exercise(rig,id=null) {
      const body=id?new T.Group():null;
      const host=rig.root.parent;
      env.scene.add(body || rig.root);
      if(id && models[id]){
        const mesh=new T.InstancedMesh(models[id],mat,1);
        mesh.setColorAt(0,new T.Color(0x79a467));
        body.add(mesh);
      }
      Object.assign(env.vehicle,{rig,riderBody:body,riderId:id});
      const z=driver.doorZ();
      const mount=env.vehicle.lapaCab() ? null : test.boardingPoint(rig,body,id,1);
      const opening=mount?.opening;
      if(!Number.isFinite(z) || opening && (z<opening[3] || z>opening[4]))throw Error('door centre '+(id||rig.type)+' '+z);
      for(const side of [1,-1]) for(const action of ['enter','exit','bail']){
        car.x=car.z=0; car.vx=action==='bail'?35:0;
        car.onFoot=action==='enter';
        if(!driver.start(action,side*1.63,0,z,0))throw Error('missing '+action+' '+(id||rig.type));
        if(env.vehicle.camState.doorForward!==(action==='enter' && z>2 ? z : 0))throw Error('cab view '+action);
        car.onFoot=!car.onFoot;
        if(car.onFoot){car.x=side*1.63;car.z=z;sprite.position.set(car.x,0,z);}
        for(let j=0;j<55 && driver.busy();j++){
          driver.advance(.05,false);
          rig.driver.visible=!car.onFoot && !rig.cab?.enabled;
          driver.draw(.05,sprite,null,0,0,-1,null,null);
          if(!local.visible || rig.driver.visible)throw Error('visibility '+action+' '+(id||rig.type));
          const enclosed=id ? models[id] && !/vespa|carrett|carrozz|bummularu/.test(id) :
            ['tascia','camion','autobus'].includes(rig.type);
          if(enclosed && driver.state().phase>.41 && driver.state().phase<.47 &&
              !(body||rig.root).getObjectByName('Boarding door')?.children.length)throw Error('No door '+(id||rig.type));
          if(capture && (!id || ['panda','urban-coupe','apePick','bus'].includes(id)) && action==='enter' && side===1 && driver.state().phase>.37 && driver.state().phase<.41) {
            env.scene.background=scene.background;env.scene.add(sun,scene.children.find(o=>o.isHemisphereLight));
            const target=local.children[0].children[0].skeleton.bones[0].getWorldPosition(new T.Vector3());
            cam.position.copy(target).add(new T.Vector3(2.95,.87,-1.24));
            cam.lookAt(target);
            renderer.render(env.scene,cam);
            images[(id||rig.type)+'-door']=renderer.domElement.toDataURL().split(',')[1];
            scene.add(sun,env.scene.children.find(o=>o.isHemisphereLight));
          }
          local.updateMatrixWorld(true);
          // Check the deformed mesh (including the cap) while crossing the
          // opening. The vehicle sits at the world origin throughout.
          const rider=local.children[0].children[0];
          if(opening && action!=='bail')for(let k=0;k<rider.geometry.attributes.position.count;k++){
            rider.getVertexPosition(k,pos).applyMatrix4(rider.matrixWorld);
            if(Math.abs(pos.x)<opening[0]*.98 && pos.y>opening[2]+.087)
              throw Error('roof clip '+(id||rig.type)+' '+action+' '+driver.state().phase+' y='+pos.y);
          }
          if(!rider.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
            throw Error('invalid '+action+' '+(id||rig.type));
        }
        if(driver.busy()||car.boarding||env.vehicle.camState.doorForward||env.vehicle.camState.doorView)
          throw Error('stuck '+action);
      }
      if((body||rig.root).getObjectByName('Boarding door'))throw Error('Door leaked');
      if(body)env.scene.remove(body);
      if(host)host.add(rig.root);
      else env.scene.remove(rig.root);
    }
    for(const type of ['calessino','cassone','lapa50','vespa','motorino','scooterone','camion','autobus','tascia','sulky']){
      const rig=buildVehicleModel({type},false,true);
      scene.add(rig.root);
      const grips={vespa:[.332,.03,-.04],motorino:[.346,.1,-.04],scooterone:[.275,.02,-.12]};
      const errors=[];
      for(const steer of [-.62,.62,0]){
        rig.pose({steer,lean:steer,pitch:steer*.5});
        test.rideVehicle(model,rig,steer,1);
        check();
        if(rig.driver.visible)throw Error('duplicate driver');
        if(grips[type])for(const side of [1,-1]){
          const grip=pos.fromArray(grips[type]);
          grip.x*=side;
          const palm=bones[side===1?9:4].localToWorld(new T.Vector3(side*.081,-.251,.065));
          errors.push(+rig.bar.localToWorld(grip).distanceTo(palm).toFixed(3));
        }
      }
      let top=-Infinity;
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.getVertexPosition(i,pos);
        top=Math.max(top,mesh.localToWorld(pos).y);
      }
      stats[type]={height:+top.toFixed(3),errors};
      if(capture) {
        const seat=bones[0].getWorldPosition(pos);
        cam.position.copy(seat).add(new T.Vector3(2.4,.65,1.35));
        cam.lookAt(seat.x,seat.y+.18,seat.z);
        renderer.render(scene,cam);
        images[type]=renderer.domElement.toDataURL().split(',')[1];
      }
      if(errors.some(error=>error>.025))throw Error('missed grip '+type);
      exercise(rig);
      rig.dispose();
      model.foot(.016,1);
    }
    const borrowed=new Map();
    for(const id of test.STREET_MODELS){
      const type=test.vehicleTypeForStreetModel(id);
      if(!borrowed.has(type))borrowed.set(type,buildLocalRig({type}));
      exercise(borrowed.get(type),id);
      const root=new T.Group(),fake={driver:root,root,driverMesh:{visible:true}};
      test.rideVehicle(model,fake,.24,1,root,id,42);
      check();
      if(!root.visible||fake.driverMesh.visible)throw Error('street visibility '+id);
    }
    for(const rig of borrowed.values())rig.dispose();
    stats.streetModels=test.STREET_MODELS.length;
    return {stats,images};
  },!!out);
  if(out) {
    mkdirSync(out,{recursive:true});
    for(const [name,pic] of Object.entries(images))writeFileSync(resolve(out,name+'.png'),Buffer.from(pic,'base64'));
  }
  assert.deepEqual(errors,[]);
  console.log(stats);
} finally { await browser.close(); }
