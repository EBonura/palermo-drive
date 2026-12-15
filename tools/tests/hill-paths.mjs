// node tools/tests/hill-paths.mjs
import { hillPaths, appendHillPaths } from '../../src/roads/hill-paths.js';
import assert from 'node:assert/strict';
import { readdirSync,readFileSync } from 'node:fs';

const path={k:'path',p:[5,20,30,60]};
for(const extra of [{quays:{}},{buildings:[{}]},{streets:{paving:[{}]}},{streets:{sand:[{}]}}])
  assert.equal(hillPaths({roads:[path],...extra}),null);
for(const extra of [{br:true},{tn:true},{k:'track'}])
  assert.equal(hillPaths({streets:{},roads:[{...path,...extra}]}),null);
for(const [x,count] of [[5,0],[50,1]]){
  const tile={roads:[path],streets:{},buildings:[{p:[x,25,x+2,25,x,28]}]};
  assert.equal(hillPaths(tile).length,count);
  assert.equal(hillPaths(tile),hillPaths(tile));
}

const counts=[];
let tiles=0,paths=0,tris=0,verts=0,ms=0,draws=0,maxGap=0;
for(const f of readdirSync('world/tiles').filter(x=>/^-?\d+_-?\d+\.json$/.test(x))){
  const t=JSON.parse(readFileSync('world/tiles/'+f));
  const roads=hillPaths(t);
  if(!roads?.length)continue;
  const [x,z]=f.slice(0,-5).split('_').map(k=>500*Number(k));
  const step=t.near?.s||5,n=1+500/step;
  // An irregular grid makes incorrect diagonal interpolation obvious.
  const pos=new Float32Array(3*(n*n+4*n));
  for(let i=0;i<n*n;i++)pos[3*i+1]=Math.sin(i*31)*8;
  const o={P:[],I:[],Cc:[],UV:[]};
  const start=performance.now();
  for(const _ of appendHillPaths(roads,pos,x,z,o,()=>false)){}
  ms+=performance.now()-start;
  assert.ok(o.I.length>0,f);
  assert.ok(o.P.length/3<=o.I.length/3+roads.length*3,f);
  assert.equal(o.P.length,o.Cc.length);
  assert.equal(o.UV.length*3,o.P.length*2);
  for(let i=0;i<o.I.length;i+=3){
    const a=o.I[i]*3,b=o.I[i+1]*3,c=o.I[i+2]*3,p=o.P;
    const u=((p[a]+p[b]+p[c])/3-x)/step,v=((p[a+2]+p[b+2]+p[c+2])/3-z)/step;
    const l=Math.floor(u),j=Math.floor(v),r=u-l,s=v-j,k=3*(j*n+l)+1;
    const y=r+s<=1 ? pos[k]+r*(pos[k+3]-pos[k])+s*(pos[k+3*n]-pos[k]) :
      pos[k+3*n+3]+(1-r)*(pos[k+3*n]-pos[k+3*n+3])+(1-s)*(pos[k+3]-pos[k+3*n+3]);
    const err=Math.abs((p[a+1]+p[b+1]+p[c+1])/3-y-.028);
    assert.ok(err<1e-5,f+' error '+err);
    maxGap=Math.max(maxGap,err);
  }
  tiles++; paths+=roads.length; tris+=o.I.length/3; verts+=o.P.length/3;
  counts.push([o.I.length/3,f]);
  if(!t.roads.some(r=>r.k==='track'))draws++;
}
console.log({tiles,paths,tris,verts,ms,draws,maxGap,peak:counts.sort((a,b)=>b[0]-a[0]).slice(0,3)});
assert.ok(tiles>60);
