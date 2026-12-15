// tools/release/withbrowser.sh node tools/tests/slap-art.mjs [output.png] [comparison.js]
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:"export * as T from 'three';export * from "+JSON.stringify(resolve(process.argv[3]||'src/sciarra/slap.js')),resolveDir:process.cwd()},
  bundle:true,write:false,globalName:'test',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  const p=await browser.newPage();
  await p.addScriptTag({content:outputFiles[0].text});
  const {image,results}=await p.evaluate(()=>{
    const {T,createSlap}=test, scene=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.1,20);
    camera.position.z=6;
    const r=new T.WebGLRenderer({alpha:true});
    r.setSize(256,256);
    const slap=createSlap({scene,camera}),results=[];
    const c=document.createElement('canvas');c.width=512;c.height=256;
    const g=c.getContext('2d');g.fillStyle='#586f80';g.fillRect(0,0,512,256);
    scene.children.forEach((m,i)=>g.drawImage(m.material.map.image,i*256,0,256,256));
    for(const how of [{},{back:true},{big:1.4},{flick:true}]){
      let hits=0;
      slap.start(()=>{hits++;return {x:0,y:1,z:0}},how);
      const blocked=!slap.start(()=>{});
      slap.update(.1,0,0,0,0);
      const early=hits;
      slap.update(.02,0,0,0,0);
      r.render(scene,camera);
      const calls=r.info.render.calls;
      slap.update(.31,0,0,0,0);
      r.render(scene,camera);
      results.push([early,hits,blocked,slap.busy(),calls,r.info.render.calls]);
    }
    return {image:c.toDataURL(),results};
  });
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(image.split(',')[1],'base64'));
  console.log(results);
  if(!process.argv[3])for(const result of results)assert.deepEqual(result,[0,1,true,false,2,0]);
}finally{await browser.close()}
