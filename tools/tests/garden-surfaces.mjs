// tools/release/withbrowser.sh node tools/tests/garden-surfaces.mjs [/tmp/capture-prefix]
// Render Mondello's actual streamed mask on an isolated raised layer with
// pavement shading and wet relief. Exercise a plain park and a paved plaza.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three';export {T}; export {TEX,raisedMaterial} from './roads/streets.js';
    export {gardenDraw,gardenPatch,gardenTile} from './city/gardens.js';
    export {cassaroContact,cassaroSurface} from './render/cassaro.js';`,resolveDir:path.resolve('src')},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'yard',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const f=new URL(r.url()).pathname;
    if(f.startsWith('/assets/')||f.startsWith('/world/'))r.respond({status:200,contentType:f.endsWith('.json')?'application/json':f.endsWith('.webp')?'image/webp':'image/png',body:readFileSync('.'+f)});
    else r.respond({status:200,contentType:'text/html',body:'<html></html>'});
  });
  await page.goto('http://localhost/?'+(process.argv[3]||''));
  await page.evaluate(()=>{let seed=941;Math.random=()=> (seed=seed*16807%2147483647)/2147483647;});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({path:'props-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  const result=await page.evaluate(async()=>{
    const {T,TEX,raisedMaterial,gardenDraw,gardenPatch,gardenTile,cassaroContact,cassaroSurface}=yard;
    const renderer=new T.WebGLRenderer(),scene=new T.Scene(),cam=new T.PerspectiveCamera(60,2,.1,150);
    renderer.setSize(730,365);
    const sun=new T.DirectionalLight(0xfff2da,1.7);sun.position.set(.4,1,-.3);
    scene.add(sun,new T.HemisphereLight(0xeef6ff,0xb9b39c,1.8));
    const data=await (await fetch('/world/manifest.json')).json();
    const ids=Object.keys(data.tiles).filter(k=>gardenTile(...k.split('_').map(Number),data.T));
    const tiles=await Promise.all(ids.map(async k=>(await (await fetch('/world/tiles/'+k+'.json')).json()).streets));
    const handle={uniforms:{},vertexShader:'',fragmentShader:''};
    gardenPatch(new T.MeshStandardMaterial(),null).onBeforeCompile(handle);
    gardenDraw({},renderer);const mask=handle.uniforms.gMask.value;renderer.initTexture(mask);
    let count=0,bytes=0;const copy=renderer.copyTextureToTexture.bind(renderer);
    renderer.copyTextureToTexture=(src,dest,box,...args)=>{
      if(dest===mask){count++;bytes+=(box.max.x-box.min.x)*(box.max.y-box.min.y);}
      return copy(src,dest,box,...args);
    };
    for(const tile of tiles)if(tile){
      gardenDraw(tile,renderer);
      const once=count;
      gardenDraw(tile,renderer);
      if(count!==once)throw Error('Repainted duplicate tile');
    }
    for(let i=0;i<7;i++)cassaroContact({x:-2800,z:-9200},null,true);
    const wet={value:0};
    function patch(m){
      const prev=m.onBeforeCompile;
      m.onBeforeCompile=function(sh,r){
        prev.call(this,sh,r);
        sh.fragmentShader='uniform float uWet;uniform vec4 uNightK;\n'+sh.fragmentShader;
        sh.uniforms.uWet=wet;sh.uniforms.uNightK={value:new T.Vector4()};
        cassaroSurface(sh,'raised');
      };
      return m;
    }
    const garden=patch(raisedMaterial(true)),plain=patch(raisedMaterial(false));
    const geo=new T.PlaneGeometry(100,100).rotateX(-Math.PI/2);
    geo.setAttribute('color',new T.BufferAttribute(new Float32Array(12).fill(1),3));
    const plane=new T.Mesh(geo,garden);scene.add(plane);
    function frame(m,x,z,h){
      plane.material=m;plane.position.set(x,0,z);cam.position.set(x,h,z+h*.97);cam.lookAt(x,0,z);
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,geo.attributes.position.getX(i)/m.map.metres,geo.attributes.position.getZ(i)/m.map.metres);
      uv.needsUpdate=true;renderer.render(scene,cam);
      if(renderer.getContext().getError()!==0)throw Error('WebGL error');
      return renderer.domElement.toDataURL();
    }
    frame(garden,-3390,-9390,12);frame(plain,-3390,-9390,12);
    await new Promise(resolve=>setTimeout(resolve,350));
    const frames={villa:frame(garden,-3390,-9390,12),park:frame(new T.MeshStandardMaterial({map:TEX.grass}),-2700,-9210,1.8)};
    wet.value=.96;
    frames.wet=frame(garden,-3390,-9390,12);
    if(frame(garden,-2500,-8960,3)!==frame(plain,-2500,-8960,3))throw Error('Piazza Valdesi changed');

    return {frames,count,bytes,tiles:ids.length};
  });
  assert.deepEqual(errors,[]);
  assert.ok(result.count>0 && result.count<=result.tiles);
  const sharp=require('sharp');
  const villa=await sharp(Buffer.from(result.frames.villa.split(',')[1],'base64')).removeAlpha().raw().toBuffer();
  let grass=0;
  for(let i=0;i<villa.length;i+=3)if(villa[i+1]>villa[i]+12)grass++;
  assert.ok(grass>villa.length/40 && grass<villa.length/4,'Expected a mix of lawn and paving');
  const {frames,...stats}=result;console.log(stats);
  for(const [key,png] of Object.entries(frames))if(process.argv[2])writeFileSync(process.argv[2]+'-'+key+'.png',Buffer.from(png.split(',')[1],'base64'));
}finally{await browser.close();}
