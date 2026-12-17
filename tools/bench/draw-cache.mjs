// Exercise the actual bundled Three helpers against their upstream equivalents.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {cacheAttributeVersions, cacheViewLights} from '../build/draw-cache.mjs';

const src = readFileSync(new URL('../build/node_modules/three/build/three.module.js', import.meta.url), 'utf8');
const patched = cacheAttributeVersions(cacheViewLights(src));
assert.ok(patched.includes('pdLightView') && patched.includes('pdOwner'));
function buffers(text) {
  const start = text.indexOf('function WebGLAttributes');
  const code = text.slice(text.includes('const pdOwner') ? text.indexOf('const pdOwner') : start,
    text.indexOf('\n}',start)+2);
  const create = new Function(code+';return WebGLAttributes')();
  const log = [];
  function context(id) {
    return create({
      createBuffer:()=>({}), bindBuffer(){}, bufferData(){log.push(id+' new')},
      bufferSubData(){log.push(id+' update')}, deleteBuffer(){log.push(id+' delete')}
    });
  }
  const a=context(1), b=context(2);
  const position={version:0,array:new Float32Array(9),updateRanges:[],onUploadCallback(){}};
  const shared={isInterleavedBufferAttribute:true,data:position};
  for(const renderer of [a,b,a,context(3)]) {
    renderer.update(position,1);
    renderer.update(shared,1);
    position.version++;
    renderer.update(shared,1);
    assert.equal(renderer.get(position).version,position.version);
    renderer.remove(shared);
    renderer.update(position,1);
  }
  const external={version:1,isGLBufferAttribute:true,buffer:{}};
  a.update(external,1);
  external.buffer={}; external.version++;
  a.update(external,1);
  assert.equal(a.get(external).buffer,external.buffer);
  return log;
}
assert.deepEqual(buffers(patched),buffers(src));
function equality(text) {
  return new Function(text.slice(text.indexOf('function arraysEqual('),text.indexOf('function copyArray('))+';return arraysEqual')();
}
const eq=equality(patched), ref=equality(src);
for (const size of [0,3,4,9,16,27]) {
  const a=Array.from({length:size},(_,i)=>i);
  assert.ok(eq(a,a.slice()));
  for(let i=0;i<size;i++) for(const value of [NaN,-1,0.00000001,Infinity]) {
    const b=a.slice();b[i]=value;assert.equal(eq(a,b),ref(a,b));
  }
}
console.log('Matrix checks, buffer updates, sharing, disposal and renderer replacement matched Three');

// Alternate programs within one view, change the camera, then mix in a
// custom shader. The next regular draw must restore the shared lights.
const body = patched.match(/const sharedLights = [\s\S]*?lightView : -1;/)[0];
const refresh = new Function('p_uniforms','lightView','material','refreshLights',
  'let result; const m_uniforms={}, markUniformsLightsNeedsUpdate=(_,v)=>result=v;'+body+'return result');
const a={}, b={};
assert.equal(refresh(a,1,{},true),true);
assert.equal(refresh(b,1,{},true),true);
assert.equal(refresh(a,1,{},true),false);
assert.equal(refresh(a,2,{},true),true);
assert.equal(refresh(a,2,{isShaderMaterial:true},true),true);
assert.equal(refresh(a,2,{},true),true);
assert.equal(refresh(a,2,{},false),false);
console.log('Lighting changed on new views and custom shader switches');

import {projectDepth} from '../build/draw-cache.mjs';
import {Matrix4,Vector4} from '../build/node_modules/three/build/three.module.js';
const projected = projectDepth(src);
assert.ok(projected.includes('object._pdReleased === geometry'));
const transform = projected.match(/_vector4\.applyMatrix4\( object\.matrixWorld \);\s+const pdZ[^;]+;\s+_vector4.z = [^;]+;/)[0];
const depth = new Function('_vector4','object','_projScreenMatrix',transform+'return _vector4.z;');
for (let i=0; i<10000; i++) {
  const v=new Vector4(i%307,3-i,i*0.05,1);
  const matrixWorld = new Matrix4().makeRotationY(i/32).setPosition(70,-42,i);
  const camera = new Matrix4().makePerspective(-1,1,1,-1,0.1,5000).multiply(new Matrix4().makeRotationX(i/17));
  assert.equal(depth(v.clone(),{matrixWorld},camera),v.applyMatrix4(matrixWorld).applyMatrix4(camera).z);
}
console.log('10,000 depth projections matched the original sort key');

import {cacheFrameMarks} from '../build/draw-cache.mjs';
function frames(source) {
  const start = source.indexOf('function WebGLObjects( ');
  const make = new Function(source.slice(start,source.indexOf('\n}',start)+2)+';return WebGLObjects')();
  const log = [], info={render:{frame:0}};
  const init = id => make({}, {get:(_,g)=>g,update:g=>log.push([id,g.id])},
    {update:a=>log.push([id,a]),remove(){}}, {}, info);
  const a=init(1), b=init(2), geometry={id:'shared'};
  const one={geometry,isInstancedMesh:true,instanceMatrix:'m',instanceColor:'c',hasEventListener:()=>true};
  const two={...one,instanceMatrix:'m2',instanceColor:null};
  const skin={geometry,isSkinnedMesh:true,skeleton:{update:()=>log.push('skeleton')}};
  for (let i=0;i<100;i++) {
    info.render.frame++;
    for (const renderer of [a,b,a]) for(const o of [one,skin,two,skin,one]) renderer.update(o);
    if (i%7===0) { a.dispose(); a.update(two); }
    if (i%3===0) one.geometry={id:i};
  }
  return log;
}
assert.notEqual(cacheFrameMarks(src),src);
assert.deepEqual(frames(cacheFrameMarks(projected)),frames(projected));
