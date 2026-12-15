// tools/release/withbrowser.sh node tools/bench/parked-pixels.mjs
import {startServer} from '../build/serve.mjs';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {server,port}=await startServer(resolve('.'),'');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`
    export * as T from 'three';
    export {makeMaterial, scooterLevel} from './assets/traffic/models.js';
    export {weldModel} from './src/core/core.js';
    export {compactParked} from './src/props/parked-buffers.js';
    export {PROP_MODELS} from './src/props/props.js';
    export {distanceMesh,budgets} from './src/vehicles/detail.js';
  `,resolveDir:process.cwd()},
  define:{'import.meta.url':JSON.stringify('http://127.0.0.1:'+port+'/src/core/asset-url.js')},
  bundle:true,write:false,globalName:'test',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.setRequestInterception(true);
  page.on('request',req=>req.isNavigationRequest()
    ? req.respond({status:200,contentType:'text/html',body:'<html></html>'}) : req.continue());
  await page.goto('http://127.0.0.1:'+port+'/parked.html');
  await page.evaluate(()=>{window.PALERMO_DATA={bounds:[-1000,-1000,1000,1000],heights:{}};window.PALERMO_PROPS={}});
  await page.addScriptTag({content:outputFiles[0].text});
  const stats=await page.evaluate(()=>{
    const {T,makeMaterial,PROP_MODELS,compactParked,weldModel,distanceMesh,budgets,scooterLevel}=test;
    const scene=new T.Scene(), camera=new T.OrthographicCamera(-2.9,2.9,1.9,-1.9,.1,100);
    camera.position.set(6,3,6);
    camera.lookAt(0,.9,0);
    const sun=new T.DirectionalLight(0xffefda,2.5);
    sun.position.set(3,4,-1);
    scene.add(sun,new T.HemisphereLight(0xeaf7ff,0xb09d83,1.8));
    const r=new T.WebGLRenderer({alpha:true});
    r.setSize(288,192);
    const gl=r.getContext(), mat=makeMaterial(), a=new Uint8Array(288*192*4),b=new Uint8Array(a.length);
    function draw(g,pixels){
      const m=new T.InstancedMesh(g,mat,1);
      m.setColorAt(0,new T.Color(0x68959f));
      scene.add(m);
      r.render(scene,camera);
      gl.readPixels(0,0,288,192,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      scene.remove(m);
      m.dispose();
    }
    let frames=0,max=0,sum=0,hits=0;
    for(const [name,M] of Object.entries(PROP_MODELS)) if(M.parked){
      const src=weldModel(M.geo), dst=compactParked(src.clone());
      for(const [i,n] of budgets.entries()){
        const scooter=name==='scooter'&&i>=3;
        const original=scooter?weldModel(scooterLevel(i).clone()):distanceMesh(src,n);
        draw(original,a);
        draw(scooter?compactParked(original.clone()):distanceMesh(dst,n),b);
        let visible=0;
        for(let j=0;j<a.length;j++){
          const d=Math.abs(a[j]-b[j]);
          max=Math.max(max,d);sum+=d;
          if((j&3)===3 && a[j])visible++;
        }
        if(!visible)throw Error(name+' missing at '+i);
        hits+=visible;frames++;
      }
    }
    return {frames,max,mean:sum/(3*hits),hits};
  });
  console.log(stats);
  assert.deepEqual(errors,[]);
  assert.equal(stats.frames,42);
  assert.ok(stats.mean<.05 && stats.max<=4);
} finally {server.close();await browser.close()}
