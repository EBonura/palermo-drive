// Street shells are baked triangles, including their glass. For the active
// transfer only, cut the doorway from those very triangles, swinging the
// original paint, decals, glass, trim and door card together. LOD still owns
// the original mesh, never the moving door or its temporary surround.
import {BufferGeometry,BufferAttribute,Mesh,InstancedMesh,Group,BackSide,MeshBasicMaterial} from 'three';

import { VEHICLE_FAMILIES } from '../vehicles/parametric-vehicles.js';

const crops=new WeakMap();
const lining=new MeshBasicMaterial({color:0x282631,side:BackSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});
const streetDimensions={panda:[1.64,1.55],punto:[1.69,1.48],smart:[1.36,1.30],van:[1.82,1.92]};
function cut(source,bounds,side) {
  const [edge,lo,hi,rear,front]=bounds;
  const attrs=Object.entries(source.attributes);
  if(attrs.some(([,a])=>a.isInstancedBufferAttribute || a.isInterleavedBufferAttribute))return null;
  const p=source.attributes.position, xyz=p.array, idx=source.index?.array;
  const count=idx?idx.length:p.count;
  const fixed=[],door=[],inserted=[];
  function value(i,axis) {
    return i<p.count ? xyz[3*i+axis] : inserted[i-p.count].pos[axis];
  }
  function fan(it,into) {
    for(let i=2;i<it.length;i++)into.push(it[0],it[i-1],it[i]);
  }
  const planes=[[0,edge*side,side],[1,lo,1],[1,hi,-1],[2,rear,1],[2,front,-1]];
  for(let j=0;j<count;j+=3) {
    const a=idx?idx[j]:j,b=idx?idx[j+1]:j+1,c=idx?idx[j+2]:j+2;
    let outside=false;
    for(let k=0;k<planes.length;k++) {
      const [axis,limit,d]=planes[k];
      if((xyz[3*a+axis]-limit)*d<0 && (xyz[3*b+axis]-limit)*d<0 && (xyz[3*c+axis]-limit)*d<0) {
        outside=true;
        break;
      }
    }
    if(outside) { fixed.push(a,b,c); continue; }
    let poly=[a,b,c];
    for(const [axis,limit,d] of planes) {
      const yes=[],no=[];
      let outsideCount=0, prev=poly.at(-1), from=(value(prev,axis)-limit)*d;
      for(const v of poly) {
        const to=(value(v,axis)-limit)*d;
        if(from*to<0) {
          const t=from/(from-to), pos=[];
          for(let k=0;k<3;k++)pos[k]=value(prev,k)*(1-t)+value(v,k)*t;
          const i=p.count+inserted.length;
          inserted.push({prev,v,t,pos});
          yes.push(i);no.push(i);
        }
        if(to>=0)yes.push(v);
        if(to<=0)no.push(v);
        if(to<0)outsideCount++;
        prev=v; from=to;
      }
      if(outsideCount)fan(no,fixed);
      poly=yes;
      if(poly.length<3)break;
    }
    fan(poly,door);
  }
  if(!door.length)return null;
  const body=new BufferGeometry(),panel=new BufferGeometry();
  body.setIndex(fixed);
  panel.setIndex(door);
  for(const [key,attr] of attrs) {
    const n=attr.itemSize,data=new attr.array.constructor((p.count+inserted.length)*n);
    data.set(attr.array);
    let offset=p.count*n;
    for(const {prev,v,t} of inserted) {
      for(let k=0;k<n;k++)data[offset++]=data[prev*n+k]*(1-t)+data[v*n+k]*t;
    }
    const shared=new BufferAttribute(data,n,attr.normalized);
    body.setAttribute(key,shared);
    panel.setAttribute(key,shared);
  }
  return {body,panel};
}

function shellPart(source,geometry) {
  const mesh=source.isInstancedMesh ? new InstancedMesh(geometry,source.material,1) : new Mesh(geometry,source.material);
  if(source.isInstancedMesh) {
    mesh.instanceMatrix.copy(source.instanceMatrix);
    if(source.instanceColor)mesh.instanceColor=source.instanceColor.clone();
  }
  mesh.frustumCulled=false;
  mesh.castShadow=source.castShadow;
  mesh.renderOrder=source.renderOrder;
  return mesh;
}

// Use one opening for both the swinging panel and the rider's headroom.
export function doorway({rig,body,z},id) {
  const bus=body ? /bus|coach/i.test(id) : rig.type==='autobus';
  const truck=!body && rig.type==='camion';
  const ape=body && id.startsWith('ape');
  const [w,height]=VEHICLE_FAMILIES[id]?.dimensions || streetDimensions[id] || [1.78,1.46];
  // Outside skin, sill, lintel, trailing seam, leading seam.
  return bus ? [1.25,.415,2.46,4.15,5.45]
    : truck ? [1.16,1.225,2.525,2.6,3.991]
    : ape ? [.574,.401,1.584,-.056,.782]
    : body ? [w/2,.325,height-.087,z-.287,z+.676]
    : [.862,.294,1.229,-.382,.546];
}

export function createTransferDoor({rig,body,side,z,opening},id) {
  const bus=body ? /bus|coach/i.test(id) : rig.type==='autobus';
  const [width,lo,hi,rear,front]=opening || doorway({rig,body,z},id);
  const h=body ? 0 : rig.tpl.spec.tiltPivot[1];
  const bounds=[width*.762,lo-h,hi-h,rear,front];
  const shell=body || rig.root;
  const hinge=new Group();
  hinge.position.set(side*width,0,front);
  const frame=body || rig.tilt, pieces=[];
  shell.batch?.hold();
  const sources=body?[body.children[0]]:rig.meshes;
  for(const original of sources) {
    if(!original?.geometry)continue;
    if(!body && original.parent!==frame && original.parent?.parent!==frame)continue;
    if(!body && (original.parent===rig.bar || !original.parent.visible))continue;
    const source=shell.parts?.find(p=>p.mesh===original)?.high || original.geometry;
    let both=crops.get(source);
    if(!both)crops.set(source,both=new Map());
    if(!both.has(side))both.set(side,cut(source,bounds,side));
    const split=both.get(side);
    if(!split)continue;
    const fixed=shellPart(original,split.body), door=shellPart(original,split.panel);
    door.position.copy(hinge.position).negate();
    // A traffic shell is single-sided. Line its inward faces while the
    // opening exposes the cabin, including the rear face of the door.
    if(body) {
      for(const part of [door,fixed]) {
        const inner=new Mesh(part.geometry,lining);
        inner.matrixAutoUpdate=false;
        original.getMatrixAt(0,inner.matrix);
        part.add(inner);
      }
    }
    hinge.add(door);
    frame.add(fixed);
    pieces.push({original,fixed,door,mask:original.layers.mask});
    original.layers.mask=0;
  }
  hinge.name='Boarding door';
  frame.add(hinge);
  const proxy=body?null:rig.doorPanels?.[side];
  if(proxy)proxy.visible=false;
  return {
    update(k) {
      if(bus) {
        hinge.position.x=side*(width+.11*Math.min(1,k*5));
        hinge.position.z=front-1.32*k;
      } else hinge.rotation.y=-side*1.105*k;
    },
    release() {
      shell.batch?.release();
      if(proxy)proxy.visible=true;
      frame.remove(hinge);
      for(const {original,fixed,door,mask} of pieces) {
        original.layers.mask=mask;
        frame.remove(fixed);
        fixed.geometry.dispose();
        door.geometry.dispose();
        if(door.isInstancedMesh){fixed.dispose();door.dispose();}
      }
    }
  };
}
