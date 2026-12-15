// Palermo's large flooded basin, concrete walls and long working edges.
// https://palermo.gds.it/articoli/economia/2022/06/17/cantiere-navale-di-palermo-50-milioni-per-completare-il-bacino-di-carenaggio-e6692d0f-9e00-4321-956a-327f813b4b84/
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';

function paint(g) {
  let seed=185;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const fill=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  fill('#a39e91',0,0,128,128);
  for(let i=0;i<4;i++){
    const x=32*i;
    fill(['#b9b3a7','#b3afa6','#bcb7ad','#b5b0a6'][i],x,0,32,44);
    fill('#46443d99',x,0,1,128);
    fill('#ffffff38',x+1,0,1,128);
    for(let j=0;j<6;j++){
      fill('#51452f26',x+rand()*6,47,1+rand()*2,rand()*46);
      fill('#fffbe622',x+rand()*29,54,2,rand()*24);
    }
    for(const u of [6,26]) for(const v of [57,69]){
      fill('#e7dec6',x+u,v+1,1,1);
      fill('#484239',x+u,v,1,1);
    }
  }
  fill('#716d65',0,32,128,1);
  fill('#dbd2bf',0,33,128,9);
  fill('#615a50',0,47,128,2);
  fill('#554c4050',0,49,128,2);
  const wet=g.createLinearGradient(0,64,0,104);
  wet.addColorStop(0,'#372c1f00'); wet.addColorStop(.4,'#554e4180');wet.addColorStop(1,'#303d36');
  fill(wet,0,64,128,64);
  for(let x=0;x<128;x++){
    fill('#eee6d744',x,73+rand()*4,1,3+rand()*5);
    fill('#35453788',x,82+rand()*5,1,14);
  }
  for(let i=0;i<1100;i++) fill(i&1?'#29251e21':'#fff7da2b',rand()*128,rand()*128,1,1);
}

export function dockLining(ring,deck,floor,width) {
  const len=ring.length;
  const normals=ring.map(([x,z],i)=>{
    const [u,v]=ring[(i+1)%len],d=Math.hypot(u-x,v-z);
    return [(v-z)/d,(x-u)/d];
  });
  // Join both edges at the offset lines' intersection. Independent offsets
  // used to leave open wedges in the deck at the ends of the basin.
  const outer=ring.map(([x,z],i)=>{
    const [a,b]=normals[(i+len-1)%len],[c,d]=normals[i],s=width/(1+a*c+b*d);
    return [x+(a+c)*s,z+(b+d)*s];
  });
  const p=[],uv=[],idx=[];
  function strip(a,b,c,d,top,bottom,u) {
    const k=p.length/3;
    p.push(...a,...b,...c,...d);
    uv.push(0,1-top/128,u,1-top/128,u,1-bottom/128,0,1-bottom/128);
    idx.push(k,k+1,k+2,k,k+2,k+3);
  }
  for(let i=0;i<len;i++){
    const j=(i+1)%len,[x,z]=ring[i],[u,v]=ring[j],[a,b]=outer[i],[c,d]=outer[j];
    const repeats=Math.max(1,Math.round(Math.hypot(u-x,v-z)/9));
    strip([x,deck,z],[u,deck,v],[u,-1.8,v],[x,-1.8,z],44,124,repeats);
    strip([x,-1.8,z],[u,-1.8,v],[u,floor,v],[x,floor,z],124,126,repeats);
    strip([a,deck,b],[c,deck,d],[u,deck,v],[x,deck,z],2,42,repeats);
    strip([c,deck,d],[a,deck,b],[a,floor,b],[c,floor,d],44,124,repeats);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  paint(canvas.getContext('2d'));
  const map=freeCanvas(new THREE.CanvasTexture(canvas),paint);
  map.wrapS=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  const mesh=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({map,side:THREE.DoubleSide}));
  mesh.name='dock-lining';
  mesh.receiveShadow=true;
  return mesh;
}
