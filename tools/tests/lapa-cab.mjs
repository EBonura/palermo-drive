// Exercise the real local and remote geometry with both side doors and the
// live steering animation. Optional argument writes reference stills.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three';
    export {buildLocalRig,buildVehicleModel} from './src/player/vehicle-models.js';
    export {build} from './src/player/character/parts-original.js';
    export {defaults,params,clean} from './src/player/character/garage.js';
    export {poseLapa,doorAt} from './src/player/character/lapa-motion.js';`,resolveDir:process.cwd()},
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
    const {T,buildLocalRig,buildVehicleModel,build,defaults,params,clean,poseLapa,doorAt}=test;
    const renderer=new T.WebGLRenderer({antialias:true});
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(43,1.45,.08,120);
    scene.background=new T.Color('#b4d0dd');
    const sun=new T.DirectionalLight(0xffeed4,2.5);
    sun.position.set(3,4,2);
    scene.add(sun,new T.HemisphereLight(0xffffee,0xc1c9e0,2));
    const images={},stats={};
    renderer.setSize(740,510);
    const actor=build(T,params(clean(defaults)));
    for(const type of ['calessino','cassone','lapa50']){
      const rig=buildLocalRig({type}),ref=buildVehicleModel({type});
      if(ref.cab)throw Error('nonlocal rig gained a cab');
      const cab=rig.cab;
      // Use the unchanged static body without a driver as the budget.
      cam.position.set(3.1,1.7,1.6); cam.lookAt(.2,.94,.09);
      ref.driver.visible=false;
      scene.add(ref.root); renderer.render(scene,cam);
      const baseline=renderer.info.render.calls;
      scene.remove(ref.root);
      scene.add(rig.root);cab.root.add(actor);cab.setDriver3D(true);
      if(rig.driver.visible)throw Error('duplicate driver');
      const counts=stats[type]=[];
      for(const side of [1,-1])for(const phase of [1,.64,.38,0,1]){
        const open=doorAt('enter',phase),steer=phase===1 ? .76 : 0;
        rig.pose({steer:steer*.62});
        cab.update({door:side>0?open:0,otherDoor:side<0?open:0,steer});
        const {gripL,handle}=cab.anchors;
        const point=cab.root.worldToLocal(rig.bar.localToWorld(new T.Vector3((type==='calessino' ? .342 : .351)*(type==='lapa50' ? .86 : 1),0,0)));
        if(point.distanceTo(new T.Vector3(...gripL))>1e-5)throw Error('grip');
        if((open>.9 && handle[0]<1)||(!open && handle[0]>.7))throw Error('hinge');
        poseLapa(T,actor,cab.anchors,{action:'enter',phase,side,steer});
        cam.position.set(3.1*side,1.7,1.6);
        cam.lookAt(.2*side,.94,.09);
        renderer.render(scene,cam);
        counts.push(renderer.info.render.calls);
        if(capture && side===1)images[type+'-'+phase]=renderer.domElement.toDataURL().split(',')[1];
      }
      if(counts[0]!==baseline+1)throw Error(type+' closed doors added a draw call');
      rig.setStripped(true);
      renderer.render(scene,cam);
      const stripped=renderer.info.render.calls;
      cab.update({door:1});
      renderer.render(scene,cam);
      if(renderer.info.render.calls!==stripped)throw Error('stripped door became visible');
      cab.setDriver3D(false);actor.removeFromParent();rig.dispose();ref.dispose();
    }
    return {images,stats};
  },!!out);
  if(out){
    mkdirSync(out,{recursive:true});
    for(const [id,base64] of Object.entries(images))writeFileSync(resolve(out,id+'.png'),Buffer.from(base64,'base64'));
  }
  assert.deepEqual(errors,[]);
  for(const counts of Object.values(stats)){
    assert.ok(counts[1]>counts[0]);
    for(const i of [3,4,5,8,9])assert.equal(counts[i],counts[0]);
  }
  console.log('Both doors and steering verified. Draw calls:',stats);
} finally {await browser.close();}
