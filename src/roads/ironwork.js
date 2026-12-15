import * as THREE from 'three';
import { rng } from '../core/core.js';

// Three independent greyscale patterns sharing a single repeating sample.
// A signed offset outside Palermo's world UV range selects a local pattern.
// Decode at the vertex, before interpolation, to keep small details stable.
export const IRON = 8192;

export function streetGrain() {
  const pixels = new Uint8Array(128*128*4), random = rng(31337);
  for (let y=0, i=0; y<128; y++) for (let x=0; x<128; x++,i+=4) {
    const n = random()+random()-1;
    const grit = random();
    pixels[i] = Math.min(255, 234+18*n+(grit<.045?-39:grit>.95?16:0));
    const u=x-63.5, v=y-63.5, r=Math.sqrt(u*u+v*v);
    // Cast concentric ribs, diagonal grip and two recessed lifting eyes.
    const d = Math.min((x+y)%12, (x-y+132)%12);
    let lid = r>59 ? 128 : r>57 ? 247 : r>52 ? 206 : r>50 ? 99
      : r>48 ? 242 : r<10 ? 182 : r<12 ? 248 : r<14 ? 92
      : d<1 ? 144 : d<3 ? 246 : 204;
    if (Math.abs(Math.abs(u)-39)<5 && Math.abs(v)<9) lid = Math.abs(Math.abs(u)-39)<3 && Math.abs(v)<7 ? 64 : 234;
    pixels[i+1] = lid + n*8;
    // Two rows of narrow slots. Pairs of lighter and darker edges survive
    // the first mips without requiring separate overlapping meshes.
    const edge=Math.min(x,127-x,y,127-y), slot=(x+2)%12;
    let grate=edge<3 ? 82 : edge<6 ? 238 : 174;
    if(Math.abs(u)<58 && Math.abs(v)>5 && Math.abs(v)<53)
      grate=slot<6 ? 55 : slot===6 ? 103 : slot<9 ? 237 : 181;
    if(Math.abs(u)<58 && Math.abs(v)===4.5) grate=235;
    pixels[i+2]=grate+n*13;
    pixels[i+3]=255;
  }
  const t = new THREE.DataTexture(pixels,128,128);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter;
  t.magFilter=THREE.LinearFilter;
  t.colorSpace=THREE.SRGBColorSpace;
  t.generateMipmaps=true;
  t.anisotropy=4;
  t.needsUpdate=true;
  return t;
}

export function wearShader(shader) {
  shader.vertexShader='varying vec3 wearMask;\n'+shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
    float plate = step(8192.0, uv.x);
    float grate = step(8192.0, -uv.x);
    wearMask = vec3(1.0 - plate - grate, plate, grate);
    vMapUv.x = abs(vMapUv.x) - 8192.0 * (plate + grate);
    if (wearMask.x > 0.5) vMapUv.x = uv.x;`);
  shader.fragmentShader='varying vec3 wearMask;\n'+shader.fragmentShader.replace('#include <map_fragment>',
    'diffuseColor.rgb *= dot(texture2D(map, vMapUv).rgb, wearMask);');
}
