import assert from 'node:assert/strict';
import fs from 'node:fs';
const code=fs.readFileSync('src/render/engine-lean.js','utf8');
const body=code.slice(code.indexOf('const SUB_MIN'),code.indexOf('  function boxStep()'));
const subBoxes=Function('const BOX=6,KEEP_ORDER=false,on={parts:true},st_={subs:0};'+body+';return subBoxes')();
for (const [x0,z0] of [[-4000,-4500],[-500,0],[0,-500],[0,0],[2500,1500]]) {
 const p=[],t=[],n=201;
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const i=z*n+x;
  p.push(x0+x*2.5,Math.sin(i)*8,z0+z*2.5);
  if(z<n-1&&x<n-1)t.push(i,i+n,i+1,i+1,i+n,i+n+1);
 }
 for(let z=0;z<n-1;z++){
  const i=z*n+n-1,h=p.length/3;
  p.push(x0+500,-21,z0+z*2.5,x0+500,-21,z0+(z+1)*2.5);
  t.push(i,i+n,h,h,i+n,h+1);
 }
 // Crossing cells and negative grid lines require true vertex bounds.
 t.push(0,n*n-1,n+1);
 const index={array:new Uint16Array(t),count:t.length,onUpload(fn){this.onUploadCallback=fn},onUploadCallback(){}};
 const u={cut:true,tris:t.length/3,leanBox:[x0,z0,x0+500,z0+500,8,-21]};
 const mesh={geometry:{attributes:{position:{array:new Float32Array(p),itemSize:3}},index,groups:[],drawRange:{start:0,count:Infinity}},userData:u,matrixWorld:{elements:[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]}};
 for(let n=0;n<1000&&!u.leanSub;n++)subBoxes(mesh,701);
 assert.equal(u.leanSub.length,6*100);
 let cursor=0;
 const had=new Map();
 for(let o=0;o<t.length;o+=3){
  const k=t[o]+65536*t[o+1]+2**32*t[o+2];
  had.set(k,(had.get(k)||0)+1);
 }
 const F=u.leanSub,R=u.leanRuns,a=index.array;
 for(let q=0;q<100;q++) {
   assert.equal(cursor,R.start[q]);
   const off=6*q;
   for(let i=0;i<R.count[q];i+=3){
    const k=a[cursor]+65536*a[cursor+1]+2**32*a[cursor+2];
    assert(had.get(k)>0);
    had.set(k,had.get(k)-1);
    for(let v=0;v<3;v++){
      const j=a[cursor++]*3;
      assert(p[j]>=F[off] && p[j]<=F[off+2]);
      assert(p[j+2]>=F[off+1] && p[j+2]<=F[off+3]);
      assert(p[j+1]>=F[off+5]-1e-6 && p[j+1]<=F[off+4]+1e-6);
    }
   }
 }
 assert.equal(cursor,t.length);
 assert([...had.values()].every(n=>n===0));
 console.log(x0,z0,cursor/3, 'all triangles present once, full bounds, no gaps');
}
