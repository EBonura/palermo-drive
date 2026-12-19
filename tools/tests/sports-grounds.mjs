// tools/release/withbrowser.sh node tools/tests/sports-grounds.mjs [/tmp/capture-prefix]
// Render actual landmarks, isolated from adjacent city layers on their playing platforms.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three'; export {T}; export {STADIO} from './lmc-a.js';
    export {VENUE_LANDMARKS} from './lmc-venues.js';export {OUT_SPORT} from './lmc-out-sport.js';
    export {hooks} from '../core/core.js';export {pitchGround} from '../stadium/stadium-ground.js';`,resolveDir:path.resolve('src/landmarks')},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'sports',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const f=new URL(r.url()).pathname;
    if(f.startsWith('/assets/'))r.respond({status:200,contentType:'image/png',body:readFileSync('.'+f)});
    else r.respond({status:200,contentType:'text/html',body:'<html></html>'});
  });
  await page.goto('http://localhost/');
  await page.evaluate(()=>{let seed=941;Math.random=()=> (seed=seed*16807%2147483647)/2147483647;performance.now=()=>3200;});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({path:'props-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  const data=await page.evaluate(async()=>{
    const {T,STADIO,VENUE_LANDMARKS,OUT_SPORT,hooks,pitchGround}=sports;
    hooks.ground=(x,z)=>pitchGround(x,z,38.6);
    const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene(),cam=new T.PerspectiveCamera(57,2,.25,1000);
    renderer.setSize(864,432);scene.background=new T.Color(0xb8daeb);
    const sun=new T.DirectionalLight(0xfff2da,1.7);sun.position.set(.4,1,-.3);
    scene.add(sun,new T.HemisphereLight(0xeef6ff,0xb9b39c,1.8));
    const frames={};
    function shoot(key,eye,goal){
      cam.position.set(...eye);cam.lookAt(...goal);
      renderer.render(scene,cam);
      if(renderer.getContext().getError()!==0)throw Error('GL error');
      frames[key]={png:renderer.domElement.toDataURL(),tris:renderer.info.render.triangles,calls:renderer.info.render.calls};
    }
    const bar=STADIO.build();scene.add(bar);
    await new Promise(resolve=>setTimeout(resolve,160));
    shoot('barbera',[-1610,132,-4130],[-1666,39,-4097]);
    shoot('grass',[-1664,43,-4102],[-1684,39,-4130]);
    const sections=bar.getObjectByName('stadium-crowd').children,matrix=new T.Matrix4(),corner=new T.Vector3();
    for(const crowd of sections) for(let i=0;i<crowd.count;i++){
      crowd.getMatrixAt(i,matrix);
      for(const x of [-.5,.5])for(const y of [0,1.15]){
        corner.set(x,y,0).applyMatrix4(matrix);
        if(!crowd.boundingSphere.containsPoint(corner)||!crowd.boundingBox.containsPoint(corner))throw Error('Crowd bounds');
      }
    }
    cam.position.set(-1266,80,-4097);cam.lookAt(-1000,80,-4097);
    renderer.render(scene,cam);
    if(renderer.info.render.triangles)throw Error('Stadium submitted behind camera');
    scene.remove(bar);
    const palme=VENUE_LANDMARKS[0].build();scene.add(palme);
    shoot('palme',[-1730,172,-4380],[-1807,41,-4332]);
    shoot('lanes',[-1789,44,-4384],[-1768,42,-4347]);
    scene.remove(palme);
    let tris=0,bytes=0;
    for(const t of OUT_SPORT){
      const g=t.build(),mesh=g.children[0],geo=mesh.geometry;
      if(g.children.length!==1 || !Number.isFinite(geo.boundingSphere.radius))throw Error(t.name);
      tris+=geo.index.count/3;bytes+=geo.index.array.byteLength;
      for(const a of Object.values(geo.attributes))bytes+=a.array.byteLength;
      if(t.name.endsWith('-3_-9')){
        scene.add(g);shoot('ippodromo',[-1160,240,-4088],[-1399,39,-4003]);scene.remove(g);
      }
      if(t.name.endsWith('-9_-17')){
        scene.add(g);shoot('baseball',[-4000,144,-8280],[-4034,39,-8339]);scene.remove(g);
      }
      if(t.name.endsWith('-5_4')){
        scene.add(g);
        shoot('campi',[-2190,123,2130],[-2102,39,2100]);
        shoot('clay',[-2149,42,2064],[-2143,39,2077]);
        scene.remove(g);
      }
    }
    return {frames,tris,bytes,fans:sections.reduce((n,s)=>n+s.count,0),tiles:OUT_SPORT.length};
  });
  assert.deepEqual(errors,[]);assert.equal(Object.keys(data.frames).length,8);
  assert.ok(data.bytes<3000000 && data.tris<91000);
  assert.equal(data.frames.campi.calls,1);
  assert.ok(data.frames.palme.tris<4500);
  console.log('peripheral',data.tiles,data.tris,data.bytes,'fans',data.fans);
  for(const [key,{png,...stats}] of Object.entries(data.frames)){
    console.log(key,stats);
    if(process.argv[2])writeFileSync(process.argv[2]+'-'+key+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
}finally{await browser.close();}
