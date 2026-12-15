// node tools/tests/asphalt-pack.mjs
import {createRequire,registerHooks} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const url=new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
globalThis.location={search:''};
const {packDetails,DL,DETAIL_LAYERS,DS}=await import('../../src/render/detail-tex.js');
const src=await require('sharp')('assets/textures/detail/palermo.png').ensureAlpha().raw().toBuffer();
const n=DS*DS*4, dst=new Uint8Array(n*DETAIL_LAYERS);
assert.equal(src.length,13*n);
packDetails(src,dst);
for (let k=0;k<DETAIL_LAYERS;k++){
  if(k===DL.asphalt)continue;
  const original=k===DL.earth?12:k;
  assert.ok(src.subarray(original*n,(original+1)*n).equals(dst.subarray(k*n,(k+1)*n)));
}
let max=0;
for(let i=0;i<n;i+=4){
  for(const [layer,channel] of [[6,0],[11,2]]){
    const j=DL.asphalt*n+i+channel,s=layer*n+i;
    assert.equal(dst[j],src[s]);
    assert.equal(dst[j+1],src[s+2]);
    max=Math.max(max,Math.abs((2*dst[j]+dst[j+1])/3-src[s+1]));
  }
}
console.log({maxGreenError:max,bytesSaved:src.length-dst.length});
assert.ok(max<=1);
