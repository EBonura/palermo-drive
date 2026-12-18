// tools/release/withbrowser.sh node tools/tests/sea-wake.mjs [/tmp/sea]
// Exercise the real wake material, the shared water field and both wake scales.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:readFileSync('src/environment/sea.js','utf8') +
    '\nexport { makeWaterTexture, createWake }; export * as Lib from "three";',resolveDir:path.resolve('src/environment')},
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
    const { Lib:T,createWake,makeWaterTexture }=ocean;
    const renderer=new T.WebGLRenderer(), scene=new T.Scene();
    scene.background=new T.Color(0x1c728c);
    renderer.setSize(512,320);
    const uniforms={uNrm:{value:makeWaterTexture(256)},uTime:{value:0},uAmb:{value:new T.Color(1,1,1)}};
    const wk=createWake({scene,seaY:0,uniforms}), mesh=scene.children[0], g=mesh.geometry;
    const runs=[];
    for(const swimmer of [false,true]) {
      const car={swimmer,x:-2980,z:-9050,th:0,wet:1,vf:0};
      const speed=swimmer?2.5:15, dt=1/60;
      wk.clear();
      for(let i=0;i<120;i++)wk.step(dt,car);
      const atRest=mesh.visible;
      const ripple=scene.children[1];
      if(ripple.visible===swimmer)throw Error('Idle ripple visibility');
      if(!swimmer){
        const view=new T.OrthographicCamera(-6,6,3.75,-3.75,.01,30);
        view.position.set(car.x,10,car.z);view.up.set(-1,0,0);view.lookAt(car.x,0,car.z);
        renderer.render(scene,view);
        const first=renderer.domElement.toDataURL();
        uniforms.uTime.value+=.52;renderer.render(scene,view);
        if(renderer.info.render.calls!==1 || renderer.info.render.triangles!==2 ||
           first===renderer.domElement.toDataURL())throw Error('Missing or expensive ripples');
        wk.step(1/60,car,{width:2.5,length:12});
        if(ripple.scale.z<18)throw Error('Bus hull length');
        wk.step(1/60,null);
        if(ripple.visible)throw Error('Ripple left on dry land');
      }
      car.vf=speed*(swimmer?2.6:1);
      for(let i=0;i<360;i++){
        car.z+=dt*speed; uniforms.uTime.value=i*dt;
        wk.step(dt,car);
      }
      const half=swimmer?5:27, ahead=swimmer?3.6:5;
      const cam=new T.OrthographicCamera(-half,half,half*.625,-half*.625,.01,30);
      const cz=car.z+ahead-half;
      cam.position.set(car.x,10,cz);
      cam.up.set(-1,0,0);
      cam.lookAt(car.x,0,cz);
      renderer.render(scene,cam);
      const png=renderer.domElement.toDataURL(), {calls,triangles}=renderer.info.render;
      const gl=renderer.getContext(), pixels=new Uint8Array(512*320*4);
      gl.readPixels(0,0,512,320,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let foam=0;
      for(let i=0;i<pixels.length;i+=4)if(pixels[i]>pixels[0]+16)foam++;
      const bow=g.attributes.position.getZ(0)-car.z+(swimmer?1.1:0);
      // Check the actual WebGL writes while moving, then as the bow
      // disappears and only the historical rows remain visible.
      const uploads=[], original=gl.bufferSubData;
      gl.bufferSubData=function(target,offset,data,first=0,length=data.length-first){
        if(target===gl.ARRAY_BUFFER) uploads.push([offset,length*data.BYTES_PER_ELEMENT]);
        return original.apply(this,arguments);
      };
      wk.step(0,car);
      renderer.render(scene,cam);
      const activeBytes=(wk.count()+2)*2*9*4;
      car.vf=0;
      wk.step(dt,car);
      renderer.render(scene,cam);
      const fadingBytes=wk.count()*2*9*4;
      gl.bufferSubData=original;
      for(let i=1;i<120;i++)wk.step(dt,car);
      const afterTwo=mesh.visible;
      for(let i=0;i<200;i++)wk.step(dt,car);
      const gone=!mesh.visible;
      car.vf=speed*2;
      wk.step(dt,car);
      car.z+=1000;
      wk.step(dt,car);
      const teleport=wk.count();
      runs.push({swimmer,foam,atRest,calls,triangles,bow,afterTwo,gone,teleport,uploads,activeBytes,fadingBytes,png});
    }
    return runs;
  });
  assert.deepEqual(errors,[]);
  for(const {png,...run} of result){
    if(process.argv[2])writeFileSync(process.argv[2]+(run.swimmer?'-swim.png':'-wake.png'),Buffer.from(png.split(',')[1],'base64'));
    console.log(run);
    assert.deepEqual(run.uploads,[[0,run.activeBytes],[2*2*9*4,run.fadingBytes]]);
    assert.equal(run.calls,1);
    assert.ok(run.foam>200);
    assert.ok(run.triangles>0 && run.triangles<=(run.swimmer?40:112));
    assert.ok(!run.atRest && run.gone && run.afterTwo!==run.swimmer);
    assert.ok(Math.abs(run.bow-(run.swimmer?.18:1.5))<.01);
    assert.equal(run.teleport,1);
  }
} finally {await browser.close();}
