// tools/release/withbrowser.sh node tools/tests/lod-programs.mjs
// Use a real GL program cache and read every sample of an incoming and outgoing quad.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
const require=createRequire(path.resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:"export * as T from 'three';export * from './render/lodfade.js';",resolveDir:path.resolve('src')},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'test',write:false
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addScriptTag({content:outputFiles[0].text});
  const result=await page.evaluate(()=>{
    const {T,prepareBuildingFade,beginFade,endFade,fadeStep}=test;
    const renderer=new T.WebGLRenderer(), scene=new T.Scene(), gl=renderer.getContext();
    renderer.setSize(16,16);
    const camera=new T.OrthographicCamera(-1,1,1,-1,.1,5);
    camera.position.z=1;
    const base=new T.MeshBasicMaterial(), quad=new T.Mesh(new T.PlaneGeometry(2,2),base);
    scene.add(quad);
    const pixels=()=>{
      renderer.render(scene,camera);
      const p=new Uint8Array(16*16*4);
      gl.readPixels(0,0,16,16,gl.RGBA,gl.UNSIGNED_BYTE,p);
      return p.filter((x,i)=>i%4===0);
    };
    if(pixels().some(x=>!x)) throw Error('Missing solid');
    const first=renderer.info.programs[0].program;
    if(gl.getUniformLocation(first,'uFadeM')!==null)throw Error('Discard branch left on solid');
    prepareBuildingFade(quad,o=>renderer.compile(o,camera,scene));
    if(quad.material!==base)throw Error('Warm changed material');
    const programs=renderer.info.programs.length;
    for(let k=0;k<=16;k++){
      const a={value:k/16},incoming=beginFade(quad,1,a), p=pixels();
      endFade(incoming);
      const outgoing=beginFade(quad,2,a),q=pixels();
      endFade(outgoing);
      if(p.filter(Boolean).length!==16*k||p.some((v,i)=>v+q[i]!==255))throw Error('Bad mask at '+k);
      if(renderer.info.programs.length!==programs||pixels().some(x=>!x))throw Error('Cache or restore failure');
    }
    fadeStep(quad,true,.5,1);
    if(pixels().filter(Boolean).length!==128)throw Error('Instanced prop mask');
    fadeStep(quad,true,.5,1);
    if(pixels().some(x=>!x))throw Error('Prop failed to settle');
    return programs;
  });
  assert.deepEqual(errors,[]);
  assert.equal(result,2);
  console.log('Solid, prop and all 17 complementary masks passed with two cached programs.');
} finally {await browser.close();}
