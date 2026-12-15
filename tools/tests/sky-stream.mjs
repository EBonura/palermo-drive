import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') {
      return { url: threeUrl.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const THREE = await import(threeUrl.href);
// Simulate slow network completions, without depending on a browser cache.
globalThis.document = {};
globalThis.location = {search:''};
let now=0;
globalThis.performance={now:()=>now};
const requests=[];
THREE.TextureLoader.prototype.load=function(url,done,progress,fail) {
  const texture=new THREE.Texture();
  const request={name:url.split('/').pop(),finish:()=>done(texture),fail,texture,disposed:0};
  texture.addEventListener('dispose',()=>request.disposed++);
  requests.push(request);
  return texture;
};
const {cassaroContact,cassaroVehicle}=await import('../../src/render/cassaro.js');
const shader={uniforms:{},fragmentShader:''};
cassaroVehicle(shader);
const {uSkyOrigin:origin,uCassaro:sky}=shader.uniforms;
function visit(x,n=7,z=0){
  while(n--) cassaroContact({x,z},null,true);
}
visit(0,6);
assert.equal(requests.length,0);
visit(0,1);
requests[0].finish();
assert.equal(requests[0].name,'0_0.webp');
visit(534);
assert.equal(requests.length,1);
visit(550);
visit(500);
visit(560);
assert.equal(requests.length,2,'returning to the same boundary requested a second copy');
assert.equal(requests[1].name,'1_0.webp');
visit(-1000);
requests[1].finish();
assert.equal(requests[1].disposed,1);
assert.equal(sky.value,requests[0].texture);
visit(0);
visit(-1000);
assert.equal(requests.length,3);
requests[2].finish();
assert.equal(sky.value,requests[2].texture);
assert.equal(origin.value.x,-1000);
assert.equal(requests[0].disposed,1);
visit(0);
requests[3].fail();
visit(1000);
requests[4].fail();
visit(0);
assert.equal(requests.length,5,'a second failure must not defeat the first backoff');
now=10001;
visit(0);
assert.equal(requests.length,6);
requests[5].finish();
assert.equal(origin.value.x,0);
assert.equal(requests[2].disposed,1);
visit(-3000,7,-9000);
assert.equal(requests[6].name,'-3_-9.webp');
requests[6].finish();
assert.equal(origin.value.y,-9000);
assert.equal(sky.value.generateMipmaps,false);
assert.equal(sky.value.flipY,false);
console.log('Sky page settling, re-entry, stale completion, independent retry and disposal passed');

// After a teleport, cross back and forth without requesting either page
// twice. A cached swap must observe the same six-frame settling period.
visit(430);
const west=requests.at(-1);
west.finish();
assert.equal(requests[6].disposed,1);
visit(570);
const east=requests.at(-1);
east.finish();
assert.equal(west.disposed,0);
const loaded=requests.length;
for(let n=0;n<5;n++){
  visit(430,6);
  assert.equal(sky.value,east.texture);
  visit(430,1);
  assert.equal(sky.value,west.texture);
  assert.equal(origin.value.x,0);
  visit(570);
  assert.equal(sky.value,east.texture);
  assert.equal(origin.value.x,1000);
}
assert.equal(requests.length,loaded);
assert.equal(east.disposed+west.disposed,0);
// At a corner, an outstanding third page cannot evict the active pair
// after we turn back. A successful third page must retire the spare.
visit(570,7,570);
const stale=requests.at(-1);
visit(430);
stale.finish();
assert.equal(stale.disposed,1);
assert.equal(sky.value,west.texture);
visit(570,7,570);
const diagonal=requests.at(-1);
diagonal.finish();
assert.equal(east.disposed,1);
assert.equal(west.disposed,0);
assert.equal(sky.value,diagonal.texture);
visit(721,1,570);
assert.equal(west.disposed,1);
visit(430,7,430);
const fresh=requests.at(-1);
assert.notEqual(fresh,west);
fresh.finish();
now+=20000;
visit(430,1,430);
assert.equal(diagonal.disposed,1);
assert.equal(fresh.disposed,0);
assert.equal(sky.value,fresh.texture);
console.log('Sky texture reuse, diagonal eviction, stale callback and idle expiry passed');
