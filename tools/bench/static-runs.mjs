import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { staticDrawer, groupBounds } from '../../src/render/static-runs.js';
import { staticWorldMatrices } from '../build/draw-cache.mjs';
import { Matrix3, Matrix4 } from '../build/node_modules/three/build/three.module.js';

const src = readFileSync(new URL('../build/node_modules/three/build/three.module.js', import.meta.url), 'utf8');
const patch = staticWorldMatrices(src);
const update = new Function('Matrix3','Matrix4',
  patch.slice(patch.indexOf('const pdIdentity'), patch.indexOf('function renderObject(',patch.indexOf('const pdIdentity'))) +
  'return (object,camera)=>{let pdStamp = 0;' + patch.slice(patch.indexOf('if (!object.matrixAutoUpdate && object.matrixWorld.equals(pdIdentity))'),
  patch.indexOf('object.normalMatrix.getNormalMatrix( object.modelViewMatrix );') + 'object.normalMatrix.getNormalMatrix( object.modelViewMatrix );'.length) + '}}')(Matrix3,Matrix4);
const obj={modelViewMatrix:new Matrix4(), normalMatrix:new Matrix3()};
for(let i=0;i<512;i++){
  const eye=new Matrix4().makeRotationY((i>>2)*0.17).setPosition(0,5,i>>2);
  obj.matrixAutoUpdate=!!(i%3);
  obj.matrixWorld=i%5 ? new Matrix4() : new Matrix4().makeScale(1,2,-3);
  const mv=new Matrix4().multiplyMatrices(eye,obj.matrixWorld);
  update(obj,{matrixWorldInverse:eye});
  assert.ok(obj.modelViewMatrix.equals(mv));
  assert.ok(obj.normalMatrix.equals(new Matrix3().getNormalMatrix(mv)));
}
let multi=0, calls=[], ext={multiDrawElementsWEBGL(m,c,k,t,o,j,n){
  multi++;for(let i=0;i<n;i++)calls.push([m,c[k+i],t,o[j+i]]);
}};
const drawer=staticDrawer({getExtension:()=>ext},(...args)=>calls.push(args),true);
const runs={firsts:Int32Array.of(0,12,36,72),counts:Int32Array.of(3,6,12,3)};
for(const bytes of [1,2,4,4]){
  for(let n=1;n<=4;n++){
    calls=[];runs.n=n;drawer.submit(4,123,bytes,runs);
    assert.deepEqual(calls,Array.from({length:n},(_,i)=>[4,runs.counts[i],123,runs.firsts[i]*bytes]));
  }
  if(bytes===4){ext=null;drawer.reset();}
}
assert.equal(multi,2);
const code=readFileSync(new URL('../../src/render/engine-lean.js',import.meta.url),'utf8');
const pick=new Function('groupBounds','api','test','outsideView',
  'const BOX=6,st={};let frameNo=0;return '+code.slice(code.indexOf('function pickRuns('),code.indexOf('// ---------- each frame, after')))(groupBounds,{},(B,q)=>B[q+2]<0?2:0,(B,q)=>B[q+2]<0);
for(let n=24;n<512;n++){
  const f=new Float32Array(n*6), start=new Int32Array(n), count=new Int32Array(n).fill(3), visible=[];
  for(let i=0;i<n;i++){
    const x=(i%31)-17;
    f.set([x,-1,x+1,2,3,-2],i*6);start[i]=3*i;
    if(x+1>=0)visible.push(i);
  }
  const r={start,count,firsts:[],counts:[]};
  pick([0,0,1,1,1,0],0,f,r);
  assert.deepEqual(r.firsts.flatMap((a,i)=>Array.from({length:r.counts[i]/3},(_,j)=>a/3+j)),visible);
}
console.log('Static transforms, ordered draws, extension fallback and 488 partial-group layouts passed.');

// Run the generated Three call site and the lean path together. Every
// draw must see its own values, even after camera motion or an unstamped draw.
const uniforms = {}, uploaded = {};
let writes = 0, draws = 0;
for (const name of ['modelViewMatrix','normalMatrix','modelMatrix']) {
  uniforms[name] = { setValue(_, matrix) { uploaded[name] = matrix.clone(); writes++; } };
}
const makeQuick = new Function('map','tail','reuseFirst','noBR',`
  const gl0={}, prog={}, epoch=1, fresh=()=>true, noMBR=undefined;
  const props={get:()=>({currentProgram:{program:prog,getUniforms:()=>({map})}})};
  let runU=false, uMV,uN,uM,runMat;
  ${code.slice(code.indexOf('let runView ='),code.indexOf('// The draw itself,'))}
  return (ob,view,first)=>{
    if(first){startMatrices(ob,view);return true;}
    ob._leanDraw={geo:null,prog,life:{epoch}};
    return quick(null,{},ob,null,null,view);
  }`);
const checkedDraw = (_, ob)=>{
    draws++;
    assert.ok(uploaded.modelViewMatrix.equals(ob.modelViewMatrix));
    assert.ok(uploaded.normalMatrix.equals(ob.normalMatrix));
    assert.ok(uploaded.modelMatrix.equals(ob.matrixWorld));
  };
const quick=makeQuick(uniforms,checkedDraw,false);
const render = new Function('Matrix3','Matrix4','_this',`
  const _nodesHandler=null, DoubleSide=2;
  ${patch.slice(patch.indexOf('const pdIdentity'),patch.indexOf('function countLightProbeGrids('))}
  return renderObject;`)(Matrix3, Matrix4, {renderBufferDirect(c,s,g,m,o,grp,view){assert.ok(quick(o,view));}});
const cam={matrixWorldInverse:new Matrix4()};
const draw=()=>render(obj,null,cam,null,{onBeforeRender(){}},null);
obj.matrixWorld.identity(); obj.matrixAutoUpdate=false;
obj.onAfterRender=obj.onBeforeRender=()=>{};
for(let i=0;i<100;i++)draw();
assert.equal(writes,3);
cam.matrixWorldInverse.makeRotationY(0.4);
draw();draw();
obj.matrixWorld.makeTranslation(3,2,1);
draw();
obj.matrixWorld.identity();
draw();draw();
quick(obj,undefined);
draw();
assert.equal(draws,107);
assert.equal(writes,18);
console.log('107 draws matched with 18 matrix calls instead of 321');

// Emulate the normal and stand-in Three paths, then draw their neighbours.
// Repeated material switches must not accidentally reuse an old view.
for (const enabled of [false,true]) {
  const direct=makeQuick(uniforms,checkedDraw,enabled,obj.onBeforeRender);
  writes=draws=0;
  for(let i=0;i<100;i++){
    obj.modelViewMatrix.makeTranslation(i,1,0);
    for(const k in uniforms) uploaded[k]=(k==='modelMatrix'?obj.matrixWorld:obj[k]).clone();
    direct(obj,i+1,true);
    direct(obj,i+1);
  }
  assert.equal(draws,100);
  assert.equal(writes,enabled?0:300);
  // A camera change, a dynamic object, and a draw without a view stamp.
  obj.modelViewMatrix.makeTranslation(3,4,5);
  direct(obj,101);direct(obj,0);direct(obj,undefined);
  assert.equal(writes,enabled?9:309);
  const original=obj.onBeforeRender;
  obj.onBeforeRender=()=>{};
  direct(obj,102,true);
  obj.onBeforeRender=original;
  direct(obj,102);
  assert.equal(writes,enabled?12:312);
}
console.log('100 static material pairs matched, saving 300 redundant matrix setter calls');
