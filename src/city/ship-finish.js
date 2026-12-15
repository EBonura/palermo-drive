// White passenger ships under refit at Palermo's Cantieri Navali.
// https://www.adsppalermo.it/fincantieri
// https://www.pazzoperilmare.it/blog/2011/02/26/msc-fantasia-in-dry-dock-a-palermo/
import * as THREE from 'three';
import { weldModel } from '../core/core.js';

// Four horizontal strips repeat along the length of a deck. The first
// is blank for painted steel. Draw all the glazing in the hull pass.
export function shipFinish() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  function fill(col,x,y,w,h) { g.fillStyle=col; g.fillRect(x,y,w,h); }
  fill('#fff',0,0,128,128);
  fill('#c5d1d2',0,32,128,6);
  fill('#a1b1b6',0,60,128,4);
  for (let i=0; i<8; i++) {
    const x=i*16;
    // Upper and lower balconies, including the shadow of the deck above.
    for (const y of [37,49]) {
      fill('#52636e',x,y,16,8);
      fill(i%3?'#263e4b':'#3d535e',x+1,y+1,13,6);
      fill('#7897a0',x+3,y+3,10,3);
      fill('#dbded7',x,y,1,8);
      fill('#e7e9e8',x,y+5,16,1);
      fill('#a4b4b9',x,y+8,16,1);
    }
    for (const y of [74,84]) {
      fill('#c2c5c7',x+4,y-1,8,6);
      fill('#2a4050',x+5,y,6,4);
      fill('#78919b',x+5,y+3,6,1);
    }
    fill('#152633',x,100,16,20);
    fill('#3c626e',x+1,104,13,13);
    fill('#244556',x+1,111,13,6);
    fill('#bac8c8',x,100,1,20);
  }
  const map=new THREE.CanvasTexture(c);
  map.wrapS=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({vertexColors:true,map,side:THREE.DoubleSide});
}

// Each group uses a different vertical band of the same sheet. Avoid
// atlas bleed by keeping the top and bottom inside the four guard rows.
export function finishHull(g, bands) {
  const p=g.attributes.position, n=g.attributes.normal;
  const uv=new Float32Array(p.count*2);
  let start=0;
  for(const [end,band,y,h] of bands) {
    for(let i=start;i<end;i++) {
      const strip = Math.abs(n.getY(i))>.8 ? 0 : band;
      const along = Math.abs(n.getX(i))>.8 ? p.getZ(i) : p.getX(i);
      uv[2*i] = strip ? along/(strip===3?15:25) : .5;
      uv[2*i+1] = strip ? 1-(strip*32+28-24*(p.getY(i)-y)/h)/128 : .875;
    }
    start=end;
  }
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  return weldModel(g);
}
