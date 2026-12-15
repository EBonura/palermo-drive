// node tools/tests/dock-tide.mjs
import assert from 'node:assert/strict';
import { BASIN, dockTide } from '../../src/city/dock-ground.js';
import { DataUtils } from '../build/node_modules/three/build/three.module.js';
const n=400,data=new Uint16Array(n*n);
let minimum=Infinity,samples=0;
for(let dz=0;dz<3;dz++) for(let dx=0;dx<3;dx++){
  const x0=320+16*dx,z0=-3152+16*dz;
  data.fill(DataUtils.toHalfFloat(-100));
  dockTide(data,n,x0,z0,3,DataUtils.toHalfFloat);
  for(let k=0;k<BASIN.length;k++){
    const [x,z]=BASIN[k],[u,v]=BASIN[(k+1)%BASIN.length];
    const steps=Math.ceil(10*Math.hypot(u-x,v-z));
    for(let q=0;q<steps;q++){
      const a=(x+(u-x)*q/steps-x0)/3-.5,b=(z+(v-z)*q/steps-z0)/3-.5;
      const i=Math.floor(a)+n*Math.floor(b),s=a%1,t=b%1;
      const d=j=>DataUtils.fromHalfFloat(data[j]);
      const value=(d(i)*(1-s)+d(i+1)*s)*(1-t)+(d(i+n)*(1-s)+d(i+n+1)*s)*t;
      minimum=Math.min(minimum,value);
      samples++;
    }
  }
}
assert.ok(minimum>.25,'seam in the rendered water at '+minimum);
data.fill(0);
dockTide(data,n,1600,-3000,3,DataUtils.toHalfFloat);
assert.ok(data.every(v=>v===0));
console.log({samples,minimum});
