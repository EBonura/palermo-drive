// tools/release/withbrowser.sh node tools/tests/night-props.mjs [/tmp/capture-prefix]
// Test the live mission builders without loading unrelated city tiles.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three'; export {T}; export {createNightLife} from '../events/missions-night.js';
    export {default as civic} from '../jobs/job-civic.js';export {default as foot} from '../jobs/job-foot.js';
    export {createWanderer} from '../jobs/wanderer.js';`,resolveDir:path.resolve('src/landmarks')},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'nightJobs',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const f=new URL(r.url()).pathname;
    if(f.startsWith('/assets/'))r.respond({status:200,contentType:f.endsWith('webp')?'image/webp':'image/png',body:readFileSync('.'+f)});
    else r.respond({status:200,contentType:'text/html',body:'<html></html>'});
  });
  await page.goto('http://localhost/' + (process.env.PD_NIGHT_TEST_QUERY || ''));
  await page.evaluate(()=>{let seed=941;Math.random=()=> (seed=seed*16807%2147483647)/2147483647;performance.now=()=>3200;});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({path:'props-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  const data=await page.evaluate(async()=>{
    const {T,createNightLife,civic,foot,createWanderer}=nightJobs;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,2,.1,1200);
    const renderer=new T.WebGLRenderer({antialias:true});renderer.setSize(640,320);
    const sky=new T.HemisphereLight(0xb4d9ff,0xba9270,1.05),key=new T.DirectionalLight(0xffdeb0,1.45);
    key.position.set(-2,5,3);scene.add(sky,key);
    scene.background=new T.Color(0x4d5865);
    const frames={};
    function shoot(name,x,y,z,ty=.85) {
      camera.position.set(x,y,z);camera.lookAt(0,ty,0);
      renderer.render(scene,camera);
      if(renderer.getContext().getError())throw Error('WebGL '+name);
      frames[name]={png:renderer.domElement.toDataURL(),calls:renderer.info.render.calls,tris:renderer.info.render.triangles};
    }
    const car={x:5,z:1,vx:0,vz:0,th:0,onFoot:true},groundAt=()=>0,proj=(lat,lon)=>lat===38.152503?[0,0]:[10000,10000];
    const walls=[],words=[];
    let dark=false;
    const env={car,scene,camera,groundAt,proj,walls2d:{addSeg:s=>walls.push(s)}};
    const night=createNightLife({env,groundAt,say:v=>words.push(v),isNight:()=>dark,worldOn:()=>true});
    const step=()=>night.update(1/60,false);
    camera.position.set(-4,2,4);camera.lookAt(0,1,0);camera.updateMatrixWorld();
    step();step();
    const site=night.sites[0];
    if(!site.g||walls.length!==4)throw Error('Lookout collision missing');
    if(site.hearts)throw Error('Daytime hearts');
    site.g.rotation.y=0;
    shoot('lookout',-4,2,4);
    dark=true;sky.intensity=.34;key.intensity=.57;scene.background=new T.Color(0x19202b);
    for(let i=0;i<270;i++)step();
    if(site.amp<.8||site.fog<.8||!site.body.rotation.z)throw Error('No night motion');
    shoot('steam',-4,1.55,1.45);
    dispatchEvent(new CustomEvent('pd-horn',{detail:{x:car.x,z:car.z}}));step();
    if(!words.length||site.state!=='angry'||site.cd<=0)throw Error('No horn reaction');
    const distant=[];
    for(const d of [8,45,100,260,580]){
      car.x=d;camera.position.set(-d,3,0);camera.lookAt(0,1,0);camera.updateMatrixWorld();
      step();renderer.render(scene,camera);
      distant.push([d,renderer.info.render.calls,renderer.info.render.triangles]);
    }
    car.x=1200;step();
    if(site.hearts||site.g.visible)throw Error('Heart emitter survived a teleport');
    // Use a fresh scene per site so the horn cooldown cannot leak between tests.
    if(night.sites.length!==6)throw Error('Expected six lookout sites');
    for(const {o} of night.sites){
      const driver={...car,x:5,z:0};
      const local={...env,car:driver,scene:new T.Scene(),proj:(lat,lon)=>[(lon-o.lon)*87600,(o.lat-lat)*111100]};
      const test=createNightLife({env:local,groundAt,say:()=>{},isNight:()=>dark,worldOn:()=>true});
      const s=test.sites.find(t=>t.o.id===o.id);
      const tick=()=>test.update(1/60,false);
      dark=false;tick();tick();
      if(!s.g||s.body.position.y||s.hearts)throw Error('Daytime activity '+o.id);
      dark=true;
      for(let i=0;i<270;i++)tick();
      const y=s.body.position.y;
      tick();
      if(!s.hearts?.alive||s.body.position.y===y||s.fog<.8)throw Error('Inactive lookout '+o.id);
      dispatchEvent(new CustomEvent('pd-horn',{detail:{x:driver.x,z:driver.z}}));tick();
      if(s.state!=='angry')throw Error('Missing reaction '+o.id);
    }
    scene.clear();scene.add(sky,key);
    sky.intensity=1.2;key.intensity=1.55;scene.background=new T.Color(0x7d878c);
    const params=new URLSearchParams('debug'),pedestrians={spawnScripted:()=>3,face(){},info:()=>({x:0,y:0,z:0})};
    const X={...env,env:{proj:()=>[0,0]},traffic:{debug:{G:{}},graph:{}},pedestrians,kinds:{},params,isNight:()=>false};
    car.x=0;car.z=0;
    civic(X);
    const [mark,lamp,other,bag]=scene.children.slice(2);
    for(let j=0;j<100&&bag.material.map?.image.width===1;j++)await new Promise(resolve=>setTimeout(resolve,20));
    if(bag.material.map?.image.width===1)throw Error('Missing bag texture');
    bag.geometry.computeBoundingBox();
    if(Math.abs(bag.geometry.boundingBox.min.y+.35)>.0001)throw Error('Bag misses pavement');
    if(!bag.isMesh||!lamp.isSprite||!other.isSprite)throw Error('No civic props');
    bag.visible=true;mark.visible=true;lamp.visible=true;
    mark.position.set(-.76,0,0);lamp.position.set(.76,0,0);mark.scale.setScalar(.6);
    shoot('sacco',0,.45,1.58,0);
    scene.clear();foot(X);dispatchEvent(new CustomEvent('pd-drink',{detail:{foot:true}}));X.kinds.foot.tick(.01);
    const pint=scene.children[0]; if(!pint.visible)throw Error('Missing pint');
    pint.position.set(0,0,0);
    shoot('birra',0,0,.77,0);
    car.onFoot=false;X.kinds.foot.tick(.01);if(pint.visible)throw Error('Pint persists in vehicle');
    scene.clear();
    const wanderer=createWanderer(X);wanderer.update();
    shoot('wanderer',0,2.45,2.15,2.45);
    scene.clear();scene.add(sky,key);car.x=0;car.z=0;
    X.proj=()=>[0,0];X.groundAt=()=>60;X.isNight=()=>dark;
    X.traffic.debug.G={NX:[0],NZ:[-10]};
    X.traffic.graph.edgeFor=(x,z,dx,dz,r,q)=>{
      q.e={a:0,dx:0,dz:1,rx:1,rz:0,len:20,w:4};q.t=10;return true;
    };
    camera.position.set(-5,62,4);camera.lookAt(0,61,0);camera.updateMatrixWorld();
    dark=true;foot(X);X.kinds.foot.tick(1/60);
    const parked=window.__foot.cars[0];
    if(!parked || window.__foot.cars.length!==1)throw Error('No mountain car');
    camera.position.set(parked.x-5,62,4);camera.lookAt(parked.x,61.3,0);
    renderer.render(scene,camera);
    frames.pellegrino={png:renderer.domElement.toDataURL(),calls:renderer.info.render.calls,tris:renderer.info.render.triangles};
    dark=false;X.kinds.foot.tick(1/60);
    if(window.__foot.cars.length||scene.children.some(o=>o.name==='pell_car'))throw Error('Dawn cleanup');
    return {frames,distant,walls};
  });
  assert.deepEqual(errors,[]);
  for(const [i,[x,z,u,v]] of data.walls.entries())
    assert.ok(Math.abs(Math.hypot(x-u,z-v)-(i%2 ? 3.6 : 1.7))<1e-6);
  assert.equal(data.frames.lookout.calls,3);
  assert.equal(data.frames.pellegrino.calls,4);
  assert.ok(data.frames.lookout.tris<900 && data.frames.sacco.tris<124);
  assert.ok(data.distant.at(-1)[1]<=2 && data.distant.at(-1)[2]<100);
  console.log('Distance / calls / triangles',data.distant);
  for(const [key,{png,...stats}] of Object.entries(data.frames)){
    console.log(key,stats);
    if(process.argv[2])writeFileSync(process.argv[2]+key+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
}finally{await browser.close();}
