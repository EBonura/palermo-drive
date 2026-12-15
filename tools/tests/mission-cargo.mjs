// tools/release/withbrowser.sh node tools/tests/mission-cargo.mjs [output-directory]
import {writeFileSync, mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three'; export {T};
    export {hornsGeo} from './horns-model.js';
    export {parcelGeo} from '../jobs/parcel-model.js';
    export {createHornsEvents} from './event-horns.js';
    export {ITEMS} from './event-places.js';`,resolveDir:path.resolve('src/events')},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'cargo',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  const data=await page.evaluate(()=>{
    const {T,ITEMS,hornsGeo,parcelGeo,createHornsEvents}=cargo;
    const scene=new T.Scene(),noop=()=>{},zero=()=>0;
    const mission=createHornsEvents({scene,car:{x:0,z:0,th:0,vx:0,vz:0},speed:zero,groundAt:zero,T:a=>a,
      ROUTES:{horns:[[0,100]]},pedestrians:{spawnScripted:()=>-1},aim:noop,guide:{off:noop},setPhase:noop,
      hud:{toast:noop,set:noop},calls:{hideBeacon:noop},destBeacon:{show:noop}}, {game:{settings:{volume:0}}});
    const rig=scene.children.find(m=>m.isGroup);
    if (rig.children.length) throw Error('eager allocation');
    for(let i=0;i<2;i++){
      mission.start({callers:[]});
      mission.update(.016);
      if (!mission.shown() || rig.children.length!==1) throw Error('missing or duplicate mesh');
      mission.stop();
      if (mission.shown()) throw Error('still visible');
    }
    const renderer=new T.WebGLRenderer({antialias:true});
    renderer.setSize(940,550);
    const results=[];
    function inspect(name,g,lit){
      g.computeBoundingBox();
      const dims=g.boundingBox.getSize(new T.Vector3()), center=g.boundingBox.getCenter(new T.Vector3());
      const cam=new T.PerspectiveCamera(30,940/550,.01,100);
      cam.position.copy(center).add(new T.Vector3(...(lit?[.7,.75,5.6]:[1.3,1,-2.2])));
      cam.lookAt(center);
      const view=new T.Scene();
      view.background=new T.Color('#485764');
      const sun=new T.DirectionalLight(0xfff1d9,2.3);
      sun.position.set(.6,.9,1);
      const material=lit?new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.05}):new T.MeshBasicMaterial({vertexColors:true});
      view.add(sun,new T.HemisphereLight(0xffffff,0x808090,1.42),new T.Mesh(g,material));
      renderer.render(view,cam);
      const {triangles,calls}=renderer.info.render;
      const bytes=Object.values(g.attributes).concat(g.index||[]).reduce((s,a)=>s+a.array.byteLength,0);
      const png=results.length<2?renderer.domElement.toDataURL().split(',')[1]:null;
      results.push({name,triangles,calls,bytes,dims:dims.toArray(),png});
      g.dispose();material.dispose();
    }
    // Both swept surfaces must face outwards. A negative X scale on
    // one merged half would instead show the inside of the curved tube.
    const horns=hornsGeo(), pos=horns.attributes.position, idx=horns.index.array;
    const vertex=i=>new T.Vector3().fromBufferAttribute(pos,i);
    for(const start of [0,170]) {
      for(let ring=1;ring<16;ring++){
        const first=start+ring*10, mid=new T.Vector3();
        for(let j=0;j<10;j++) mid.add(vertex(first+j));
        mid.multiplyScalar(.1);
        for(let j=0;j<10;j++){
          const a=first+j,b=first+(j+1)%10;
          const triangle=idx.findIndex((id,k)=>k%3===0 && id===a && idx[k+1]===b && idx[k+2]===a+10);
          if(triangle<0)throw Error('open horn');
          const n=T.Triangle.getNormal(vertex(a),vertex(b),vertex(a+10),new T.Vector3());
          if(n.dot(vertex(a).sub(mid))<=0)throw Error('inverted horn');
        }
      }
    }
    inspect('horns',horns,true);
    for(const [name,it] of Object.entries(ITEMS))inspect(name,parcelGeo(...it.c),false);
    renderer.dispose();
    return results;
  });
  assert.deepEqual(errors,[]);
  assert.ok(data.length>=13);
  for (const {name,triangles,calls,bytes,dims,png} of data){
    console.log(name,triangles,calls,bytes,dims.map(v=>v.toFixed(3)));
    if(png && process.argv[2]){
      mkdirSync(process.argv[2],{recursive:true});
      writeFileSync(path.join(process.argv[2],name+'.png'),Buffer.from(png,'base64'));
    }
    assert.equal(calls,1);
    if(name==='horns'){
      assert.ok(dims[0]>4.2 && dims[0]<4.5 && triangles<1000 && bytes<36000);
    }else{
      assert.ok(dims[0]<=.941 && dims[1]<=.826 && dims[2]<=.841 && bytes<4320);
    }
  }
} finally {await browser.close()}
