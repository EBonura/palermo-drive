// tools/release/withbrowser.sh node tools/tests/terraces.mjs [/tmp/terraces]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const bundle=require('esbuild').buildSync({
  stdin:{contents:"export * as T from 'three'; export {buildFront} from './src/streetlife/pub-fronts.js'", resolveDir:process.cwd()},
  write:false, bundle:true, globalName:'bars', nodePaths:[resolve('tools/build/node_modules')]
});
const out=process.argv[2];
if(out)mkdirSync(out,{recursive:true});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
try{
  const page=await browser.newPage();
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const results=await page.evaluate(capture=>{
    const {T,buildFront}=bars;
    const r=new T.WebGLRenderer({antialias:true});
    r.setSize(960,540);
    const sun=new T.DirectionalLight(0xfff0d9,2.8);
    sun.position.set(-4,7,4);
    const cam=new T.PerspectiveCamera(44,16/9,.05,80);
    const scene=new T.Scene();
    scene.background=new T.Color('#b4a896');
    const sky=new T.HemisphereLight(0xf1f7ff,0xffe9d6,1.9);
    const floor=new T.Mesh(new T.PlaneGeometry(50,40).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0x999181}));
    scene.add(sun,sky,floor);
    const stats={},images={};
    for (const k of ['whisky','lizard','wdmagione','punkfunk','castigamatti','sanlorenzo','polacco','beta','drunks','krust','mindhouse','monkey','taverna']){
      const f=buildFront(k);
      scene.add(f.group);
      const row=stats[k]={triangles:0,bytes:0,draws:[]};
      f.group.traverse(o=>{
        if(!o.isMesh || !o.material.vertexColors)return;
        const g=o.geometry;
        if(!g.index || g.index.count%3 || g.index.array.some(i=>i>=g.attributes.position.count))
          throw Error('Invalid terrace indices '+k);
        for(const a of Object.values(g.attributes))
          if(a.count!==g.attributes.position.count)throw Error('Attribute size mismatch '+k);
        for(const a of Object.values(g.attributes).concat(g.index||[])){
          if(!a.array.every(Number.isFinite))throw Error('Bad data '+k);
          row.bytes+=a.array.byteLength;
        }
        row.triangles+=(g.index||g.attributes.position).count/3;
      });
      for(const night of [0,1]){
        f.update(night,!!night,2);
        sun.intensity=night?.15:2.8; sky.intensity=night?.65:1.9;
        cam.position.set(3.2,1.9,9.4);cam.lookAt(0,1.66,1.3);
        r.render(scene,cam);
        row.draws.push(r.info.render.calls);
        if(capture)images[k+night]=r.domElement.toDataURL().split(',')[1];
      }
      scene.remove(f.group);f.dispose();
    }
    if(r.getContext().getError())throw Error('WebGL error');
    r.dispose();
    return {stats,images};
  },!!out);
  for(const [k,img] of Object.entries(results.images))writeFileSync(resolve(out,k+'.png'),Buffer.from(img,'base64'));
  const rows=Object.values(results.stats);
  assert.equal(rows.length,13);
  console.log(JSON.stringify(results.stats));
  const totals=rows.reduce((acc,o)=>[acc[0]+o.triangles,acc[1]+o.bytes], [0,0]);
  assert.ok(totals[0]<=12914 && totals[1]<500000);
  assert.ok(rows.every(o=>o.bytes>0 && o.triangles>0));
  assert.deepEqual(rows.map(o=>o.draws),[[5,10],[5,8],[4,10],[6,9],[5,9],[6,18],[6,9],[4,5],[6,9],[5,8],[5,9],[4,7],[3,8]]);
  console.log(totals);
}finally{await browser.close()}
