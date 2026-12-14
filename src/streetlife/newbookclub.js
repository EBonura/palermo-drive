// A community writing circle on the lawn of Piazza Magione.
// Share the dancehall lawn on the opposite shift, using the city event clock.
import * as THREE from 'three';
import { inDayHours } from '../core/night-hours.js';

const X = 776, Z = 156;
// Two full circles still fit if the shared scripted crowd runs short.
const circles = [
  [0,1.65,1.98,.15,['nightgirl2','nightboy','metal_f','ragazzo','nightgirl3','metal_long','nightgirl','borsa']],
  [-2.65,-2.7,1.78,.38,['ragazzo2','nightgirl','metal_vest','nightgirl2','signora','nightboy2','metal_f2']],
  [2.85,-2.25,1.46,.57,['nightboy2','metal_long','nightgirl3','ragazzo2','metal_f']]
];

function stationery() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 512;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fcf2d7'; g.fillRect(0,0,512,512);
  // Trace the supplied Newbookclub mark in its original 863-unit square.
  g.fillStyle = '#111113'; g.fillRect(5,5,502,246);
  g.save(); g.translate(12,25); g.scale(.237,.237);
  const gold = '#eecc55';
  g.fillStyle=gold; g.beginPath(); g.arc(430,435,410,0,2*Math.PI); g.fill();
  g.strokeStyle='#060608'; g.lineWidth=39;
  for(const [r,span] of [[388,.48],[300,.47],[212,.45]]) {
    g.beginPath(); g.arc(440,478,r,-Math.PI/2-span,-Math.PI/2+span); g.stroke();
  }
  g.fillStyle='#000';
  g.fill(new Path2D('M441 341 L592 618 Q503 630 484 803 H398 Q380 630 289 618 Z'));
  g.fillStyle=gold; g.fillRect(435,535,11,270);
  g.beginPath(); g.arc(441,597,19,0,2*Math.PI); g.fill();
  g.restore();
  g.fillStyle='#fff9e8'; g.textAlign='center';
  g.font='bold 48px sans-serif'; g.fillText('Newbookclub',353,93,282);
  g.fillStyle=gold; g.font='bold 34px sans-serif'; g.fillText('community lab®',353,140,275);
  g.fillStyle='#fff9e8'; g.font='italic 27px Georgia'; g.fillText('Scrivi insieme a noi',353,201,274);
  // One open notebook and a loose ruled sheet, shared by all six readers.
  for (const x of [0,256]) {
    g.fillStyle = x ? '#a44337' : '#2d6b80'; g.fillRect(x,256,256,256);
    g.fillStyle = '#fff9e8'; g.fillRect(x+9,265,238,238);
    for (let row=0;row<11;row++) {
      const y=290+18*row;
      g.fillStyle='#a8c6c8';g.fillRect(x+14,y,228,2);
      g.fillStyle='#39486b';
      for (let i=0;i<24;i++) {
        if (i%7===0 || (row%3===0 && i>16)) continue;
        g.fillRect(x+18+i*9,y-5-(i*row%5),7,4);
      }
    }
  }
  g.fillStyle='#d7c6a9'; g.fillRect(124,265,8,238);
  g.fillStyle='#bc453d'; g.fillRect(289,265,2,238);
  g.fillStyle='#fff';g.fillRect(0,0,5,5);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,vertexColors:true});
}

