// tools/release/withbrowser.sh node tools/tests/sea-surface.mjs [/tmp/sea]
// Exercise createSea on the real coastline and harbour tiles. Only water is
// rendered to isolate its cost. Tan background represents uncovered ground.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three'; export {createSea} from './src/environment/sea.js';`,resolveDir:process.cwd()},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'ocean',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.setRequestInterception(true);
  p.on('request',r=>r.respond({status:200,contentType:'text/html',body:'<html></html>'}));
  await p.goto('http://localhost/');
  await p.addScriptTag({path:'palermo-data.js'});
  await p.addScriptTag({content:outputFiles[0].text});
  assert.deepEqual(errors,[]);
  const tiles=['1_-1','1_-2','0_-2','-6_-19','-6_-20','-7_-20'].map(k=>{
    const [i,j]=k.split('_').map(Number), {streets,areas,roads}=JSON.parse(readFileSync('world/tiles/'+k+'.json'));
    return {k,i,j,data:{streets:{raised:streets.raised},areas:areas.filter(a=>a.k==='pier'),roads:roads.filter(r=>r.k==='pier')}};
  });
  const result=await p.evaluate(({manifest,tiles})=>{
    const { T,createSea }=ocean;
    const renderer=new T.WebGLRenderer(), scene=new T.Scene(), camera=new T.PerspectiveCamera(47,2,.15,24000);
    renderer.setSize(768,384);
    scene.background=new T.Color(0xdbcba5);
    const world={manifest,onTile(fn){for(const t of tiles)fn('full',t);}};
    const sea=createSea({scene,camera,renderer,D:window.PALERMO_DATA,sun:new T.DirectionalLight(),SUN_DIR:new T.Vector3(.4,.8,-.3),groundY:()=>0,getWorld:()=>world});
    const water=scene.children.find(m=>m.material?.uniforms?.uSdfF);
    const frames={}, gl=renderer.getContext(), pixel=new Uint8Array(4);
    function shoot(key,eye,target,move=true,night=false){
      camera.position.set(...eye);camera.lookAt(...target);camera.updateMatrixWorld();
      const prev=sea.stats().winBuilds;
      for(let i=0;i<500;i++) {sea.update(0);if(!move||sea.stats().winBuilds>prev)break;}
      if(!sea.stats().windowReady || (move && sea.stats().winBuilds===prev))throw new Error('No shore window');
      for(const m of scene.children)m.visible=m===water;
      const u=water.material.uniforms;
      if(night) {u.uSunCol.value.setRGB(.04,.05,.07);u.uHorizon.value.setRGB(.025,.035,.06);u.uZenith.value.setRGB(.005,.01,.03);u.uAmb.value.setRGB(.07,.1,.17);}
      const render=()=>{
        renderer.render(scene,camera);
        gl.readPixels(384,192,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      };
      u.uTime.value=12;render();
      const png=renderer.domElement.toDataURL(), samples=[];
      for(let i=0;i<5;i++){
        u.uTime.value=12+i/60;
        const t=performance.now();render();samples.push(performance.now()-t);
      }
      const line=[];
      for(let i=-100;i<=100;i+=.5){
        const x=eye[0]+i,z=eye[2],d=sea.shoreAt(x,z);
        if(sea.isWater(x,z)!==(d>0))throw new Error('Swimming mismatch');
        line.push(Math.round(d*1000));
      }
      const checksum=line.reduce((n,v)=>Math.imul(n^v,16777619)>>>0,2166136261);
      frames[key]={png,ms:samples.sort((a,b)=>a-b)[2],checksum,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
      if(gl.getError()!==gl.NO_ERROR)throw new Error('GL error');
    }
    shoot('mondello',[-2826,5,-9310],[-2802,0,-9302]);
    shoot('beach',[-2822,2.8,-9314],[-2815,0,-9310],false);
    shoot('shelf',[-2810,44,-9320],[-2730,0,-9360],false);
    shoot('cala',[655,45,-520],[735,0,-594]);
    shoot('harbour',[655,5,-520],[683,0,-544],false);
    shoot('open',[2800,12,-2250],[3200,-60,-2550]);
    shoot('night',[-2826,5,-9310],[-2802,0,-9302],true,true);
    return frames;
  },{manifest:JSON.parse(readFileSync('world/manifest.json')),tiles});
  assert.deepEqual(errors,[]);
  // Distance profiles, in millimetres, before the surface-only changes.
  // Recheck against the new coastline if the baked map itself changes.
  const profiles={mondello:2116830236,beach:3476398820,shelf:1485013503,cala:637962673,harbour:637962673,open:3057523743,night:2116830236};
  const green={};
  for(const [key,{png,...s}] of Object.entries(result)){
    console.log(key,s);
    assert.ok(s.triangles>0 && s.triangles<=1104 && s.calls===1);
    assert.equal(s.checksum,profiles[key],key+' shoreline changed');
    const bytes=Buffer.from(png.split(',')[1],'base64');
    const rgb=await require('sharp')(bytes).removeAlpha().raw().toBuffer();
    let n=0,total=0,glints=0;
    for(let i=0;i<rgb.length;i+=3){
      if(rgb[i]===219 && rgb[i+1]===203 && rgb[i+2]===165)continue;
      n++; total+=rgb[i+1];
      if(rgb[i]>200 && rgb[i+2]>200)glints++;
    }
    assert.ok(n>100000,key+' is missing water');
    green[key]=total/n;
    if(key==='open')assert.ok(glints>10,'Expected distant sun glints');
    if(process.argv[2])writeFileSync(process.argv[2]+'-'+key+'.png',bytes);
  }
  assert.ok(green.cala+20<green.mondello,'Port and beach should read differently');
  assert.ok(green.night<green.mondello*.6,'Nighttime water was too bright');
}finally{await browser.close();}
