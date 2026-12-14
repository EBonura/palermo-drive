import * as THREE from 'three';
import { assetUrl } from '../core/asset-url.js';

// The eight swatches in tools/textures/furniture.mjs, row major.
const WOOD=0, PAINT=1, STONE=2, CANVAS=3, DOOR=4, ROUTES=5, CRATE=6, CLAY=7;
const finishes = [
  [WOOD, 'bench cafe_set cafe_set_b stall_table'],
  [PAINT, 'bin_big bin_over bin_small cabinet shelter meter lamp_pole lamp_wall candelabra utility_pole bollard bollard_rw fontanella hydrant postbox phone busstop dump_fridge'],
  [STONE, 'monument monument_s fountain planter0 planter1 planter2'],
  [CANVAS, 'awning umbrella beach_umbrella sunbed'],
  [CRATE, 'mcrates'],
  [CLAY, 'pot0 pot1 pot2 pot3']
];

// Map in object space before vertex welding. MB emits each quad as a fan
// (abc, acd). Keep both triangles on the same island even on tapered faces.
function unwrap(name,g,finish) {
  const {position:p,normal:n,color:c}=g.attributes;
  const uv=new THREE.BufferAttribute(new Float32Array(2*p.count),2);
  const same=(a,b)=>p.getX(a)===p.getX(b)&&p.getY(a)===p.getY(b)&&p.getZ(a)===p.getZ(b);
  for(let i=0;i<p.count;){
    let end=i+3;
    while(end<p.count && same(i,end) && same(end-1,end+1)) end+=3;
    const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
    const top=ny>nx && ny>nz, side=!top && nx>nz;
    const u=k=>side?p.getZ(k):p.getX(k), v=k=>top?-p.getZ(k):p.getY(k);
    let left=Infinity,right=-Infinity,low=Infinity,high=-Infinity;
    for(let k=i;k<end;k++){
      left=Math.min(left,u(k));right=Math.max(right,u(k));
      low=Math.min(low,v(k));high=Math.max(high,v(k));
    }
    const w=right-left,h=high-low;
    let tile=finish;
    const front=n.getZ(i)>.99;
    if(name==='cabinet' && front && w>.39 && w<.42 && h>1.2) tile=DOOR;
    if(name==='shelter' && front && w>.39 && w<.41 && h>.8 && h<.84) tile=ROUTES;
    if(name==='bench' && w<1) tile=PAINT;
    if(name==='stall_table' && !top && low>.75 && high<.91 && w>.35) tile=CRATE;
    if(tile===CRATE && top) tile=PAINT;
    const panel=tile===DOOR || tile===ROUTES || tile===CRATE;
    const neutral=(name==='shelter' && w>2.6 && h>1.6) ||
      ((finish===CLAY || name.startsWith('planter')) && c.getY(i)>c.getX(i)*1.1) ||
      (name==='stall_table' && high>.91) || (name==='fountain' && c.getZ(i)>c.getX(i));
    const full=panel || (name==='awning' && !side);
    // Sub-rectangles keep thin rails and boards from stretching a full tile.
    const du=full || (name==='bench' && tile===WOOD) ? 1 : Math.min(1,w/(tile===WOOD ? 1.85 : 1.35));
    const dv=full ? 1 : Math.min(1,h/(tile===WOOD ? .57 : .98));
    const a=(1-du)*(.5+.48*Math.sin(left*13+low*19));
    const board=tile===WOOD && name==='bench' && h>.09 && (top || front);
    const b=board ? 0 : (1-dv)*(.5+.48*Math.cos(low*17+p.getZ(i)*12));
    for(let k=i;k<end;k++){
      let s=(u(k)-left)/(w||1);
      if(board && low>.6) s=1-s;
      if(tile===DOOR && left>0) s=1-s;
      const t=(high-v(k))/(h||1);
      let row=b+dv*t;
      if(tile===WOOD) row=board ? .21*t : .25+.75*row;
      uv.setXY(k,neutral?0:((tile%4)*256+16+224*(a+du*s))/1024,
        neutral?1:1-((tile>>2)*256+16+224*row)/512);
      const gain=255/185;
      c.setXYZ(k,c.getX(k)*gain,c.getY(k)*gain,c.getZ(k)*gain);
    }
    i=end;
  }
  g.setAttribute('uv',uv);
}

// One shared, mipmapped linear map, including while its image is in flight.
export function finishFurniture(models) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#b9b9b9';ctx.fillRect(0,0,1,1);
  const map=new THREE.Texture(canvas);
  map.needsUpdate=true;
  new THREE.ImageLoader().load(assetUrl('textures/detail/furniture-v1.webp'),image=>{
    map.image=image;map.needsUpdate=true;
  });
  const materials=new Map();
  for(const [finish,list] of finishes) for(const name of list.split(' ')){
    const m=models[name];
    const side=m.mat==='dbl'?THREE.DoubleSide:THREE.FrontSide;
    const key=finish*4+side;
    if(!materials.has(key)) materials.set(key,new THREE.MeshStandardMaterial({
      vertexColors:true,map,side,roughness:[.73,.59,.94,.96,0,0,.68,.88][finish],
      metalness:finish===PAINT ? .09 : 0
    }));
    m.finish=materials.get(key);
    for(const geo of [m.geo,m.lo,m.lo2]) if(geo) unwrap(name,geo,finish);
  }
}
