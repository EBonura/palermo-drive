// tools/release/withbrowser.sh node tools/tests/sea-splashes.mjs [/tmp/sea]
// Exercise the actual sea effects over the Mondello shore field.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three'; export {createSea} from './src/environment/sea.js';`,resolveDir:process.cwd()},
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
  const tiles=['1_-1','1_-2','0_-2','-6_-19','-6_-20','-7_-20'].map(k=>{
    const [i,j]=k.split('_').map(Number), {streets,areas,roads}=JSON.parse(readFileSync('world/tiles/'+k+'.json'));
    return {k,i,j,data:{streets:{raised:streets.raised},areas:areas.filter(a=>a.k==='pier'),roads:roads.filter(r=>r.k==='pier')}};
  });
  const result=await p.evaluate(({manifest,tiles})=>{
    const { T,createSea }=ocean;
    const renderer=new T.WebGLRenderer(), scene=new T.Scene(), camera=new T.PerspectiveCamera(47,2,.15,24000);
    renderer.setSize(512,256);
    scene.background=new T.Color(0xdbcba5);
    const world={manifest,onTile(fn){for(const t of tiles)fn('full',t);}};
    const sea=createSea({scene,camera,renderer,D:window.PALERMO_DATA,sun:new T.DirectionalLight(),SUN_DIR:new T.Vector3(.4,.8,-.3),groundY:()=>0,getWorld:()=>world});
    const water=scene.children.find(m=>m.material?.uniforms?.uSdfF);
    const x=-2802, z=-9302;
    camera.position.set(x,4,z+3);camera.lookAt(x,0,z);camera.updateMatrixWorld();
    for(let i=0;i<500&&!sea.stats().windowReady;i++)sea.update(0);
    if(!sea.stats().windowReady)throw Error('Shore not ready');
    const spray=scene.children.find(m=>m.isPoints&&m.renderOrder===5);
    const ring=scene.children.find(m=>m.material?.uniforms?.uF);
    for(const m of scene.children)m.visible=m===water;
    let resolutions=0;
    const getSize=renderer.getDrawingBufferSize.bind(renderer);
    renderer.getDrawingBufferSize=v=>{resolutions++;return getSize(v);};
    let buffers=0;
    window.AudioContext=class {
      sampleRate=48000;
      createBuffer(_,len){buffers++;return {getChannelData:()=>new Float32Array(len)};}
      createBufferSource(){return {connect:g=>g,start(){}};}
      createGain(){return {gain:{},connect(){}};}
    };
    let seed=7;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    const results=[];
    for(const stroke of [true,true,false]){
      resolutions=0;
      for(let i=0;i<60;i++)sea.update(1/60);
      const dryLookups=resolutions;
      sea.dip(x,z,stroke?.6:8,0,0,stroke);
      for(let i=0;i<14;i++)sea.update(1/60);
      const stream=spray.geometry.attributes.position.data;
      const uploads=stream?.updateRanges[0]?.count * 4 || 0;
      renderer.render(scene,camera);
      const {points}=renderer.info.render;
      const png=renderer.domElement.toDataURL();
      for(let i=0;i<90;i++)sea.update(1/60);
      results.push({dryLookups,points,uploads,buffers,ring:ring.scale.x,idle:!spray.visible&&!ring.visible,png});
    }
    return results;
  },{manifest:JSON.parse(readFileSync('world/manifest.json')),tiles});
  assert.deepEqual(errors,[]);
  for(const [i,{png,...stats}] of result.entries()){
    console.log(stats);
    if(process.argv[2])writeFileSync(process.argv[2]+'-'+i+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
  for(const [i,r] of result.entries()){
    assert.equal(r.dryLookups,0);
    assert.ok(r.idle);
    assert.equal(r.buffers,i<2?1:2);
    assert.equal(r.points,i<2?6:20);
    assert.equal(r.uploads,32*r.points);
    assert.equal(r.ring,i<2?1.65:7.8);
  }
}finally{await browser.close();}
