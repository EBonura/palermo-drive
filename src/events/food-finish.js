// Only the hunt copies get this pass. Keep ITEM_ART and the baked loading
// screen meshes independent. Reference for the crust, filling and sesame:
// https://www.saporibakery.com/sicilian-street-food
import * as THREE from 'three';
import { weldModel } from '../core/core.js';

export function foodMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  let seed = 119;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const spot = (x,y,r,colour) => {
    g.fillStyle = colour; g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
  };
  // Cobalt and citrus glaze on a warm plate. A darker centre grounds each serving.
  g.fillStyle = '#245486'; g.fillRect(0,0,64,64);
  for (const [r, colour] of [[30,'#f4ad35'],[29,'#19517a'],[26,'#ffe299'],[25,'#fffefa']]) spot(32,32,r,colour);
  for (let i=0; i<24; i++) {
    const a=i*Math.PI/12;
    spot(32+27.5*Math.sin(a),32+27.5*Math.cos(a),1,i%2?'#fffdf0':'#ffae35');
  }
  const shade = g.createRadialGradient(32,32,7,32,32,25);
  shade.addColorStop(0,'#75513475'); shade.addColorStop(1,'#75513400');
  g.fillStyle=shade;g.fillRect(7,7,50,50);
  // Each swatch is multiplied into the model's baked colours. Use larger
  // toasted blisters for the crust, then finer pores and charred flecks.
  for (let tile=1; tile<=3; tile++) {
    g.save();g.translate(64*(tile&1),64*(tile>>1));
    g.beginPath();g.rect(0,0,64,64);g.clip();
    g.fillStyle='#fffdf8';g.fillRect(0,0,64,64);
    for (let i=0; i<300; i++) {
      const r=rand();
      spot(rand()*64,rand()*64,.32+r*r*(tile===2 ? .75:1.24),
        tile===2?'#a061302c':tile===1?'#7f3c143f':'#602c1973');
    }
    if(tile===1)for(let i=0;i<78;i++){
      g.save();g.translate(rand()*64,rand()*64);g.rotate(rand()*Math.PI);
      g.fillStyle='#81441e69';g.fillRect(-1.4,0,2.8,1.3);
      g.fillStyle='#fff';g.fillRect(-1.4,-.7,2.8,1.1);g.restore();
    }
    if(tile===3)for(let j=0;j<6;j++){
      g.strokeStyle='#4621196f';g.lineWidth=1.4;g.beginPath();
      g.moveTo(j*13-12,18);g.lineTo(j*13+5,51);g.stroke();
    }
    g.restore();
  }
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({vertexColors:true,map});
}

// The illustrated open rolls separate the upper crust from the filling.
// The lid is the last component. Hinge it down in its own coordinate frame
// so seeds and the tuppo stay attached. Parameters match item-art.js.
const lids = {
  panelle: [.46, -.20, .50, 1.435, -.080, .20],
  meusa:   [.50, -.22, .50, 1.366, -.165, .27],
  brioche: [.50, -.20, .45, 1.524, -.150, .20],
};

function seatBun(p, [y0,z0,angle,y1,z1,tilt]) {
  const c=Math.cos(angle),s=Math.sin(angle),co=Math.cos(tilt),si=Math.sin(tilt);
  y0=.75+y0*1.5; z0*=1.5;
  for(let i=p.count-3;i>=0;i-=3){
    for(let k=i;k<i+3;k++)if((p.getY(k)-y0)*c-(p.getZ(k)-z0)*s<-.0001)return;
    for(let k=i;k<i+3;k++){
      const y=p.getY(k)-y0,z=p.getZ(k)-z0, a=y*c-z*s,b=y*s+z*c;
      p.setY(k,y1+a*co+b*si);
      p.setZ(k,z1+b*co-a*si);
    }
  }
}

export function finishFood(g, key) {
  const {position:p,color:c}=g.attributes;
  if(lids[key])seatBun(p,lids[key]);
  const a=new THREE.Vector3(),b=a.clone(),n=a.clone();
  const uv=new THREE.BufferAttribute(new Float32Array(2*p.count),2);
  const colour=new THREE.Uint8BufferAttribute(p.count*3,3,true);

  const bottom=key==='sfincioni' ? .825:.75;
  let radius=0;
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<bottom+.12)radius=Math.max(radius,p.getX(i)**2+p.getZ(i)**2);
  }
  radius=Math.sqrt(radius)||1;
  // The builders supply triangle soup. Bake the dominant-axis UVs before
  // welding so adjacent faces that use different prints retain their seams.
  let next=0;
  for(let i=0;i<p.count;i+=3){
    a.fromBufferAttribute(p,i);
    b.fromBufferAttribute(p,i+1).sub(a);
    n.fromBufferAttribute(p,i+2).sub(a).cross(b);
    if(n.lengthSq()<1e-12)continue; // collapsed triangles at the turned poles
    const nx=Math.abs(n.x),ny=Math.abs(n.y),nz=Math.abs(n.z);
    const plate=Math.max(a.y,p.getY(i+1),p.getY(i+2))<bottom+.122 && c.getZ(i)>.2;
    const top=plate||ny>=Math.max(nx,nz),side=!top&&nx>nz;
    const toast=c.getX(i)>c.getY(i)*1.55 && c.getX(i)>c.getZ(i)*2;
    const skewer=key==='stigghiole' && !plate && c.getY(i)<c.getX(i)*.85 && c.getZ(i)>.03;
    const grill=skewer || key==='meusa'&&c.getX(i)<.28;
    const tile=plate?0:grill?3:toast?1:2;
    for(let k=i;k<i+3;k++){
      const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
      const u=plate?32+x*30/radius:32+(side?z:x)*25;
      const v=plate?32+z*30/radius:32+(top?z:y-1.52)*25;
      uv.setXY(next,((tile&1)*64+THREE.MathUtils.clamp(u,2,62))/128,
        1-((tile>>1)*64+THREE.MathUtils.clamp(v,2,62))/128);
      const kLight=plate?1:Math.min(1.09,.77+(y-bottom)*.44);
      colour.setXYZ(next,Math.min(1,c.getX(k)*kLight*(skewer ? .76 : 1)),
        Math.min(1,c.getY(k)*kLight*(skewer ? .51 : 1)),Math.min(1,c.getZ(k)*kLight*(skewer ? .34 : 1)));
      p.setXYZ(next,x,y,z);next++;
    }
  }
  // Shading is baked. MeshBasicMaterial does not sample the normals.
  g.deleteAttribute('normal');
  g.setAttribute('position',new THREE.BufferAttribute(p.array.subarray(0,next*3),3));
  g.setAttribute('color',new THREE.BufferAttribute(colour.array.subarray(0,next*3),3,true));
  g.setAttribute('uv',new THREE.BufferAttribute(uv.array.subarray(0,next*2),2));
  // Revolved shapes meet at 0 and 2π. Snap only floating-point dust
  // on the axes so the exact weld can share the two sides of the seam.
  for(let i=0;i<next*3;i++) if(Math.abs(p.array[i])<1e-12) p.array[i]=0;
  weldModel(g);
  const coords=g.attributes.uv, packed=new THREE.Uint16BufferAttribute(2*coords.count,2,true);
  for(let i=0;i<coords.count;i++)packed.setXY(i,coords.getX(i),coords.getY(i));
  g.setAttribute('uv',packed);
  return g;
}
