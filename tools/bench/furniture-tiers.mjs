// tools/release/withbrowser.sh node tools/bench/furniture-tiers.mjs OUTPUT_DIR
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
const req=createRequire(path.resolve('tools/build/package.json'));
const bundle=req('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three';
    export {PROP_MODELS,prepareProp} from './src/props/props.js';
    export {furnitureMap} from './src/props/furniture.js';`,resolveDir:process.cwd()},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,globalName:'props',write:false
});
const browser=await req('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try{
  const p=await browser.newPage();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  const file=readFileSync('assets/textures/detail/furniture-v6.webp');
  await p.setRequestInterception(true);
  p.on('request',r=>r.respond(r.url().endsWith('furniture-v6.webp')?
    {contentType:'image/webp',body:file}:{contentType:'text/html',body:'<html></html>'}));
  await p.goto('http://localhost/');
  await p.evaluate(()=>{window.PALERMO_DATA={bounds:[-1000,-1000,1000,1000],heights:{}};window.PALERMO_PROPS={}});
  await p.addScriptTag({content:bundle.outputFiles[0].text});
  await p.waitForFunction(()=>props.furnitureMap().image.width>1);
  const dir=process.argv[2];
  mkdirSync(dir,{recursive:true});
  const results=await p.evaluate(()=>{
    const {T,PROP_MODELS,prepareProp}=props;
    const r=new T.WebGLRenderer({alpha:true,antialias:true}),scene=new T.Scene();
    const N=192;
    r.setSize(N,N);
    const light=new T.DirectionalLight(0xfff2dc,2.5);
    light.position.set(-4,7,5);
    scene.add(light,new T.HemisphereLight(0xe4f2ff,0xffd3ae,1.7));
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    canvas.width=N*3;canvas.height=N*2;
    const small=document.createElement('canvas'),probe=small.getContext('2d',{willReadFrequently:true});
    small.width=small.height=64;
    const out={};
    for(const [name,m] of Object.entries(PROP_MODELS)) {
      if(!m.finish)continue;
      prepareProp(name);
      const levels=[...new Set(m.streetLevels||[m.geo,m.lo,m.lo2])].filter(Boolean);
      if(levels.length>3)throw Error('Extend sheet for '+name);
      const box=new T.Box3();
      levels[0].computeBoundingBox();box.copy(levels[0].boundingBox);
      const center=box.getCenter(new T.Vector3()),extent=box.getSize(new T.Vector3()).length()*.51;
      const cam=new T.OrthographicCamera(-extent,extent,extent,-extent,.01,200);
      ctx.fillStyle='#ded8ca';ctx.fillRect(0,0,canvas.width,canvas.height);
      const comparisons=[];
      // Hold framing to the near model so changed LOD bounds cannot
      // disguise a different scale. Keep the two gallery angles first.
      const angles=[.32,2.15];
      if(levels.length>1)for(let i=0;i<8;i++)angles.push(i*Math.PI/4);
      for(const [j,angle] of angles.entries()){
        cam.position.set(Math.sin(angle),.28,Math.cos(angle)).multiplyScalar(60).add(center);
        cam.lookAt(center);
        let prev;
        for(const [i,g] of levels.entries()){
          const obj=new T.InstancedMesh(g,m.finish,1);
          if(m.paletteOffset)obj.setColorAt(0,m.paletteOffset);
          scene.add(obj);
          r.render(scene,cam);
          if(j<2)ctx.drawImage(r.domElement,i*N,j*N);
          probe.clearRect(0,0,64,64);probe.drawImage(r.domElement,0,0,64,64);
          const pixels=probe.getImageData(0,0,64,64).data;
          let intersection=0,union=0,filled=0;
          for(let k=3;k<pixels.length;k+=4){
            const a=pixels[k]>=100,b=prev?.[k]>=100;
            if(a)filled++;
            if(a&&b)intersection++;
            if(a||b)union++;
          }
          if(!filled)throw Error('No visible pixels '+name+' '+i);
          if(prev)comparisons.push({angle,level:i,iou:intersection/union});
          prev=pixels;
          scene.remove(obj);obj.dispose();
        }
      }
      out[name]={png:canvas.toDataURL(),comparisons,triangles:levels.map(g=>(g.index||g.attributes.position).count/3)};
    }
    return out;
  });
  if(errors.length)throw Error(errors.join("\n"));
  for(const [name,row] of Object.entries(results)){
    writeFileSync(path.join(dir,name+'.png'),Buffer.from(row.png.split(',')[1],'base64'));
    delete row.png;
  }
  writeFileSync(path.join(dir,'tiers.json'),JSON.stringify(results,null,2));
  writeFileSync(path.join(dir,'index.html'),gallery(results));
  assert.ok(Object.keys(results).length>=74);
  // Silhouette intersection over union over a full turn. Guard both
  // switches, especially a refrigerator that vanished into a white heap.
  for(const name of ['bag_pile2','bag_pile3','rubble2','mega0','mega1','mega2','mega_burnt0','mega_burnt1']){
    const {comparisons,triangles}=results[name];
    assert.equal(triangles.length,3,name);
    assert.ok(triangles[2]<=50,name);
    for(const level of [1,2]){
      const samples=comparisons.filter(c=>c.level===level);
      assert.equal(samples.length,10);
      const mean=samples.reduce((s,c)=>s+c.iou,0)/samples.length;
      const threshold=level===1 ? .60 : name.startsWith('mega') ? .77 : name==='rubble2' ? .50 : .60;
      assert.ok(mean>=threshold,name+' tier '+level+' overlap '+mean);
    }
  }
  console.log(Object.keys(results).length,'furniture models');
  for(const [key,value] of Object.entries(results)) if(value.comparisons.length&& !key.startsWith('paletto'))
    console.log(key,value.comparisons.map(x=>x.iou.toFixed(2)).join(' '));
}finally{await browser.close()}

function gallery(results) {
  const entries=Object.entries(results);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Palermo Drive · Street furniture</title>
<style>
body{margin:0 auto;max-width:1280px;padding:24px 4%;color:#15372e;background:#f6f3ec;font:16px/1.45 system-ui}
h1{margin-bottom:0;font-size:clamp(30px,5vw,60px);letter-spacing:-.045em}
nav{display:flex;gap:12px;align-items:center;flex-wrap:wrap;border-bottom:1px solid #829c93;padding:12px 0;position:sticky;top:0;background:#f6f3ec}
input{width:min(100%,240px);box-sizing:border-box;padding:10px;font:inherit;border:1px solid #829c93;border-radius:6px}
main{display:grid;gap:24px 18px;grid-template-columns:repeat(auto-fill,minmax(min(100%,365px),1fr))}
article{min-width:0}h2{margin:18px 0 6px;font-size:18px}
img{display:block;width:100%;height:auto;border-radius:6px}
footer{display:grid;grid-template-columns:repeat(3,1fr);font-size:14px;padding-top:6px;text-align:center}
</style><h1>Street furniture</h1>
<p>Two angles per model, framed to the closest version. Each column shows a distinct geometry and its triangle count. The distant versions are enlarged for inspection. The supermarket sign shows its frame here. Each shop adds its own sign face in the game.</p>
<nav><input type="search" aria-label="Search models" placeholder="Search models"><label><input type="checkbox"> Multiple levels only</label><output></output></nav>
<main>${entries.map(([name,row])=>`<article data-levels="${row.triangles.length}"><h2>${name}</h2>
<a href="${name}.png"><img loading="lazy" width="576" height="384" src="${name}.png" alt="${name} at each level"></a>
<footer>${row.triangles.map((t,i)=>'<span>'+(!i?'Close':i===row.triangles.length-1?'Far':'Mid')+' · '+t+'</span>').join('')}</footer></article>`).join('')}</main>
<script>
const [search,multi]=document.querySelectorAll('input'),items=document.querySelectorAll('article');
function update(){
  let n=0;
  for(const card of items){
    card.hidden=(multi.checked&&card.dataset.levels==='1')||!card.querySelector('h2').textContent.includes(search.value.trim().toLowerCase());
    if(!card.hidden)n++;
  }
  document.querySelector('output').textContent=n+' / '+items.length;
}
search.oninput=multi.onchange=update;update();
</script></html>`;
}
