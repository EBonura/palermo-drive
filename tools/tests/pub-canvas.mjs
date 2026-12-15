// tools/release/withbrowser.sh node tools/tests/pub-canvas.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {PUBS} from '../../src/streetlife/pub-places.js';
const require=createRequire(resolve('tools/build/package.json'));
const bundle=require('esbuild').buildSync({
  stdin:{contents:"export * as T from 'three';export {buildFront,buildFrontIter} from './src/streetlife/pub-fronts.js'", resolveDir:process.cwd()},
  write:false,bundle:true,globalName:'bars',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const stats=await page.evaluate(kinds=>{
    const {T,buildFront,buildFrontIter}=bars;
    const renderer=new T.WebGLRenderer({antialias:false});
    renderer.setSize(512,256);
    const gl=renderer.getContext();
    const scene=new T.Scene(), cam=new T.PerspectiveCamera(47,2,.01,100);
    scene.add(new T.HemisphereLight(0xffffff,0xededed,2.5));
    cam.position.set(0,2.1,7.5);cam.lookAt(0,2,0);
    function textures(front){
      const maps=new Set();
      front.group.traverse(o=>{if(o.material?.map)maps.add(o.material.map)});
      return Array.from(maps);
    }
    function hash(data){
      let h=2166136261;
      for(const x of data)h=Math.imul(h^x,16777619);
      return h;
    }
    const pixels=new Uint8Array(512*256*4);
    function views(front){
      scene.add(front.group);
      const result=[];
      for(const night of [0,1]){
        front.update(night,!!night,3);
        renderer.render(scene,cam);
        gl.readPixels(0,0,512,256,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        if(gl.getError()||gl.isContextLost())throw Error('render failed');
        result.push(hash(pixels));
      }
      scene.remove(front.group);
      return result.join();
    }
    function signature(front){
      return textures(front).filter(t=>t.image.width!==64||t.image.height!==64).map(({image:c})=>hash(c.getContext('2d').getImageData(0,0,c.width,c.height).data)).join();
    }
    function finish(it){
      for(;;){const step=it.next();if(step.done)return step.value;}
    }
    const rows=[];
    for(const kind of kinds){
      const original=buildFront(kind),signature0=signature(original);
      const reference=views(original);
      const rebuild=original.rebuild();
      original.dispose();
      const front=finish(rebuild),maps=textures(front);
      if(signature(front)!==signature0)throw Error('changed artwork '+kind+' '+signature0+' vs '+signature(front));
      front.trimAfterUpload();
      const owned=maps.filter(t=>t.onUpdate);
      const size=()=>owned.reduce((n,t)=>n+t.image.width*t.image.height*4,0);
      const before=size();
      for(const t of maps)renderer.initTexture(t);
      if(!owned.length || size()!==4*owned.length)throw Error('held backing store '+kind);
      if(views(front)!==reference)throw Error('changed frame '+kind);
      const again=front.rebuild();
      rows.push({kind,images:owned.length,before,after:size()});
      front.dispose();
      if(size())throw Error('held after disposal '+kind);
      const restored=finish(again);
      if(signature(restored)!==signature0 || views(restored)!==reference)throw Error('changed on replay '+kind);
      restored.dispose();
    }
    // Interrupt an unrelated paint job with a replay, then verify its pixels.
    const other=buildFront(kinds[1]);
    const partial=buildFrontIter(kinds[0]);partial.next();
    const replay=other.rebuild();
    other.dispose();
    finish(replay).dispose();
    const actual=finish(partial),control=finish(actual.rebuild());
    if(signature(actual)!==signature(control))throw Error('restore changed interrupted paint');
    actual.dispose();control.dispose();
    renderer.dispose();
    return rows;
  },[...new Set(PUBS.map(p=>p.front))]);
  assert.deepEqual(errors,[]);
  console.table(stats);
  console.log(stats.reduce((a,t)=>({images:a.images+t.images,before:a.before+t.before,after:a.after+t.after}),{images:0,before:0,after:0}));
}finally{await browser.close()}
