// tools/release/withbrowser.sh node tools/bench/asphalt-views.mjs [previous render source dir]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const require=createRequire(resolve('tools/build/package.json'));
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const {server,port}=await startServer(resolve('.'),'');
try{
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.setRequestInterception(true);
  p.on('request',r=>r.isNavigationRequest()?r.respond({status:200,contentType:'text/html',body:'<html></html>'}):r.continue());
  for(const mode of ['streets','bold','off']){
    await p.goto('http://127.0.0.1:'+port+'/sample.html?msurf='+mode);
    for(const [globalName,folder] of [['current','src/render'],['previous',process.argv[2]||'src/render']]){
      if(globalName==='previous'&&!process.argv[2])continue;
      const {outputFiles}=require('esbuild').buildSync({
        stdin:{contents:"export * as T from 'three'; export * from './city-surface.js';export {detailTexture} from './detail-tex.js';",resolveDir:resolve(folder)},
        bundle:true,write:false,globalName,nodePaths:[resolve('tools/build/node_modules')],
        define:{'import.meta.url':JSON.stringify('http://127.0.0.1:'+port+'/src/core/asset-url.js')}
      });
      await p.addScriptTag({content:outputFiles[0].text});
    }
    const stats=await p.evaluate(async()=>{
      let patchMask;
      async function sample({T,detailTexture,surfStreet}, matchMask=false){
        const data=detailTexture().image.data;
        for(let i=0;i<100&&data[0]===128&&data[4]===128;i++)await new Promise(r=>setTimeout(r,15));
        if(data.every(x=>x===128))throw Error('blank texture');
        const r=new T.WebGLRenderer();
        r.setSize(512,256);
        const scene=new T.Scene(),camera=new T.PerspectiveCamera(55,2,.1,400);
        const map=new T.DataTexture(new Uint8Array([132,132,132,255]),1,1);map.needsUpdate=true;
        const mat=new T.MeshStandardMaterial({map}),g=new T.PlaneGeometry(440,440).rotateX(-Math.PI/2);
        const uv=g.attributes.uv;
        for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*110,uv.getY(i)*110);
        surfStreet(mat,'asphalt',4);
        // Measure the sampling change separately from later art direction.
        // Capture today's blend weight and use it in the old two-read shader.
        const compile=mat.onBeforeCompile;
        mat.onBeforeCompile=function(sh,r){
          compile.call(this,sh,r);
          const mask=sh.fragmentShader.match(/float patched = ([^;]+);/);
          if(mask)patchMask=mask[1];
          if (matchMask && patchMask && !mask) {
            const old='smoothstep( 0.5, 0.58, msN( vMsP.xz * 0.045 ) * 0.7 + msN( vMsP.xz * 0.19 + 5.3 ) * 0.3 )';
            if(!sh.fragmentShader.includes(old))throw Error('Unrecognised two-read baseline');
            sh.fragmentShader=sh.fragmentShader.replace(old,patchMask);
          }
        };
        scene.add(new T.Mesh(g,mat),new T.HemisphereLight(0xfffaff,0xc3d5ff,2.1));
        const gl=r.getContext(),frames=[];
        for(const y of [1.5,6,40]){
          camera.position.set(0,y,10);camera.lookAt(0,0,10-y);
          r.render(scene,camera);
          const pixels=new Uint8Array(512*256*4);
          gl.readPixels(0,0,512,256,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          if(pixels[4*256*256]<20)throw Error('missing road');
          frames.push(pixels);
        }
        r.dispose();
        return frames;
      }
      const b=await sample(current);
      if(!window.previous)return {smoke:true};
      const a=await sample(previous,true);
      let max=0,total=0;
      for(let f=0;f<a.length;f++)for(let i=0;i<a[f].length;i++){
        const delta=Math.abs(a[f][i]-b[f][i]);max=Math.max(max,delta);total+=delta;
      }
      return {max,mean:total/(512*256*3*3)};
    });
    console.log(mode,stats);
    assert.deepEqual(errors,[]);
    if(process.argv[2])assert.ok(stats.max<=3 && stats.mean<.3);
  }
}finally{server.close();await browser.close()}
