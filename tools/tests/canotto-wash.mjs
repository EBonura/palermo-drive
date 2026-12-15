// tools/release/withbrowser.sh node tools/tests/canotto-wash.mjs [/tmp/sea]
// Exercise the actual canotto pool, waterline, geometry and wash material.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:readFileSync('src/police/police-canotti.js','utf8')
    .replace("import { SPEED_SCALE as SS } from '../player/vehicle.js';","const SS=1.5;") +
    '\nexport * as Lib from "three";', resolveDir:path.resolve('src/police')},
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
  const result=await p.evaluate(()=>{
    const { Lib:T, createCanotti }=ocean;
    const renderer=new T.WebGLRenderer(), scene=new T.Scene();
    scene.background=new T.Color(0x1c728c);
    renderer.setSize(544,320);
    const car={x:0,z:0,vx:0,vz:0,floats:true};
    const boats=createCanotti({scene,car,T:{inView:()=>true},sea:{isWater:()=>true},slotTarget:b=>{b.tx=0;b.tz=0;}});
    boats.update(.01,1,false);
    const b=boats.pool[0], foam=scene.children.find(m=>m.material.transparent);
    scene.add(new T.HemisphereLight(0xe0efff,0x8ba698,2.2));
    const sun=new T.DirectionalLight(0xffefdd,1.8);
    sun.position.set(2,5,1);
    scene.add(sun);
    b.x=0; b.z=0; b.h=0;
    const cam=new T.OrthographicCamera(-8.5,8.5,5,-5,.01,30);
    cam.position.set(0,10,-4);cam.up.set(-1,0,0);cam.lookAt(0,0,-4);
    const frames=[];
    for (const speed of [0,3,12]) {
      b.v=speed;
      boats.update(0,1,false);
      renderer.render(scene,cam);
      const gl=renderer.getContext(), pixels=new Uint8Array(544*320*4);
      gl.readPixels(0,0,544,320,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let spray=0;
      for(let i=0;i<pixels.length;i+=4)if((i/4)%544>238&&pixels[i]>pixels[0]+20)spray++;
      frames.push({speed,spray,visible:foam.visible,calls:renderer.info.render.calls,
        triangles:renderer.info.render.triangles,png:renderer.domElement.toDataURL()});
    }
    return frames;
  });
  assert.deepEqual(errors,[]);
  for(const {png,...run} of result){
    if(process.argv[2])writeFileSync(process.argv[2]+'-'+run.speed+'.png',Buffer.from(png.split(',')[1],'base64'));
    console.log(run);
  }
  const [idle,slow,fast]=result;
  assert.ok(!idle.visible && idle.spray===0);
  assert.ok(slow.visible && fast.visible && slow.spray>50 && fast.spray>slow.spray);
  assert.equal(fast.calls,idle.calls+1);
  assert.equal(fast.triangles,idle.triangles+6);
} finally {await browser.close();}
