// node tools/tests/river-strip.mjs [previous-bridges.js]
// Exercise the generated centre lines, including broken channels, in isolation.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const require=createRequire(path.resolve('tools/build/package.json'));
const THREE=await import('../build/node_modules/three/build/three.module.js');
const {channelClearance}=await import('../../src/props/channel-clearance.js');
assert.equal(channelClearance({}),null);
const viaOreto=channelClearance(JSON.parse(fs.readFileSync('world/tiles/1_2.json','utf8')));
assert.ok(viaOreto(785,1483));
assert.ok(!viaOreto(805,1483));
const source=fs.readFileSync('src/roads/bridges.js','utf8');
function span(s,a,b){assert.ok(s.indexOf(b,s.indexOf(a))>s.indexOf(a)&&s.includes(a));return s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)))}
function build(s,old){
  const mesh=old ? span(fs.readFileSync('src/core/core.js','utf8'),'export class Buf {','\n}').replace('export ','')+'\n}' : '';
  const imports=old ? `
    class Grow extends Array {
      push3(...v){this.push(...v)}
      push2(...v){this.push(...v)}
      done(){return Float32Array.from(this)}
    }
    ${mesh}
    const matWater=null,matBed=null;
    ${span(s,'function quad(b,','// ---------- the road bridge')}` :
    "import {riverStrip} from './src/roads/river-strip.js'";
  const text=`import * as THREE from 'three';
    ${imports}
    const hh=Math.hypot;
    ${span(s,'const WATER_UP','function disposeMeshes')}
    ${span(s,'function addRiver','let matLamp')}
    let rawGround;
    export function draw(st,ground,g){rawGround=ground;addRiver(st,g)}`;
  const out=require('esbuild').buildSync({stdin:{contents:text,resolveDir:process.cwd()},platform:'node',format:'cjs',external:['three'],write:false,bundle:true});
  const mod={exports:{}};
  new Function('module','require',out.outputFiles[0].text)(mod,name=>name==='three'?THREE:require(name));
  return mod.exports.draw;
}
const draw=build(source,false), prior=process.argv[2]&&build(fs.readFileSync(process.argv[2],'utf8'),true);
const seen=new Set();
let tris=0,bytes=0;
const mats=new Set();
for(const file of fs.readdirSync('world/tiles').filter(n=>n.endsWith('.json'))){
  const text=fs.readFileSync('world/tiles/'+file,'utf8');
  if(!text.includes('"rv"'))continue;
  for(const rec of JSON.parse(text).structs||[]){
    if(!rec.rv||seen.has(rec.id))continue;
    seen.add(rec.id);
    const st={rec,chans:rec.rv.map((pts,i)=>({pts,bedY:rec.rf?.[i]||Array(pts.length/2).fill(2)}))};
    for(const ground of [()=>999,(x,z)=>Math.sin(x*.12+z*.04)>0?999:-999]){
      const g=new THREE.Group(),ref=new THREE.Group();
      draw(st,ground,g);prior?.(st,ground,ref);
      assert.equal(g.children.length,2);
      for(const [i,mesh] of g.children.entries()){
        const geo=mesh.geometry;
        mats.add(mesh.material);
        assert.ok(geo.attributes.uv.array.every(Number.isFinite));
        assert.ok(geo.attributes.position.array.every(Number.isFinite));
        if(prior)assert.deepEqual(geo.toNonIndexed().attributes.position.array,ref.children[i].geometry.attributes.position.array);
        if(ground.length===0){
          tris+=geo.index.count/3;
          bytes+=Object.values(geo.attributes).concat(geo.index).reduce((n,a)=>n+a.array.byteLength,0);
        }
      }
    }
  }
}
assert.equal(mats.size,2);assert.ok(seen.size>=28&&tris>5000&&bytes<tris*55);
console.log({crossings:seen.size,tris,bytes,oldBytes:tris*132,compared:!!prior});
