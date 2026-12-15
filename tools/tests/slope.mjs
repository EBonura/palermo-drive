import assert from 'node:assert/strict';
import { paintSlope } from '../../src/roads/slope.js';

function tile() {
  let data;
  paintSlope({
    createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; },
    putImageData(im) { data=im.data; }
  },512);
  return data;
}
const pixels=tile();
assert.deepEqual(pixels,tile(),'context restoration must recreate the texture');
let edges=[0,0],inside=[0,0],sums=[0,0,0],sq=0;
for(let y=0;y<512;y++) for(let x=0;x<512;x++){
  const i=(512*y+x)*4;
  assert.equal(pixels[i+3],255);
  for(let c=0;c<3;c++) sums[c]+=pixels[i+c];
  sq+=pixels[i]**2;
  const dx=Math.abs(pixels[i]-pixels[(512*y+((x+1)%512))*4]);
  const dy=Math.abs(pixels[i]-pixels[(512*((y+1)%512)+x)*4]);
  (x===511?edges:inside)[0]+=dx;
  (y===511?edges:inside)[1]+=dy;
}
const mean=sums.map(v=>v/(512*512));
const contrast=Math.sqrt(sq/(512*512)-mean[0]**2);
for(let i=0;i<2;i++) assert.ok(Math.abs(edges[i]*511/inside[i]-1)<.15,'visible seam');
for(let c=0;c<3;c++) assert.ok(Math.abs(mean[c]-[224,222,211][c])<2);
assert.ok(contrast>10 && contrast<15);
console.log({mean,contrast,edgeRatios:edges.map((v,i)=>v*511/inside[i])});
