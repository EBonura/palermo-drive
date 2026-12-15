// tools/release/withbrowser.sh node tools/perf/foro-posts.mjs <local build> <output folder> [hour]
// Matched shoreline views and a census of the live instancing buffers.
import { surfaceSurvey } from './foro-surface.mjs';
import { FIB } from '../../src/props/foro-paletti.js';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const [root,out,hour='13'] = process.argv.slice(2);
const plain=process.argv.includes('--plain');
const separate=plain || process.argv.includes('--baseline');
assert.ok(root && out && +hour>=0 && +hour<24,'Expected build, screenshot directory and hour');
await mkdir(out,{recursive:true});
const {server,port} = await startServer(path.resolve(root),'');
let browser;
try {
  browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,
    args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const p = await browser.newPage(), errors=[];
  p.on('console',m=>{ if(m.type()==='error' && /shader|WebGL/i.test(m.text())) errors.push(m.text().slice(-600)); });
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if (r.status()>=400) errors.push([r.url(),r.status()]);});
  await p.setViewport({width:1152,height:648,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?'+(plain?'detail=off&':'')+(process.argv.includes('--local')?'localmasks&':'')+'time='+Number(hour)+'&weather=clear&keepgeo&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=1048,-180,3.14');
  await p.waitForFunction(()=>window.game?.markets && !document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(resolve=>setTimeout(resolve,3200));
  for (const [id,...pose] of [
    ['close',1073.9,-193.2,1.18,1.72,.56,57],
    ['shore',1073.9,-193.2,2.3,4,2,62],
    ['road',1073.9,-193.2,4.5,-9,14,60]
  ]) {
    const sample = await p.evaluate(async ([x,z,h,dx,dz,f])=>{
      const y=game.groundY(x,z);
      game.filmCam=cam=>{
        cam.position.set(x+dx,y+h,z+dz);
        cam.lookAt(x,y+(h>2?1.2:.48),z); cam.near=.2; cam.fov=f; cam.updateProjectionMatrix();
      };
      const frames=[],calls=[],triangles=[];
      let prev;
      for(let i=0;i<254;i++){
        const now=await new Promise(requestAnimationFrame);
        if(i>=44){
          frames.push(now-prev);
          calls.push(game.renderer.info.render.calls);
          triangles.push(game.renderer.info.render.triangles);
        }
        prev=now;
      }
      const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
      return {fps:1000*frames.length/frames.reduce((a,b)=>a+b),slow:frames.filter(x=>x>25).length,
        calls:median(calls),triangles:median(triangles)};
    },pose);
    console.log(id,sample);
    await p.screenshot({path:path.join(out,id+'.jpg'),quality:95});
  }
  if(process.argv.includes('--surface')){
    const survey=await p.evaluate(surfaceSurvey,FIB);
    console.log(survey);
    assert.equal(survey.misses,0);
    assert.equal(survey.parts,2);
    assert.equal(survey.samples,2160);
    assert.deepEqual(survey.below,[]);
    assert.deepEqual(survey.offRoad,[]);
  }
  const expected={};
  for(let i=0;i<FIB.length;i+=2){
    const key=[Math.fround(FIB[i]),Math.fround(FIB[i+1])].join(',');
    const pick=((i*2654435761)>>>0)%997;
    expected[key]=((i*1327104081)>>>0)%997%3 ? pick%5 : 5+pick%6;
  }
  const audit=await p.evaluate((baseline,expected,requireLevels)=>{
    const slots=new Set(), designs=new Set(), meshes=new Set();
    let count=0;
    game.scene.traverse(o=>{
      if(!o.isInstancedMesh || !o.name.startsWith('prop_paletto'))return;
      const levels = o.userData.streetLevels;
      meshes.add((levels?.[0] || o.geometry).uuid);
      if (levels) {
        const sizes = levels.map(g => g.index.count/3);
        if (sizes.join() !== '175,175,175,77,35,35') throw Error('Unexpected post levels '+sizes);
        for (const g of new Set(levels)) {
          const { color, uv, position } = g.attributes;
          if (!uv || uv.count !== position.count) throw Error('Missing glaze coordinates');
          const slots = new Set();
          for (let j=0;j<color.count;j++) slots.add(Math.round(color.getY(j)/color.getX(j)));
          if ([...slots].sort().join() !== '0,1,2,3') throw Error('Missing paint sector');
        }
      } else if (requireLevels) throw Error('Post detail levels disabled');
      for(let i=0;i<o.count;i++){
        const m=o.instanceMatrix.array, k=i*16;
        const key=[m[k+12],m[k+14]].join(',');
        slots.add(key);
        const v=baseline ? Number(o.name.slice('prop_paletto'.length)) : o.instanceColor.getX(i)/4;
        if(!Number.isInteger(v)||v<0||v>10)throw Error('Invalid palette offset');
        if(expected[key]!==v) throw Error('Design changed at '+key+' to '+v+' expected '+expected[key]);
        designs.add(v);
        count++;
      }
    });
    return {count,unique:slots.size,designs:designs.size,meshes:meshes.size};
  },separate,expected,process.argv.includes('--levels'));
  console.log(audit);
  assert.equal(audit.unique,FIB.length/2);
  assert.equal(audit.count,audit.unique);
  assert.equal(audit.designs,11);
  assert.equal(audit.meshes,separate ? 11 : 1);
  // Hit perpendicular to the row. Only the central post should tilt,
  // even when its immediate neighbours live in the same instance buffer.
  const tilted=await p.evaluate(()=>{
    const {phys}=window.__props;
    const posts=new Set();
    for(const cell of phys.grid.values()) for(const c of cell)
      if(c?.model?.startsWith('paletto') && !c.dead && c.im) posts.add(c);
    const near=[...posts].filter(c=>Math.hypot(c.x-1073.9,c.z+193.2)<1.65);
    if(near.length!==3) throw Error('Expected three adjacent posts');
    const c=near.find(c=>Math.hypot(c.x-1073.9,c.z+193.2)<.05);
    const nx=.82,nz=-.57;
    phys.collidePlayer({x:c.x+nx*1.4,z:c.z+nz*1.4,th:Math.atan2(nx,nz),vx:-nx*10,vz:-nz*10,vf:10,vy:0});
    for(let i=0;i<120;i++)phys.stepLoose(1/120);
    phys.flush(game.camera.position);
    return [c,...near.filter(o=>o!==c)].map(o=>o.im.instanceMatrix.array[16*o.i+5]<.95);
  });
  console.log({tilted});
  assert.deepEqual(tilted,[true,false,false]);
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  server.close();
}
