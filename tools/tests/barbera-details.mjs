// tools/release/withbrowser.sh node tools/tests/barbera-details.mjs [/tmp/capture-prefix]
// Isolated stadium with fixed camera, time and seed. Include the ball and tifosi in live gameplay.
// Reference for the stands and scarves
// https://palermo.gds.it/articoli/calcio/2024/08/13/labbraccio-dei-tifosi-al-palermo-il-21-agosto-ecco-come-assistere-allallenamento-al-barbera-8a972774-3502-4d91-8558-b08ce45aa8f1/
// Reference for the pink and black panels. The match ball has an original pattern.
// https://cannizzarosport.com/it/calcio/5285-palermo-fc-ess-palla-calcio.html
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {TIFOSI}=await import('../../assets/peds/lpc/tifosi.js');
const {data:rgba,info}=await require('sharp')('assets/peds/lpc/tifosi.png').ensureAlpha().raw().toBuffer({resolveWithObject:true});
const [cw,ch]=TIFOSI.cell;
let area=0;
assert.equal(TIFOSI.trim.length,TIFOSI.fans*2);
for(const [i,[x0,y0,w,h]] of TIFOSI.trim.entries()){
  const xBase=i%TIFOSI.cols*cw,yBase=Math.floor(i/TIFOSI.cols)*ch;
  for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){
    if(!rgba[4*((yBase+ch-1-y)*info.width+xBase+x)+3])continue;
    assert.ok(x>=x0&&x<x0+w&&y>=y0&&y<y0+h,'Clipped pose '+i);
  }
  area+=w*h;
}
console.log('Fan quad area across atlas poses',TIFOSI.trim.length*cw*ch,'to',area);
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three'; export {T}; export {STADIO} from './lmc-a.js';
    export {createBall} from '../stadium/stadium-ball.js';export {crowdState} from '../stadium/stadium-crowd.js';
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
    const {T,STADIO,createBall,crowdState,hooks,pitchGround}=sports;
    hooks.ground=(x,z)=>pitchGround(x,z,38.6);
    const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene(),cam=new T.PerspectiveCamera(57,2,.25,1000);
    renderer.setSize(768,384);scene.background=new T.Color(0xb8daeb);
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
    const fans=bar.getObjectByName('stadium-crowd'),M=new T.Matrix4();
    for(let i=0;i<100 && fans.material.map.image.width===1;i++)await new Promise(resolve=>setTimeout(resolve,20));
    if(fans.material.map.image.width===1)throw Error('Missing crowd sprites');
    fans.getMatrixAt(Math.floor(fans.count*.54), M);
    const eye=new T.Vector3(0,.45,6).applyMatrix4(M);
    const target=new T.Vector3(0,.5,0).applyMatrix4(M);
    crowdState.hype=1;
    shoot('tifosi',eye.toArray(),target.toArray());
    const bytes=fans.geometry.attributes.aFan.array.byteLength+fans.instanceColor.array.byteLength+fans.instanceMatrix.array.byteLength;
    document.body.innerHTML='<div id="hud"><div class="hz-obj"></div></div>';
    const ball=createBall({scene,car:{x:0,z:0,onFoot:true},shout(){},seat(){},boost(){}});
    const [mesh,shadow]=scene.children.slice(-2);
    if(mesh.visible || shadow.visible) throw Error('Active ball before entering pitch');
    ball.update(1/60,true);
    const {bx:x,by:y,bz:z}=ball.state;
    const pos=mesh.geometry.attributes.position,ix=mesh.geometry.index;
    const a=new T.Vector3(),b=a.clone(),c=a.clone();
    for(let i=0;i<ix.count;i+=3){
      a.fromBufferAttribute(pos,ix.getX(i));b.fromBufferAttribute(pos,ix.getX(i+1));c.fromBufferAttribute(pos,ix.getX(i+2));
      if(Math.abs(a.length()-.5)>1e-6||b.sub(a).cross(c.sub(a)).dot(a)<=0)throw Error('Inverted or deformed panel');
    }
    if(shadow.material.map!==mesh.material.map)throw Error('Unexpected shadow texture');
    shoot('pallone',[x+.6,y+.35,z+1.75],[x,y,z]);
    shoot('campo',[x-.8,y+1.7,z+7],[x,y+.2,z]);
    if(!ball.slap(x,z-1,0,1))throw Error('Cannot kick the ball');
    for(let j=0;j<16;j++)ball.update(1/60,true);
    if(ball.state.by<y+.2 || mesh.quaternion.w===1)throw Error('Ball motion missing');
    ball.update(1/60,false);
    if(mesh.visible || shadow.visible)throw Error('Ball not hidden on exit');
    if(!mesh.children.some(m=>m.geometry===mesh.geometry&&m.material.depthFunc===T.GreaterDepth))throw Error('Missing occlusion silhouette');
    return {frames,fans:fans.count,bytes,triangles:mesh.geometry.index.count/3,seats:crowdState.seats.slice(0,1),state:ball.state};
  });
  assert.deepEqual(errors,[]);
  assert.equal(data.fans,9531);
  assert.ok(data.bytes<=72*data.fans && data.triangles<=500);
  const {frames,...stats}=data;
  console.log(stats);
  for(const [key,{png,...values}] of Object.entries(frames)){
    console.log(key,values);
    if(process.argv[2])writeFileSync(process.argv[2]+key+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
}finally{await browser.close();}
