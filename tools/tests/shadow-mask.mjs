// Check the live engine loops without a WebGL context.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const src = readFileSync(new URL('../../src/render/engine-lean.js',import.meta.url),'utf8');
const section = (start, end) => {
  const a=src.indexOf(start), b=src.indexOf(end,a);
  assert(a >= 0 && b > a);
  return src.slice(a,b);
};
const collect = new Function('leaves','leafWords','leafGroup','groupOk', `
  const statics=[],always=[],ownDepth=()=>{};
  ${section('  function collectStatics()', '  // A single tree cell')}
  collectStatics();
  return statics;
`);
const leaves=[], words=[], groups=[], ok=[true,false,true];
let seed=411;
const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
for (let i=0;i<4097;i++){
  const managed=rand()<.9, visible=rand()<.22 || i%32===31;
  leaves.push({visible,castShadow:rand()<.7,id:i});
  groups.push(i%3);
  words[i>>>5] |= managed && !visible ? 0 : 1<<(i&31);
  if (i<100 || !(i%71)) check();
}
function check(){
  const got=collect(leaves,words,groups,ok);
  const want=leaves.filter((l,i)=>l.visible && l.castShadow && ok[groups[i]]);
  assert.deepEqual(got,want);
}
for(let pass=0;pass<40;pass++){
  ok[pass%3]=!ok[pass%3];
  for(let k=0;k<100;k++){
    const i=rand()*leaves.length|0;
    const l=leaves[i];
    l.visible=!l.visible;
    if (l.visible) words[i>>>5] |= 1<<(i&31);
    else words[i>>>5] &= ~(1<<(i&31));
  }
  check();
}

// All active and unused nodes must remain identical to full reduction.
const factory = new Function(`
  const RAYS=320, REC=24, recN=new Uint8Array(321), recD=new Float32Array(321*REC),
    recS=recD.slice(),sTop=new Float32Array(321),sBot=sTop.slice();
  ${section('  const TN =','  function hid(')}
  return {TN,buildTree,recN,recD,recS,sTop,sBot,trees:[tD1,tS1,tDL,tSL,tTop,tBot]};
`);
const {TN,buildTree,recN,recD,recS,sTop,sBot,trees}=factory();
for(let pass=0;pass<12;pass++){
  for(const array of [recN,recD,recS,sTop,sBot])
    for(let i=0;i<array.length;i++) array[i]=rand()*24;
  buildTree();
  for(const [k,tree] of trees.entries()){
    const reduce = k%2===0 ? Math.max : Math.min;
    for(let i=TN-1;i>0;i--) assert.equal(tree[i],reduce(tree[i*2],tree[i*2+1]));
  }
}
console.log('Shadow selection order and all six occlusion trees match full scans');
