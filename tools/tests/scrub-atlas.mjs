// tools/release/withbrowser.sh node tools/tests/scrub-atlas.mjs [output.png] [atlas.png]
// Exercise the real instanced material and the WebP settings from the staging build.
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('tools/build/package.json'));
const sharp = require('sharp'), puppeteer = require('puppeteer-core');
const body = await sharp(process.argv[3] || 'assets/textures/sprites/scrub.png').webp({lossless:true, exact:true, effort:5}).toBuffer();
const {data,info} = await sharp(body).raw().toBuffer({resolveWithObject:true});
assert.deepEqual([info.width,info.height,info.channels],[2048,768,4]);
const atlas = readFileSync('src/props/props.js','utf8');
const {outputFiles} = require('esbuild').buildSync({
  stdin:{contents:atlas+'\nexport { SPRITES, MATS, scrubBatch }; export * as T from "three";',resolveDir:path.resolve('src/props')},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'flora',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',m=>{ if(m.type()==='error') errors.push(m.text()); });
  await p.setRequestInterception(true);
  p.on('request',r=>r.respond(r.url().endsWith('scrub.png') ?
    {status:200,contentType:'image/webp',body} : {status:200,contentType:'text/html',body:'<html></html>'}));
  await p.goto('http://localhost/');
  await p.evaluate(()=>{
    window.PALERMO_DATA={bounds:[-1000,-1000,1000,1000],heights:{}};
    window.PALERMO_PROPS={};
  });
  await p.addScriptTag({content:outputFiles[0].text});
  const result = await p.evaluate(async()=>{
    const {T, MATS, SPRITES} = flora;
    const texture = MATS.sprite.map;
    if (!texture.image) await new Promise((resolve,reject)=>{
      T.DefaultLoadingManager.onLoad=resolve;
      T.DefaultLoadingManager.onError=reject;
    });
    const renderer=new T.WebGLRenderer(), scene=new T.Scene(), camera=new T.OrthographicCamera(-9,9,4,-1,-5,10);
    renderer.setSize(1440,400);
    camera.position.z=5;
    scene.background=new T.Color(0xead9b7);
    const sun=new T.DirectionalLight(0xfff5de,2.1);
    sun.position.set(1,2,1);
    scene.add(sun,new T.HemisphereLight(0xf7fcff,0xffdebf,1.75));
    const row=[5,6,11,14,0,10,7,8,9,1,2,15,3,13,16,4,12,17];
    const e={m:[],c:[]};
    const cells=Object.values(SPRITES);
    for(const [i,id] of row.entries()) {
      const [col,line,size]=cells[id], x=i<9 ? (i-4)*1.9 : (i-13)*1.86+.2;
      e.m.push(x,i<9?.05:-.72,i<9?0:1,col+8*line,size);
      e.c.push(...(i ? [1,1,1] : [2.875,2.0125,1.035]));
    }
    const mesh=flora.scrubBatch(e);
    const {plant,plantTint}=mesh.geometry.attributes;
    if(plant.array.byteLength+plantTint.array.byteLength!==20*row.length)throw Error('Plant buffer size');
    if(plantTint.getX(0)!==230 || plantTint.getY(0)!==161 || plantTint.getX(1)!==80) throw Error('Plant tint range');
    for(let i=0;i<row.length;i++)for(const a of [-.5,.5]){
      const pos=new T.Vector3(plant.getX(i)+a*plant.getW(i),plant.getY(i)+plant.getW(i),plant.getZ(i));
      if(!mesh.geometry.boundingBox.containsPoint(pos))throw Error('Clipped plant');
    }
    scene.add(mesh);
    renderer.render(scene,camera);
    const png=renderer.domElement.toDataURL();
    // An x reflection in vertex positions reverses winding. Catch missing
    // mirrored instances by spacing the cells evenly on a black background.
    scene.background=new T.Color(0);
    for(let i=0;i<cells.length;i++) {
      const [x,y]=cells[i];
      plant.setXYZW(i,i-8.5,0,0,1);
      plantTint.setW(i,8*y+x);
    }
    plant.needsUpdate=plantTint.needsUpdate=true;
    renderer.render(scene,camera);
    const gl=renderer.getContext(), pixels=new Uint8Array(1440*80*4);
    gl.readPixels(0,80,1440,80,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    const coverage=cells.map(()=>0);
    for(let i=0;i<pixels.length;i+=4) if(pixels[i+1]>0) coverage[Math.floor((i/4%1440)/80)]++;
    // Reproduce the flyover from normal incidence to directly overhead.
    const angles = [];
    for (let i=0;i<=9;i++) {
      const t=i*Math.PI/18;
      camera.position.set(0,5*Math.sin(t),5*Math.cos(t));
      camera.lookAt(0,0,0);
      renderer.render(scene,camera);
      gl.readPixels(0,80,1440,80,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let count=0;
      for(let k=1;k<pixels.length;k+=4)if(pixels[k])count++;
      angles.push(count);
    }
    const top=renderer.domElement.toDataURL();
    return {cells,png,top,angles,coverage,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
  });
  if(process.argv[2]) writeFileSync(process.argv[2],Buffer.from(result.png.split(',')[1],'base64'));
  if(process.argv[2]) writeFileSync(process.argv[2]+'.top.png',Buffer.from(result.top.split(',')[1],'base64'));
  console.log(result.angles);
  assert.ok(result.angles.every(n=>n>result.angles[0]*.6));
  assert.deepEqual(errors,[]);
  assert.equal(result.calls,1);
  assert.equal(result.coverage.length,18);
  assert.ok(result.coverage.every(c=>c>250),JSON.stringify(result.coverage));
  assert.equal(result.triangles,36);
  let total=0,edge=0;
  for(const [col,row] of result.cells) {
    let visible=0;
    for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
      const a=data[((row*256+y)*info.width+col*256+x)*4+3];
      if(a>89) visible++;
      if(a && (x<2||x>=254||y<2||y>=254)) edge++;
    }
    assert.ok(visible>4500 && visible<35000);
    total+=visible;
  }
  console.log({bytes:body.length,calls:result.calls,triangles:result.triangles,visible:total,edge});
  assert.equal(edge,0);
  assert.ok(body.length<560*1024);
} finally {await browser.close();}
