// tools/release/withbrowser.sh node tools/tests/hills-rock.mjs [/tmp/capture-prefix]
// Actual 25 m hill chunks, both real terrain shaders. Isolate the landform
// by removing the city, water and street props. Same three cameras each run.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const src=readFileSync('src/city/world.js','utf8');
const rock=readFileSync('src/city/hills-rock.js','utf8');
assert.equal((rock.match(/texture(2D|Grad)\(rkNoise,/g)||[]).length,3);
const hill=src.slice(src.indexOf('  function hillColour('),src.indexOf('  function buildFar()'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:src+'\n'+hill+'\nexport { THREE, farMaterial, terrainMaterial, hillColour, createHills, gridSampler };',resolveDir:path.resolve('src/city')},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'landscape',write:false
});
// PROFILE_HILLS=1 compares the same decoded data as float and normalized
// shorts, alternating order on Metal. Discard the first six warmup pairs.
const profile=process.env.PROFILE_HILLS==='1';
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:profile?['--mute-audio','--enable-gpu','--use-angle=metal']:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.setRequestInterception(true);
  page.on('request',r=>r.respond(r.url().endsWith('hills.bin') ?
    {status:200,contentType:'application/octet-stream',body:readFileSync('assets/world/hills.bin')} :
    {status:200,contentType:'text/html',body:'<html></html>'}));
  await page.goto('http://localhost/');
  await page.evaluate(()=>{let seed=941; Math.random=()=> (seed=seed*16807%2147483647)/2147483647;});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({path:'props-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  assert.deepEqual(errors,[]);
  const result=await page.evaluate(async (far,profile)=>{
    const { THREE:T,createHills,farMaterial,terrainMaterial,hillColour,gridSampler }=landscape;
    const renderer=new T.WebGLRenderer({antialias:false}), scene=new T.Scene(), root=new T.Group();
    renderer.setSize(864,432);
    const cam=new T.PerspectiveCamera(36,2,1,7000), sun=new T.DirectionalLight(0xfff5de,1.9);
    sun.position.set(.5,1,-.55);
    scene.add(root,sun,new T.HemisphereLight(0xf1f9ff,0xafa994,1.7));
    scene.background=new T.Color(0xb1d2e2);
    const mat=farMaterial();
    const hills=createHills({root,url:'hills.bin',mat,farM:gridSampler(far),colour:hillColour,coverageChanged(){}});
    await hills.load();
    for(const step of hills.sync(-2200,-7200,5200,new Set(),()=>true)) await step;
    const frames={};
    if(profile){
      let bytes=0,original=0;
      const variants=root.children.map(m=>{
        const g=m.geometry, alt=g.clone();
        bytes+=g.index.array.byteLength;
        original+=g.index.array.byteLength;
        for(const [name,a] of Object.entries(g.attributes)){
          bytes+=a.array.byteLength;
          original+=4*a.array.length;
          if(name==='color'||name==='normal'){
            if(!a.normalized)throw new Error(name+' was not packed');
            const out=new Float32Array(a.array.length);
            for(let i=0;i<a.count;i++){
              out[3*i]=a.getX(i);out[3*i+1]=a.getY(i);out[3*i+2]=a.getZ(i);
            }
            alt.setAttribute(name,new T.BufferAttribute(out,3));
          }
        }
        return [m,g,alt];
      });
      if(bytes>=original)throw Error('uncompressed');
      const perf=[[],[]], gl2=renderer.getContext(), sample=new Uint8Array(4);
      cam.position.set(-2100,870,-2400);cam.lookAt(-620,110,-5950);
      for(let j=0;j<28;j++)for(let z=0;z<2;z++){
        const v=(j+z)%2;
        for(const [m,g,alt] of variants)m.geometry=v?g:alt;
        renderer.render(scene,cam);gl2.readPixels(432,216,1,1,gl2.RGBA,gl2.UNSIGNED_BYTE,sample);
        const start=performance.now();
        for(let k=0;k<42;k++)renderer.render(scene,cam);
        gl2.readPixels(432,216,1,1,gl2.RGBA,gl2.UNSIGNED_BYTE,sample);
        if(j>5)perf[v].push((performance.now()-start)/42);
      }
      for(const [m,g,alt] of variants){m.geometry=g;alt.dispose();}
      frames.profile={bytes,original,medians:perf.map(a=>a.sort((x,y)=>x-y)[11])};
    }
    function shoot(key,eye,target,count=1){
      cam.position.set(...eye);cam.lookAt(...target);
      renderer.render(scene,cam);
      const gl=renderer.getContext(),pixel=new Uint8Array(4),start=performance.now();
      for(let i=0;i<count;i++){
        renderer.render(scene,cam);
        gl.readPixels(432,216,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      }
      const ms=(performance.now()-start)/count;
      if (pixel[0]===177 && pixel[1]===210 && pixel[2]===226) throw new Error('Bare sky at '+key);
      if (gl.getError()!==gl.NO_ERROR) throw new Error('GL error at '+key);
      frames[key]={ms,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls,png:renderer.domElement.toDataURL()};
    }
    shoot('addaura',[-900,24,-8370],[-680,275,-6450],3);
    shoot('gallo',[-7300,40,-10440],[-5480,245,-11000],3);
    shoot('pellegrino',[-2350,58,-5440],[-900,334,-5500],3);
    cam.fov=64;cam.updateProjectionMatrix();
    shoot('flight',[-2100,870,-2400],[-620,110,-5950]);
    cam.fov=36;cam.updateProjectionMatrix();
    // Exercise the near path on identical geometry. It expects extra
    // per-vertex channels for road distance and the detail texture.
    const near=terrainMaterial();
    for(const m of root.children) {
      const g=m.geometry,n=g.attributes.position.count;
      for(const k of ['aRoad','aPave','aYard'])g.setAttribute(k,new T.BufferAttribute(new Float32Array(n),1));
      const uv=new Float32Array(n*2);
      for(let i=0;i<n;i++){uv[2*i]=g.attributes.position.getX(i)/48;uv[2*i+1]=g.attributes.position.getZ(i)/48;}
      g.setAttribute('uv',new T.BufferAttribute(uv,2));m.material=near;
    }
    shoot('near',[-1050,92,-8000],[-1020,220,-7650]);
    // Check a subpixel pan over the hillside, including distant mip levels.
    // Compare the middle half of the frame to avoid most silhouette edges.
    {
      const gl=renderer.getContext();
      let prev=new Uint8Array(432*216*4),cur=prev.slice(),sum=0,large=0;
      for(let i=0;i<=8;i++){
        cam.setViewOffset(864,432,i/8,0,864,432);
        renderer.render(scene,cam);
        gl.readPixels(216,108,432,216,gl.RGBA,gl.UNSIGNED_BYTE,cur);
        if(i) for(let j=1;j<cur.length;j+=4){
          const d=Math.abs(cur[j]-prev[j]);sum+=d;if(d>12)large++;
        }
        [prev,cur]=[cur,prev];
      }
      cam.clearViewOffset();
      frames.near.panDelta=sum/(432*216*8);
      frames.near.panSpikes=large;
    }
    for (const m of root.children) m.material=mat;
    for (const step of hills.sync(3500,9500,5200,new Set(),()=>true)) await step;
    shoot('south',[3570,830,10040],[3500,485,9440]);
    return frames;
  },JSON.parse(readFileSync('world/manifest.json')).far,profile);
  assert.deepEqual(errors,[]);
  for(const [key,{png,...stats}] of Object.entries(result)){
    if(key==='profile'){console.log(key,stats);continue;}
    assert.ok(stats.calls>0 && stats.triangles>500);
    console.log(key,stats);
    if(process.argv[2])writeFileSync(process.argv[2]+'-'+key+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
}finally { await browser.close(); }
