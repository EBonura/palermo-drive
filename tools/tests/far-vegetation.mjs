// tools/release/withbrowser.sh node tools/tests/far-vegetation.mjs [/tmp/output-prefix]
import path from 'node:path';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(path.resolve('tools/build/package.json'));
const { buildSync } = require('esbuild'), puppeteer = require('puppeteer-core');
// Test both distances on unobstructed ground, with overlapping woodland
// tags. Restrict the near pass to the planting job inside createWorld().
const world = readFileSync('src/city/world.js','utf8');
const nearWood = world.slice(world.indexOf('  // ---------- trees: cheap'), world.indexOf('  // ---------- fetching'));
const {outputFiles} = buildSync({
  stdin: {contents: `
    export * as T from 'three';
    export { buildFarTrees } from './src/props/treefar.js';
    export { hooks } from './src/core/core.js';
    export { zoneAt } from './src/city/districts.js';
    import { pairs, inPoly, groundY } from './src/core/core.js';
    import { WOOD_STEP, woodRate, woodX, woodZ, woodDensity, woodScale, woodKind } from './src/props/tree-wood.js';
    import { treeCleared } from './src/props/tree-clear.js';
    export function nearForest(t,zoneAt) {
      const T=500, skip=()=>false, tileCarriageway=()=>({count:0});
      const cemTile=skip, maskAt=skip, propBlocked=skip, sliceOver=skip, raveWoodTile=skip;
      ${nearWood}
      for(const _ of buildTrees(t)){}
      return t.woodTrees;
    }
  `,resolveDir:process.cwd()},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')], bundle:true, format:'iife', globalName:'flora', write:false
});
const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const p = await browser.newPage(), errors=[];
  p.on('pageerror', e=>errors.push(String(e)));
  p.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
  await p.setRequestInterception(true);
  p.on('request',r=>r.respond(r.url().endsWith('treefar.webp') ?
    {status:200,contentType:'image/webp',body:readFileSync('assets/textures/sprites/treefar.webp')} :
    {status:200,contentType:'text/html',body:'<html></html>'}));
  await p.goto('http://localhost/');
  await p.evaluate(()=>{
    window.PALERMO_DATA={bounds:[-10000,-10000,10000,10000],heights:{}};
    window.PALERMO_PROPS={};
  });
  await p.addScriptTag({content:outputFiles[0].text});
  const result = await p.evaluate(async tiles=>{
    const { T, buildFarTrees, hooks, zoneAt }=flora;
    hooks.ground=()=>0;
    const camera=new T.PerspectiveCamera(32,4,0.25,1600), scene=new T.Scene();
    const renderer=new T.WebGLRenderer({alpha:true});
    renderer.setSize(1200,300);
    // Measure actual first-draw vertex uploads, including the static quad.
    const gl=renderer.getContext(), upload=gl.bufferData;
    let uploaded=0;
    gl.bufferData=function(target,data,...rest) {
      if(target===gl.ARRAY_BUFFER) uploaded+=data.byteLength;
      return upload.call(this,target,data,...rest);
    };
    const sun=new T.DirectionalLight(0xfff4e6,2.0);
    sun.position.set(1,2,1);
    scene.add(sun,new T.HemisphereLight(0xffffff,0xdab484,1.7));
    const build=(i,j,data)=>{
      const it=buildFarTrees({i,j,data,k:i+'_'+j},zoneAt);
      let r; do r=it.next(); while(!r.done);
      return r.value;
    };
    window.__treeAudit=[];
    const items=['Washingtonia','Phoenix','Ficus','Pinus pinea','Pinus halepensis','Quercus','Platanus','Citrus','Olea'].map((sp,i)=>({k:'tree',sp,x:186+16*i,z:200}));
    const row=build(0,0,{props:{items}}), species=window.__treeAudit.map(a=>a[1]);
    const mesh=row.children[0], map=mesh.material.map;
    if(map && !map.image) await new Promise((resolve,reject)=>{
      T.DefaultLoadingManager.onLoad=resolve;
      T.DefaultLoadingManager.onError=reject;
    });
    scene.add(row);
    const shots={};
    function capture(key,x,y,z,tx,ty,tz) {
      camera.position.set(x,y,z); camera.lookAt(tx,ty,tz); renderer.render(scene,camera);
      if(key) shots[key]=renderer.domElement.toDataURL();
      const gl=renderer.getContext(), pixels=new Uint8Array(1200*300*4);
      gl.readPixels(0,0,1200,300,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let n=0;
      for(let i=3;i<pixels.length;i+=4) if(pixels[i]) n++;
      return n;
    }
    const at=(d,key)=>capture(key,250,4,200+d,250,5,200);
    const whole=at(85,'row'), triangles=renderer.info.render.triangles, calls=renderer.info.render.calls;
    sun.intensity=.07;
    const night=at(85,'night');
    sun.intensity=2;
    row.userData.fade.value=.5;
    const half=at(85,'half');
    row.userData.fade.value=0;
    const off=at(85);
    row.userData.fade.value=1;
    const above=capture('above',250,90,200,250,0,200);
    const close=at(10);
    scene.remove(row);
    // A single pine must keep its silhouette at all yaws. Tilting the camera
    // towards overhead should never reduce it to a line.
    const pine=build(0,0,{props:{items:[items[3]]}});
    scene.add(pine);
    const arc=[], yaw=[], center=items[3].x;
    for(let i=0;i<=8;i++) {
      const a=i*Math.PI/16;
      arc.push(capture('',center,85*Math.sin(a),200+85*Math.cos(a),center,0,200));
      yaw.push(capture('',center+85*Math.sin(4*a),4,200+85*Math.cos(4*a),center,4,200));
    }
    const near=capture('',center,4,230,center,4,200);
    const mid=capture('',center,4,255,center,4,200);
    scene.remove(pine);
    const real={};
    for(const [key,data] of Object.entries(tiles)) {
      const [i,j]=key.split('_').map(Number);
      const gr=build(i,j,data);
      scene.add(gr);
      uploaded=0;
      const pixels=capture(key,i*500+250,18,j*500+530,i*500+250,5,j*500+250);
      real[key]={uploaded,count:gr.children[0].geometry.instanceCount,triangles:gr.userData.tris,calls:renderer.info.render.calls,pixels};
      scene.remove(gr);
    }
    const clear=build(1,0,{props:{items:[{k:'tree',x:773.6,z:152.8}]}})===null;
    const forest=[];
    for(const zone of ['favorita','mondello','rural']) {
      window.__treeAudit=[];
      const p=[0,0,500,0,500,500,0,500];
      const t={i:0,j:0,k:'0_0',data:{buildings:[],areas:[{k:'green',p},{k:'forest',p}]}};
      const stand=flora.nearForest(t,()=>zone), sites=new Set();
      for(let i=0;i<stand.length;i+=9) {
        const species=['aleppo','stone','holm'][stand[i]];
        sites.add([stand[i+1],stand[i+3],species,stand[i+5]].join('/'));
      }
      for(const step of buildFarTrees(t,()=>zone)) {}
      const sparse=window.__treeAudit.map(([,sp,x,z,k])=>[Math.fround(x),Math.fround(z),sp.slice(4),Math.fround(k)].join('/'));
      forest.push({zone,near:sites.size,far:sparse.length,unique:new Set(sparse).size,missing:sparse.filter(s=>!sites.has(s)).length});
    }
    return {shots,night,forest,arc,yaw,near,mid,whole,half,off,above,close,clear,triangles,calls,species,real};
  },Object.fromEntries(['-5_-11','-7_-18','-2_-12'].map(k=>[k,JSON.parse(readFileSync('world/tiles/'+k+'.json'))])));
  const {shots,...stats}=result;
  console.log(stats);
  if(process.argv[2]) for(const [k,v] of Object.entries(shots)) writeFileSync(process.argv[2]+'-'+k+'.png',Buffer.from(v.split(',')[1],'base64'));
  assert.deepEqual(errors,[]);
  for(const {near,far,unique,missing} of stats.forest) {
    assert.ok(far>near*.3 && far<near*.5);
    assert.equal(unique,far);
    assert.equal(missing,0);
  }
  assert.equal(stats.night,stats.whole);
  for (const v of Object.values(stats.real)) assert.equal(v.uploaded,128+33*v.count);
  assert.equal(stats.calls,1);
  assert.equal(stats.triangles,18);
  assert.equal(stats.off,0);
  assert.equal(stats.near,0);
  assert.ok(stats.mid>0);
  assert.ok(Math.min(...stats.arc) > .5*Math.max(...stats.arc));
  assert.ok(Math.min(...stats.yaw) > .98*Math.max(...stats.yaw));
  assert.equal(stats.close,0);
  assert.ok(stats.clear && stats.whole>0 && stats.above>0);
  assert.ok(Math.abs(stats.half/stats.whole-.5)<.04);
  assert.deepEqual(stats.species,['far_wash','far_canary','far_ficus','far_stone','far_aleppo','far_holm','far_plane','far_citrus','far_olive']);
  for (const v of Object.values(stats.real)) assert.ok(v.calls===1 && v.pixels>0 && v.triangles===v.count*2);
} finally { await browser.close(); }
