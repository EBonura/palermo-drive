import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
globalThis.location={search:''};
const {createNotes}=await import('../../src/streetlife/pub-notes.js');
const T=await import('three');
let painted=0, disposed=0;
function atlas(){
  const map=new T.Texture();
  map.addEventListener('dispose',()=>disposed++);
  painted++;
  return map;
}
const scene=new T.Scene();
const one=createNotes(scene,{atlas}), two=createNotes(scene,{atlas}), three=createNotes(scene,{atlas:()=>atlas()});
assert.equal(painted,2);
assert.equal(scene.children.length,3);
const mesh=scene.children[0], g=mesh.geometry;
function tick(level){
  one.update(1/60,level,50,3,-5,1,0);
  assert.equal(mesh.visible,one.alive>0);
  assert.equal(g.instanceCount,one.alive);
  if(one.alive)for(const name of ['iA','iCol','iPos']){
    const attr=g.attributes[name];
    assert.equal(attr.updateRanges.length,1);
    assert.equal(attr.updateRanges[0].count,attr.itemSize*one.alive);
    for(let i=0;i<one.alive;i++)assert.ok(Number.isFinite(attr.getX(i)));
  }
}
for(let i=0;i<900;i++)tick(1);
assert.ok(one.alive>=2&&one.alive<=10);
for(let i=0;i<300;i++)tick(0);
assert.equal(one.alive,0);
const v=g.attributes.iA.version;
tick(0);
assert.equal(g.attributes.iA.version,v);
one.dispose();one.dispose();
assert.equal(disposed,0);
two.dispose();three.dispose();
assert.equal(disposed,2);
assert.equal(scene.children.length,0);
console.log('Note instance counts, upload ranges and atlas lifetimes passed');
