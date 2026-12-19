import * as THREE from 'three';
import { setCrest } from '../walls/clearance.js';

// A fixed business uses the traffic model, never a traffic agent. Only the
// painted business sign and one instance belong to this stop.
const label=new THREE.PlaneGeometry(1.42,.34);
const shade=new THREE.PlaneGeometry(1.52,3.04);
const shadow=new THREE.MeshBasicMaterial({color:0x1e1614,transparent:true,opacity:.34,depthWrite:false});
const colours={
  panelle:0xffdb75, accarne:0x89c6b4, sticca:0xec987c, cannualu:0xf5c3d2,
  brioscia:0x94cce0, sfinciuni:0xffeba7, mieusa:0x9ebee1,
};
function sign(v) {
  const canvas=document.createElement('canvas');
  canvas.width=384; canvas.height=96;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#73171a';
  ctx.fillRect(0,0,384,96);
  ctx.strokeStyle=ctx.fillStyle='#fff1c8';
  ctx.lineWidth=3;
  ctx.strokeRect(6,6,372,84);
  ctx.textAlign='center';
  ctx.font='bold 35px sans-serif';
  const split=v.name.indexOf(' ');
  ctx.fillText(v.name.slice(0,split).toUpperCase(),192,43,345);
  ctx.font='italic bold 41px serif';
  ctx.fillText(v.name.slice(split+1),192,80,345);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map});
}

export function parkedVendor(v,traffic,walls2d,floor) {
  const {x,z,angle,model}=v.van;
  const look=traffic.streetLook(model);
  const body=new THREE.InstancedMesh(look.geometry,look.material,1);
  body.name=model;
  body.setColorAt(0,new THREE.Color(colours[v.items[0]] ?? 0xfff5da));
  body.castShadow=true;
  const paint=sign(v), side=new THREE.Mesh(label,paint), back=new THREE.Mesh(label,paint);
  side.position.set(-.783,model==='apeFood'?1.808:1.58,-.85);
  side.rotation.y=-Math.PI/2;
  back.position.set(0,model==='apeFood'?1.64:1.20,-1.61);
  back.rotation.y=Math.PI;
  const contact=new THREE.Mesh(shade,shadow);
  contact.rotation.x=-Math.PI/2;
  contact.position.set(0,.038,-.12);
  body.add(side,back,contact);

  // Sample the wheel contacts again when the fine terrain loads. Keep the
  // collision hull out of the road and low enough to fly over.
  const s=Math.sin(angle), c=Math.cos(angle);
  const point=(u,t)=>[x+c*u+s*t,z-s*u+c*t];
  const corners=[[-.71,-1.55],[.71,-1.55],[.71,.85],[.26,1.3],[-.26,1.3],[-.71,.85]].map(a=>point(...a));
  const edges=corners.map((a,i)=>[...a,...corners[(i+1)%corners.length]]);
  for(const edge of edges)walls2d.addSeg(edge,...edge);
  const nose=point(0,1.05), left=point(.57,-.96), right=point(-.57,-.96);
  const slope=(dy,d)=>Math.max(-.075,Math.min(.075,Math.atan2(dy,d)));
  function fit(base) {
    const front=floor(...nose), l=floor(...left), r=floor(...right), rear=(l+r)/2;
    const y=rear+(front-rear)*.96/2.01;
    body.position.set(x-v.x,y-base,z-v.z);
    body.rotation.set(slope(rear-front,2.01),angle,slope(l-r,1.14),'YXZ');
    for(const edge of edges) setCrest(edge,y+2.12,y+2.12);
  }
  function release() {
    for(const edge of edges)walls2d.removeSeg(edge);
    body.dispose();
    paint.map.dispose();
    paint.dispose();
  }
  return {body,fit,release};
}
