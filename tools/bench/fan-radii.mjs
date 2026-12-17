// Compare the actual visibility marcher with and without empty-space skips.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFanGrid} from '../../src/render/fan-grid.js';
const src = readFileSync(new URL('../../src/render/engine-lean.js',import.meta.url),'utf8');
const body = src.slice(src.indexOf('  function castFan('),src.indexOf('    st.steps = steps;'));
assert.ok(body.includes('const radius = clear[cell]'));
const make = new Function(`
  const EMPTY = -1e9, CELL = 4, NEAR_STEP = 4, FAR_STEP = 8, NEAR_R = 100,
    MAXR = 450, CD = 4*Math.SQRT2, EYE_R = 10, REC = 24, RAYS = 320,
    recN = new Int32Array(321), recD = new Float32Array(321*24), recS = recD.slice(),
    sTop = new Float32Array(321), sBot = sTop.slice();
  ${body}
    return steps;
  }
  return {castFan,recN,recD,recS};
`);
const reference=make(), fast=make();
const grid=createFanGrid(125,-1e9), none=new Uint8Array(grid.clear.length);
let seed=574, unskipped=0, skipped=0;
const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
const key=(x,z)=>x*100+z;
for (const density of [0,.002,.03,.35,1]) {
  const tiles=new Map();
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    if(!density || (i===0 && j===1)) continue;
    tiles.set(key(i,j),Float32Array.from({length:125*125},()=>random()<density ? random()*45 : -1e9));
  }
  grid.update(tiles,key,0,0);
  for(let i=0;i<120;i++){
    const angle=i<4?i*Math.PI/2:random()*Math.PI*2;
    const x=i<4?500:500+500*random(),z=i<4?996:500+500*random();
    const args=[grid.width,0,0,x,random()*70,z,0.5+random()*2,Math.sin(angle),Math.cos(angle),true];
    unskipped+=reference.castFan(grid.heights,none,...args);
    skipped+=fast.castFan(grid.heights,grid.clear,...args,grid.highest);
    assert.deepEqual(fast.recN,reference.recN);
    assert.deepEqual(fast.recD,reference.recD);
    assert.deepEqual(fast.recS,reference.recS);
  }
}
assert.ok(skipped<unskipped);
console.log('192,600 rays matched, samples',unskipped,'->',skipped);
