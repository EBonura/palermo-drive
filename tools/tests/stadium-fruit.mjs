import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
const url=new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
const T=await import('three');
const {createFruit}=await import('../../src/stadium/stadium-fruit.js');
const {PITCH_Y}=await import('../../src/stadium/stadium-ground.js');
globalThis.document={createElement:()=>({classList:{add(){},remove(){}},style:{setProperty(){}}}),head:{appendChild(){}},body:{appendChild(){}}};
let seed=901;
Math.random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
const scene=new T.Scene(),camera=new T.PerspectiveCamera();
const car={x:0,z:0,vx:0,vz:0,th:0};
const game=createFruit({scene,camera,car,groundY:()=>PITCH_Y,getRadio:()=>null,seats:()=>[[0,PITCH_Y+10,-35],[21,PITCH_Y+4,-10]]});
const mesh=scene.children[0],hash=createHash('sha256');
let visible=0,submitted=0,total=0;
for(let f=0;f<5400;f++){
  if(f%150===0)game.anger(.55);
  if(f===1600)for(let i=0;i<24;i++)game.debug.lob(0);
  game.update(1/60,f<5000);
  const n=game.debug.stats.live;
  assert.equal(mesh.visible,n>0);
  if(!mesh.visible)continue;
  visible++; submitted+=mesh.count;
  let active=0;
  for(let i=0;i<mesh.count;i++){
    if(!mesh.instanceMatrix.array[i*16+5])continue;
    active++;
    for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
      const row=a.array.subarray(i*a.itemSize,(i+1)*a.itemSize);
      hash.update(row);
    }
  }
  assert.equal(active,n);
  total+=active;
}
const digest=hash.digest('hex');
console.log({visible,submitted,total,digest,hits:game.debug.stats.hits});
assert.ok(!mesh.visible && game.debug.stats.hits>0);
assert.equal(submitted,total);
assert.equal(mesh.count,0);
// All live matrix and colour rows in draw order before compaction.
assert.equal(digest,'eac514febf39f7971d77ada13c11a4984b32903c6e4cf8afb9b6f90ee0fdbe76');
