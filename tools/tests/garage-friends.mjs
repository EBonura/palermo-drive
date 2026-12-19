// tools/release/withbrowser.sh node tools/tests/garage-friends.mjs [/tmp/friends]
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const { outputFiles }=require('esbuild').buildSync({
  stdin:{contents:readFileSync('src/garage/garage-friends.js','utf8')+'\nexport * as T from "three";',resolveDir:path.resolve('src/garage')},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,write:false,format:'iife',globalName:'garage',
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'}
});
const browser=await require('puppeteer-core').launch({headless:true,executablePath:process.env.PD_CHROME,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(String(e)));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.setRequestInterception(true);
  p.on('request',r=>{
    if(r.url().endsWith('garage.json'))return r.respond({contentType:'application/json',body:readFileSync('assets/peds/lpc/garage.json')});
    if(r.url().endsWith('garage.png'))return r.respond({contentType:'image/png',body:readFileSync('assets/peds/lpc/garage.png')});
    r.respond({contentType:'text/html',body:'<html></html>'});
  });
  for (const solid of [false,true]) {
  await p.goto('http://localhost/?driver='+(solid?'3d':'2d'));
  await p.addScriptTag({path:'palermo-data.js'});
  await p.addScriptTag({content:outputFiles[0].text});
  assert.deepEqual(errors,[]);
  const result=await p.evaluate(async(solid)=>{
    const {T,createFriends}=garage, friends=createFriends();
    const scene=new T.Scene(), cam=new T.OrthographicCamera(-3.7,3.7,1.45,-1.45,.1,60);
    scene.add(friends.group);scene.background=new T.Color(0xae975f);
    const renderer=new T.WebGLRenderer();renderer.setSize(740,290);
    for(let i=0;i<100&&!friends.group.children.length;i++)await new Promise(r=>setTimeout(r,20));
    const people=[];
    friends.group.traverse(m=>{ if (solid?m.isSkinnedMesh:m.material?.alphaTest) people.push(m); });
    if(people.length!==2)throw Error('Missing friends');
    const cells=[new Set(),new Set()], captures=[];
    let changes=0;
    for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]){
      cam.position.set(-.9+Math.sin(angle)*16,4,-2.5+Math.cos(angle)*16);cam.lookAt(-.9,.84,-2.5);
      for(const t of [0,4.4]){
        friends.update(t);
        renderer.render(scene,cam);
        const first=renderer.domElement.toDataURL();
        renderer.render(scene,cam);
        const next=renderer.domElement.toDataURL();
        if(first!==next)changes++;
        if(!angle)captures.push(first,next);
        people.forEach((m,i)=>{
          const {offset,repeat}=m.material.map;
          cells[i].add(solid ? m.skeleton.bones[4].rotation.x : [offset.x,offset.y,repeat.x].join(','));
        });
      }
    }
    const stats={calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,changes,
      textures:renderer.info.memory.textures,uv:people.map(m=>m.geometry.attributes.uv.version),sides:cells.map(s=>s.size)};
    friends.dispose();
    return {captures,stats,remaining:renderer.info.memory.textures};
  },solid);
  console.log(result.stats,result.remaining);
  if(process.argv[2])result.captures.forEach((s,i)=>writeFileSync(process.argv[2]+(solid?'-3d':'')+'-'+i+'.png',Buffer.from(s.split(',')[1],'base64')));
  assert.deepEqual(errors,[]);
  assert.equal(result.remaining,0);
  if (solid) {
    const {calls,triangles,sides,changes}=result.stats;
    assert.ok(calls<=7 && triangles>800 && triangles<=1150);
    assert.deepEqual(sides,[2,2]);
    assert.equal(changes,0);
  } else assert.deepEqual(result.stats,{calls:3,triangles:8,changes:0,textures:2,uv:[0,0],sides:[8,8]});
  }
} finally {await browser.close();}