function build(scene,groundAt) {
  const vertices=[],colors=[],uv=[],indices=[],pens=[];
  function quad(a,b,c,d,color,rect) {
    const i=vertices.length/3, tint=new THREE.Color(color);
    const [l,t,r,bottom]=rect || [2,2,2,2];
    vertices.push(...a,...b,...c,...d);
    for(let j=0;j<4;j++)colors.push(tint.r,tint.g,tint.b);
    uv.push(l/512,1-t/512,r/512,1-t/512,r/512,1-bottom/512,l/512,1-bottom/512);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  // The sign faces the lawn approach. Give its reverse a separate UV winding.
  const sx=X+2.6, sz=Z+2.9, sy=groundAt(sx,sz);
  const board=(u,h,v)=>[sx+.94*u-.34*v,sy+h,sz+.34*u+.94*v];
  for (const side of [-1,1]) {
    const end=.73*side, face=.018*side;
    quad(board(-end,1.91,face),board(end,1.91,face),board(end,1.18,face),board(-end,1.18,face),'white',[1,1,511,255]);
    quad(board(end*.74,1.97,0),board(end*.74+.07,1.97,0),board(end*.74+.07,0,0),board(end*.74,0,0),'#80502e');
  }
  const seats=[];
  for (const [ox,oz,radius,offset,cast] of circles) {
    const cx=X+ox, cz=Z+oz;
    for (let i=0;i<4;i++) {
      const x=cx-.52+.33*i,z=cz+.18*Math.sin(3.7*i),y=groundAt(x,z)+.04;
      quad([x-.14,y,z-.18],[x+.14,y,z-.13],[x+.1,y,z+.2],[x-.18,y,z+.15],'white',[258,258,510,510]);
    }
    cast.forEach((variant,i)=>{
      const theta = offset+i*2*Math.PI/cast.length;
      const dx=Math.cos(theta),dz=Math.sin(theta), x=cx+radius*dx,z=cz+radius*dz;
      const y=groundAt(x,z);
      // Local axes across the page and towards the centre of the circle.
      const point=(u,h,v)=>[x-dz*u-dx*v,y+h,z+dx*u-dz*v];
      const paper=i%2?[258,258,510,510]:[2,258,254,510];
      const w=i%2?.2:.29;
      quad(point(-w,.57,.23),point(w,.57,.23),point(w,.43,.64),point(-w,.43,.64),'white',paper);
      const start=vertices.length/3;
      // Two crossed faces keep the pen legible from both sides.
      for (const [du,dv] of [[.018,0],[0,.018]]) {
        quad(point(-du,.514,.4-dv),point(du,.514,.4+dv),
          point(.115+du,.71,.32+dv),point(.115-du,.71,.32-dv),i%2?'#253550':'#d45725');
      }
      pens.push({start,dx,dz});
      seats.push({variant,x,z,cx,cz,end:indices.length});
    });
  }
  const geo=new THREE.BufferGeometry();
  const pos=new THREE.Float32BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pos); geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  geo.computeBoundingSphere();geo.boundingSphere.radius+=.2;
  const mesh=new THREE.Mesh(geo,stationery());
  mesh.name='Newbookclub';mesh.visible=false;scene.add(mesh);
  function write(t,count) {
    for(let i=0;i<count;i++) {
      const {start,dx,dz}=pens[i];
      const phase=(t*(.61+i*.021)+i*.382)%1;
      const u=.19*(Math.min(1,phase*1.35)-.5)+.009*Math.sin(t*32+i);
      const h=.015*Math.sin(t*26+i)+.038*Math.max(0,(phase-.76)*4);
      for(let j=start*3;j<(start+8)*3;j+=3){
        pos.array[j]=vertices[j]-dz*u;pos.array[j+1]=vertices[j+1]+h;pos.array[j+2]=vertices[j+2]+dx*u;
      }
    }
    pos.needsUpdate=true;
  }
  return {mesh,seats,write};
}

export function createNewbookclub({scene,car,pedestrians,groundAt,game}) {
  if (!pedestrians?.spawnWriter) return null;
  let group, clock=0, next=0, retry=0;
  const ids=[];
  function clear() {
    for(const id of ids) pedestrians.remove(id);
    ids.length=0;
    if(group)group.mesh.visible=false;
  }
  function update(dt) {
    const d2=(car.x-X)**2+(car.z-Z)**2, hour=game.time?.hour;
    if (d2>75*75 || !inDayHours(hour)) {
      if (ids.length) clear();
      retry=0;
      return;
    }
    clock+=dt;
    if(!ids.length && (d2>60*60 || clock<retry)) return;
    group ||= build(scene,groundAt);
    // Limit first-use sprite preparation to four people per frame. Draw
    // notebooks only for seats occupied by a real scripted pedestrian.
    if(ids.length<group.seats.length && clock>=retry) {
      const end=Math.min(ids.length+4,group.seats.length);
      while(ids.length<end) {
        const {variant,x,z,cx,cz}=group.seats[ids.length];
        const id=pedestrians.spawnWriter(variant,x,z,cx,cz);
        if(id<0){
          retry=clock+2;
          if(ids.length<15) { clear(); return; }
          while(ids.length>15) pedestrians.remove(ids.pop());
          break;
        }
        ids.push(id);
      }
      group.mesh.geometry.setDrawRange(0,group.seats[ids.length-1].end);
      group.mesh.visible=true;
    }
    if(ids.length && d2<22*22 && clock>=next){group.write(clock,ids.length);next=clock+1/16;}
  }
  return {update,x:X,z:Z,count:()=>ids.length};
}
