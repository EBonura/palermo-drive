// node tools/tests/street-fade.mjs
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
const url = new URL('../build/node_modules/three/build/three.module.js',import.meta.url).href;
registerHooks({resolve(s,c,next){return s==='three'?{url,shortCircuit:true}:next(s,c);}});
globalThis.location = {search:''};
globalThis.Image = class {};
const T = await import('three');
const {gardenPatch} = await import('../../src/city/gardens.js');
const {surfStreet} = await import('../../src/render/city-surface.js');
for (const layer of ['asphalt','raised','paving','garden']) {
  const mat = new T.MeshStandardMaterial({map:new T.Texture()});
  if (layer === 'garden') gardenPatch(mat,new T.Texture());
  surfStreet(mat,layer === 'garden' ? 'raised' : layer,8);
  const sh = {...T.ShaderLib.standard,uniforms:{}};
  mat.onBeforeCompile(sh);
  const frag = sh.fragmentShader;
  assert.match(frag,/if \(msFar > 0\.\).*textureGrad\(map/);
  assert.match(frag,/msDx = dFdx[^]*if \(msFar < 1\.[^]*textureGrad\( uDetail/);
  if (layer === 'garden') assert.match(frag,/float gk = [^]*msFar < 1\. && gk < 1\./);
  if (layer === 'asphalt') assert.match(frag,/if \(msFar < 1\.\) [^]*float patched/);
}
// Compare both endpoints and all blending weights between them.
const mix = (a,b,k) => a*(1-k)+b*k;
for (let i=0;i<=1024;i++) {
  const k=i/1024, a=.5, b=.75, t=1.3;
  const old = mix(a,b,k)*mix(1,t,1-k);
  const next = (k>0 ? mix(a,b,k) : a)*(k<1 ? mix(1,t,1-k) : 1);
  assert.equal(old,next);
}
console.log('Street shader assembly and 1,025 crossfade weights passed.');
