// A community writing circle on the lawn of Piazza Magione.
// Share the dancehall lawn on the opposite shift, using the city event clock.
import * as THREE from 'three';
import { inDayHours } from '../core/night-hours.js';

const X = 776, Z = 156;
// Two full circles still fit if the shared scripted crowd runs short.
const circles = [
  [0,1.65,1.98,.15,['nightgirl2','nightboy','metal_f','metal_bald','nightgirl3','metal_long','nightgirl','metal_f2']],
  [-2.65,-2.7,1.78,.38,['metal_leather','nightgirl','metal_vest','nightgirl2','nightgirl3','nightboy2','metal_f2']],
  [2.85,-2.25,1.46,.57,['nightboy2','metal_long','nightgirl3','metal_vest','metal_f']]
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
  // One open notebook, a ruled pad, a striped mat and a closed notebook.
  // Keep all stationery and the original logo on one shared texture.
  for (const x of [0,256]) {
    const width=x?128:256;
    g.fillStyle=x?'#923132':'#234557';g.fillRect(x,256,width,256);
    g.fillStyle='#fff9e8';g.fillRect(x+7,263,width-14,242);
    for (let row=0;row<12;row++) {
      const y=286+18*row;
      g.fillStyle='#a8c6c8';g.fillRect(x+10,y,width-20,2);
      if(row>=10)continue;
      g.strokeStyle='#35446c';g.lineWidth=1.7;
      for(let page=x+15;page<x+width;page+=128) {
        g.beginPath();g.moveTo(page,y-2);
        const stop=page+95-(row%4===3?40:0);
        for(let i=page;i<stop;i+=4) {
          if((i+row)%7===0)g.moveTo(i+4,y-2);
          else g.quadraticCurveTo(i+3,y-6-((i+row)%9),i+4,y-2);
        }
        g.stroke();
      }
    }
  }
  g.fillStyle='#d7c6a9';g.fillRect(124,263,8,242);
  g.fillStyle='#bc453d';g.fillRect(275,263,2,242);
  g.fillStyle='#eee2c8';g.fillRect(384,256,128,128);
  for(let n=0;n<16;n++) {
    g.fillStyle=n%4?'#d3c1a3':'#74594d';
    g.fillRect(384,256+n*8,128,2);g.fillRect(384+n*8,256,2,128);
  }
  g.fillStyle='#181a22';g.fillRect(384,384,128,128);
  g.drawImage(canvas,12,25,204,204,410,412,76,76);
  g.fillStyle=gold;g.fillRect(391,384,4,128);
  g.fillStyle='#fff';g.fillRect(0,0,5,5);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide,vertexColors:true});
}

