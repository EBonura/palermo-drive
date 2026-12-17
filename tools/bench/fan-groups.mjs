// Grouping must preserve the exact visible part list, even with partial
// groups, uneven wall depths, a pitched view and a camera inside the box.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groupBounds } from '../../src/render/static-runs.js';

const src = readFileSync(new URL('../../src/render/engine-lean.js', import.meta.url), 'utf8');
const section = (a,b) => src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const makeFan = new Function('fx','fz','camY','X','useHierarchy',`
  const RAYS=320, REC=24, camX=0, camZ=0;
  ${section('  const recD =','  const _c =')}
  ${section('  const sTop =','  const topA =')}
  ${section('  const TN =','  function outsideView(')}
  ${section('  function fanTest(', '  function verdict(')}
  useTree=useHierarchy;
  return {recD,recS,recN,sTop,sBot,buildTree,fanTest};
`);
let seed=17, hidden=0, seen=0;
const random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
for(let k=0;k<400;k++){
  const yaw=random()*6.28, pitch=random()*2-1;
  const fan=makeFan(Math.sin(yaw),Math.cos(yaw),random()*45,0.3+random()*2,!!(k%2));
  for(let ray=0;ray<=320;ray++){
    fan.sTop[ray]=pitch+0.5;
    fan.sBot[ray]=pitch-0.5;
    const n=fan.recN[ray]=Math.floor(random()*5)+(k%3);
    for(let i=0;i<n;i++){
      fan.recD[ray*24+i]=10+random()*20+i*32;
      fan.recS[ray*24+i]=random()*0.35+i*0.4-0.2;
    }
  }
  fan.buildTree();
  const parts=new Float32Array((201+k%8)*6);
  let x,z;
  for(let i=0;i<parts.length;i+=6){
    if(i%48===0){ x=random()*500-250; z=random()*500-250; }
    const a=x+random()*30,b=z+random()*30,y=random()*20;
    parts.set([a,b,a+random()*12,b+random()*12,y+random()*30,y],i);
  }
  const groups=groupBounds(parts);
  for(let j=0;j<groups.length;j+=6){
    const group=fan.fanTest(groups,j);
    if(group===1) hidden++;
    for(let i=j*8;i<Math.min(parts.length,j*8+48);i+=6){
      if(fan.fanTest(parts,i)===0){ seen++; assert.equal(group,0); }
    }
  }
}
assert.ok(hidden>100 && seen>100);
console.log('10,400 groups checked.',hidden,'occluded.',seen,'visible parts preserved.');
