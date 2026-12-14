// Mare Verde, the road-side route only. Its cycleway is a centreline in
// the street bake. The pedine follow the seaward edge, with gaps at roads.
// Photo reference: https://divisare.com/projects/122131-italo-rota-marco-bruni-mare-verde
import * as THREE from 'three';
import { FBuf, canvasTex, weldSteps, rng, inPoly } from '../core/core.js';
import { FIB } from '../props/foro-paletti.js';
import { sliceOver } from '../core/slice.js';

// Indices into the original x,z list. Stop short of the two crossings
// and the point where the footway narrows into the Porta Felice approach.
const RUNS = [[0,644],[646,748],[756,874]];

function concrete(ctx, size) {
  const random=rng(471);
  ctx.fillStyle='#739589';
  ctx.fillRect(0,0,size,size);
  // White resin arcs, broken and sun-faded. Repeat along the route.
  ctx.strokeStyle='#d8d6ba';
  ctx.lineWidth=3;
  for(const x of [46,210]) for(let y=-64;y<=320;y+=128){
    ctx.beginPath();
    const angle=x>128 ? Math.PI : 0;
    ctx.arc(x,y,37,angle-1.34,angle+1.34);
    ctx.stroke();
  }
  ctx.fillStyle='#deceb0';
  for(const x of [7,246]) ctx.fillRect(x,0,3,size);
  ctx.fillStyle='rgba(45,50,42,.42)';
  ctx.fillRect(0,127,size,1);
  const pixels=ctx.getImageData(0,0,size,size);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const p=(y*size+x)*4;
    const wear=(random()-.5)*32+(random()<.026?-35:0)+4*Math.sin(x*.16)+3*Math.sin(y*Math.PI/32+x*.06);
    for(let c=0;c<3;c++)pixels.data[p+c]+=wear;
  }
  ctx.putImageData(pixels,0,0);
}
let material;
function pathMaterial() {
  return material ||= new THREE.MeshStandardMaterial({
    map:canvasTex(256,concrete,4), vertexColors:true, roughness:.93,
    polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6
  });
}

// Derive the render mesh and the physics mask from the same ribbon.
// A 500 m tile boundary cuts through the route. Both masks clip the same
// outline and each segment is rendered only by its midpoint's owner.
let runs;
function route(i,j,size) {
  const x0=i*size,z0=j*size;
  if(x0>1277 || x0+size<893 || z0>1 || z0+size< -489) return null;
  if(runs)return runs;
  runs=RUNS.map(([start,end])=>{
    const rows=[], outline=[], points=[];
    let run=0;
    for(let k=start;;k=Math.min(end,k+4)){
      const x=FIB[k],z=FIB[k+1];
      const a=Math.max(k-4,start),b=Math.min(k+4,end);
      const dx=FIB[b]-FIB[a],dz=FIB[b+1]-FIB[a+1],len=Math.hypot(dx,dz);
      const nx=-dz/len,nz=dx/len;
      const prev=rows.at(-1);
      if(prev)run+=Math.hypot(x-prev.x,z-prev.z);
      const l=[x-2.45*nx,z-2.45*nz],r=[x+.31*nx,z+.31*nz];
      rows.push({x,z,nx,nz,v:run/4,l,r});
      points.push(l);
      if(k===end)break;
    }
    for(let k=rows.length-1;k>=0;k--)points.push(rows[k].r);
    for(const p of points)outline.push(...p);
    let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
    for(const [x,z] of points) {
      xmin=Math.min(xmin,x); xmax=Math.max(xmax,x);
      zmin=Math.min(zmin,z); zmax=Math.max(zmax,z);
    }
    return {rows,points,poly:[outline],xmin,xmax,zmin,zmax};
  });
  return runs;
}

export function foroMask(i,j,size) {
  return route(i,j,size)?.filter(r=>r.xmin<(i+1)*size && r.xmax>i*size &&
    r.zmin<(j+1)*size && r.zmax>j*size).map(r=>r.poly);
}

// Gravel candidates include every cycleway in open space. Only override
// that rule inside the finished surface, keeping nearby dirt paths intact.
export function onForoPath(x,z) {
  if(!runs || x<893 || x>1278 || z>1 || z< -489)return false;
  for(let i=0;i<runs.length;i++)if(inPoly(runs[i].points,x,z))return true;
  return false;
}

function section(r,ground) {
  // Lift above the irregular lawn at Via Lincoln. The kerb closes the
  // street-to-terrain step and keeps the concrete edge out of the grass.
  const lift=.168+.065*Math.max(0,Math.min(1,(r.z+165)/45));
  const point=([x,z],u)=>[x,ground(x,z)+lift,z,u,r.v];
  const l=point(r.l,.01),h=point(r.r,.99);
  const lower=p=>[p[0],p[1]-.49,p[2],p[3]<.5 ? .18 : .82,p[4],.56];
  return [lower(l),l,h,lower(h)];
}

export function* foroPath(group,i,j,size,ground) {
  const lines=route(i,j,size);
  if(!lines)return;
  if(j>=0)return; // Only a corner of the first mask extends south of the joint.
  const buf=new FBuf(), white=new THREE.Color(1,1,1);
  function quad(a,b,c,d,sx,sy,sz) {
    for(const [px,py,pz,u,v,k] of [a,b,c,a,c,d])buf.v(px,py,pz,sx,sy,sz,white,u,v,k);
  }
  for(const {rows} of lines){
    let left;
    for(let k=1;k<rows.length;k++){
      const prev=rows[k-1],row=rows[k],{nx,nz}=row;
      if(Math.floor((prev.x+row.x)*.5/size)!==i || Math.floor((prev.z+row.z)*.5/size)!==j){
        left=null;
        continue;
      }
      left ||= section(prev,ground);
      const right=section(row,ground);
      quad(left[1],left[2],right[2],right[1],0,1,0);
      quad(left[0],left[1],right[1],right[0],-nx,0,-nz);
      quad(left[2],left[3],right[3],right[2],nx,0,nz);
      if(k===1)quad(left[0],left[3],left[2],left[1],-nz,0,nx);
      if(k===rows.length-1)quad(right[0],right[1],right[2],right[3],nz,0,-nx);
      left=right;
      if(sliceOver())yield;
    }
  }
  if(!buf.n)return;
  const mesh=buf.mesh(pathMaterial());
  mesh.name='street_foro';
  mesh.receiveShadow=true;
  yield* weldSteps(mesh.geometry);
  group.add(mesh);
}