function build(scene,groundAt) {
  // Keep the animated vertices contiguous. Seat-order indices still allow
  // a partial draw if the city's scripted crowd pool is near capacity.
  const penCount=circles.reduce((n,c)=>n+c[4].length,0)*8;
  const vertices=new Array(penCount*3), colors=[],uv=[],indices=[],pens=[];
  const tint=new THREE.Color();
  function quad(a,b,c,d,color,rect,i=vertices.length/3) {
    const [l,t,r,bottom]=rect || [2,2,2,2];
    tint.set(color);
    for(const [j,p] of [a,b,c,d].entries()){
      const v=i+j;
      vertices[v*3]=p[0];vertices[v*3+1]=p[1];vertices[v*3+2]=p[2];
      tint.toArray(colors,v*3);
      uv[v*2]=(j===1||j===2?r:l)/512;
      uv[v*2+1]=1-(j<2?t:bottom)/512;
    }
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  // The sign faces the lawn approach. Give its reverse a separate UV winding.
  const sx=X+2.6, sz=Z+2.9, sy=groundAt(sx,sz);
  const board=(u,h,v)=>[sx+.94*u-.34*v,sy+h,sz+.34*u+.94*v];
  for (const side of [-1,1]) {
    const end=.73*side, face=.055*side;
    quad(board(-end,1.91,face),board(end,1.91,face),board(end,1.18,face),board(-end,1.18,face),'white',[1,1,511,255]);
    const u=end*.74;
    for (const s of [-1,1]){
      const p=.043*s;
      quad(board(u-.043,1.97,p),board(u+.043,1.97,p),board(u+.043,0,p),board(u-.043,0,p),'#995b36');
      quad(board(u+p,1.97,-.043),board(u+p,1.97,.043),board(u+p,0,.043),board(u+p,0,-.043),'#623619');
    }
    quad(board(u-.043,1.97,-.043),board(u+.043,1.97,-.043),board(u+.043,1.97,.043),board(u-.043,1.97,.043),'#be8957');
    quad(board(end,1.91,-.055),board(end,1.91,.055),board(end,1.18,.055),board(end,1.18,-.055),'#95653a');
  }
  quad(board(-.73,1.91,-.055),board(.73,1.91,-.055),board(.73,1.91,.055),board(-.73,1.91,.055),'#dca96b');
  const seats=[];
  for (const [ox,oz,radius,offset,cast] of circles) {
    const cx=X+ox, cz=Z+oz;
    // The raised lawn can sit a few cm above the sampled ground.
    const mat=(u,v,h=.067)=>[cx+u,groundAt(cx+u,cz+v)+h,cz+v];
    quad(mat(-.68,-.44),mat(.68,-.44),mat(.68,.44),mat(-.68,.44),
      cast.length===8?'#d6977a':cast.length===7?'#78b1ae':'#dfbe62',[386,258,510,382]);
    for(let i=-1;i<=1;i++){
      const u=i*.42, v=.08*Math.cos(i*3);
      quad(mat(u-.18,v-.2,.083),mat(u+.14,v-.16,.083),mat(u+.18,v+.2,.083),mat(u-.14,v+.16,.083),
        'white',i===0?[386,386,510,510]:i>0?[258,258,382,510]:[2,258,254,510]);
    }
    cast.forEach((variant,i)=>{
      const theta = offset+i*2*Math.PI/cast.length;
      const dx=Math.cos(theta),dz=Math.sin(theta), x=cx+radius*dx,z=cz+radius*dz;
      const y=groundAt(x,z);
      // Local axes across the page and towards the centre of the circle.
      const point=(u,h,v)=>[x-dz*u-dx*v,y+h,z+dx*u-dz*v];
      if(i%2) quad(point(.18,.38,.54),point(-.18,.38,.54),point(-.18,.52,.14),point(.18,.52,.14),'white',[258,258,382,510]);
      else {
        quad(point(.27,.41,.54),point(0,.38,.54),point(0,.52,.14),point(.27,.55,.14),'white',[2,258,128,510]);
        quad(point(0,.38,.54),point(-.27,.41,.54),point(-.27,.55,.14),point(0,.52,.14),'#eee5d2',[128,258,254,510]);
      }
      const start=pens.length*8;
      // Two tapered faces keep each pencil legible from both sides.
      for(const [du,dv,n] of [[.016,0,0],[0,.016,4]]) {
        quad(point(-du*.42,.463,.33-dv*.42),point(du*.42,.463,.33+dv*.42),
          point(.12+du,.65,.22+dv),point(.12-du,.65,.22-dv),i%2?'#253550':'#d45725',null,start+n);
      }
      pens.push({start,dx,dz});
      seats.push({variant,x,z,cx,cz,end:indices.length});
    });
  }
  const geo=new THREE.BufferGeometry();
  const pos=new THREE.Float32BufferAttribute(vertices,3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position',pos); geo.setAttribute('uv',new THREE.Uint16BufferAttribute(uv.map(x=>Math.round(x*65535)),2,true));
  geo.setAttribute('color',new THREE.Uint8BufferAttribute(colors.map(x=>Math.round(x*255)),3,true));geo.setIndex(indices);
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
    pos.clearUpdateRanges();
    pos.addUpdateRange(0,count*8*3);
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
