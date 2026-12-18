import * as THREE from 'three';
import { FOOD_DOORS } from './food-doors.js';

// Original game lettering. The signs and lit cases share one atlas.
// [fascia, secondary line, trim, lettering, case type, canopy depth]
const designs = {
  benny:['Da Benny','PIZZERIA  •  VIA GOETHE','#8b2721','#fff1be','pizza',.6],
  focacceria:['ANTICA FOCACCERIA','S. FRANCESCO   •   1834','#34231d','#f1cc87','arch',0],
  rocky:['ROCKY','PANI CA MEUSA','#8b2119','#fff1cc','stall',0],
  nino:['Nino u Ballerino','PANI CA MEUSA','#ae2722','#fff6db','hot',1.3],
  kepalle:['kePalle','ARANCINE D’AUTORE','#302017','#e5bc6b','rice',.55],
  franco:["Nni Franco",'U VASTIDDARU   •   DAL 1992','#ffcd45','#441914','hot',.85],
  cappello:['Cappello','PASTICCERIA','#3f211c','#ffdb95','cakes',.7],
  mazzara:['Mazzara','IN RICORDO DELLA STORICA PASTICCERIA','#4e372e','#fae7b1','arch',0],
  spinnato:['SPINNATO','ANTICO CAFFÈ','#183b32','#f6d6a2','cafe',1.6],
  frida:['Frida','PIZZERIA','#17614e','#ffdfc9','pizza',.4],
  poldo:['POLDO','FRIGGITORIA  •  MONDELLO','#116478','#fffdf2','hot',1.15],
  golfo:['Bar del Golfo','PASTICCERIA  •  1970','#294a6a','#ffe4ae','cakes',1.25],
  montepellegrino:['FRIGGITORIA','VIA MONTEPELLEGRINO','#a4391d','#fff3c8','hot',.5],
  davide:['Da Davide','FRIGGITORIA','#263028','#ffda76','hot',.85],
  sanlorenzo:['San Lorenzo','PASTICCERIA','#6b3933','#ffe9cb','cakes',.7],
  amedeo:['Amedeo','FRIGGITORIA','#853421','#ffeba9','hot',.65],
};
const ids=Object.keys(designs);
function paint(g,[title,sub,trim,ink,kind]) {
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const oval=(x,y,w,h,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();};
  const historic=title==='ANTICA FOCACCERIA';
  rect(0,0,384,192,trim);
  rect(6,3,372,1,ink);rect(6,47,372,1,ink);
  if(historic)rect(5,4,374,42,'#f7eed6');
  g.textAlign='center';g.fillStyle=historic?trim:ink;
  g.font=title===title.toUpperCase()?'bold 26px Georgia':'italic bold 32px Georgia';
  g.fillText(title,192,30,357);
  g.font='bold 11px Arial';g.fillText(sub,192,43,360);
  const glow=g.createLinearGradient(0,54,0,190);
  glow.addColorStop(0,'#171315');glow.addColorStop(.36,'#bc8052');glow.addColorStop(.58,'#372927');glow.addColorStop(1,'#141920');
  rect(0,51,384,141,glow);
  for(let i=0;i<12;i++) {
    const x=16+i*32;
    rect(x-1,51,2,15,'#181513');oval(x,68,6,3,'#fff2b3');
    rect(x-14,77,28,17,'#2b2020');
    for(let j=0;j<4;j++)rect(x-11,80+3*j,12+(i*j)%10,1,'#dfbf86');
  }
  for(const x of [0,232]){
    rect(x,109,152,82,trim);
    for(let y=114;y<161;y+=17){
      rect(x,y,152,16,'#503729');rect(x,y,152,2,'#fff7cc');
      for(let j=0;j<8;j++){
        const u=x+10+j*19;
        const sweet=kind==='cakes'||kind==='cafe';
        oval(u,y+12,8,3,'#fff0c2');
        if(sweet){
          rect(u-6,y+6,12,6,j%2?'#7f4331':'#b4c469');
          rect(u-6,y+5,12,2,'#fff2d7');oval(u,y+4,2,2,'#c33334');
        }else{
          oval(u,y+9,kind==='rice'?5:8,kind==='pizza'?3:5,j%2?'#e2a043':'#bf6627');
          oval(u-2,y+8,2,1,kind==='pizza'?'#c22319':'#ffd687');
        }
      }
    }
    rect(x,165,152,2,ink);
    for(let j=0;j<5;j++)rect(x+5+j*30,171,23,15,'#0003');
  }
  rect(154,54,76,138,'#15181f86');
  rect(154,180,76,10,'#dfc5a4');
  for(const x of [186,198])rect(x,120,2,20,'#ebdba6');
  if(kind==='arch')for(const x of [76,308]){
    g.strokeStyle='#291d16';g.lineWidth=6;g.beginPath();g.arc(x,113,67,Math.PI,2*Math.PI);g.stroke();
    for(let k=1;k<8;k++){g.lineWidth=2;g.beginPath();g.moveTo(x,113);g.lineTo(x+66*Math.cos(k*Math.PI/8),113-66*Math.sin(k*Math.PI/8));g.stroke();}
  }
  // Service hatches, individual pizza trays and coffee-bar equipment.
  if(kind==='hot'||kind==='pizza'||kind==='cafe'||kind==='arch'){
    for(const x of [0,232]){
      rect(x,108,152,56,'#282224');rect(x,109,152,3,'#efc482');
      if(kind==='pizza'){
        for(let j=0;j<3;j++){
          const u=x+27+49*j;
          oval(u,150,24,8,'#75655c');oval(u,147,22,8,'#e5ad5a');
          oval(u,146,19,6,'#a53420');
          for(let k=0;k<6;k++)oval(u-14+k*5,144+(k*j+2*k)%5,3,2,'#ffe7ae');
        }
      }else if(kind==='hot'){
        for(let j=0;j<4;j++){
          rect(x+j*37,139,35,17,'#8b8d89');rect(x+j*37+2,142,31,9,'#3a332b');
          for(let k=0;k<7;k++)oval(x+j*37+6+k*4,144+k%3,4,3,j%2?'#db993b':'#b76b29');
        }
        for(let j=0;j<3;j++)rect(x+25+j*45,114,2,29,'#c0aba0');
      }else{
        rect(x+10,125,66,31,'#908784');rect(x+12,132,62,14,'#282525');
        for(let j=0;j<4;j++)rect(x+17+j*15,141,9,6,ink);
        for(let j=0;j<5;j++)rect(x+88+j*11,124+j%3*4,8,32-j%3*4,j%2?'#885331':'#40553b');
      }
      rect(x,156,152,4,'#af9a7b');
      rect(x,162,152,29,'#19131285');
    }
  }
  if(kind==='stall')rect(0,52,384,139,'#4c5152');
}
function material(){
  const c=document.createElement('canvas');c.width=1536;c.height=800;
  const g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,768,1536,32);
  ids.forEach((id,i)=>{g.save();g.translate(i%4*384,(i>>2)*192);paint(g,designs[id]);g.restore();});
  const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({map,vertexColors:true});
}

// One mesh per visible shop. Coordinate origin is the wall, local +Z is out.
function build(id,mat){
  const [,,nx,nz,w]=FOOD_DOORS[id],h=w/2;
  const i=ids.indexOf(id),[, ,trim,ink,kind,depth]=designs[id];
  const pos=[],uv=[],rgb=[],idx=[];
  const cube=new THREE.BoxGeometry();
  function box(a,b,d,X,Y,Z,color,face){
    const base=pos.length/3;
    const c=new THREE.Color(color);
    for(let j=0;j<24;j++){
      const point=cube.attributes.position,normal=cube.attributes.normal;
      pos.push(X+a*point.getX(j),Y+b*point.getY(j),Z+d*point.getZ(j));
      const front=face && normal.getZ(j)>0;
      const shade=.81+.17*normal.getY(j)+.13*normal.getZ(j);
      if(front)rgb.push(1,1,1);else rgb.push(c.r*shade,c.g*shade,c.b*shade);
      const u=front?2+cube.attributes.uv.getX(j)*380:191;
      const v=front?face[0]+(1-cube.attributes.uv.getY(j))*face[1]:1;
      uv.push((i%4*384+u)/1536,front?1-((i>>2)*192+v)/800:.02);
    }
    for(const k of cube.index.array)idx.push(base+k);
  }
  // A white texel below the signs colours the non-textured parts.
  if(kind==='stall'){
    box(w,.94,1,0,.48,0,'#979995');
    box(w+.15,.1,1.12,0,1,0,'#deddd2');
    for(const s of [-1,1])box(.055,2.4,.055,s*(h-.08),1.2,0,'#555963');
    for(let k=0;k<8;k++)box(w/8,.13,1.65,-h+(k+.5)*w/8,2.42,0,k%2?ink:trim);
    box(w,.49,.08,0,2.18,.78,trim,[2,45]);
    for(let k=0;k<6;k++)box(.21,.105,.24,-1+k*.26,1.1,.12,'#d9a259');
    box(.53,.23,.52,.84,1.16,0,'#484243');
  }else{
    box(w,2.83,.29,0,1.34,.11,trim,[53,136]);
    box(w+.08,.77,.45,0,3.07,.17,trim,[1,48]);
    for(const t of [-.5,-.1,0,.1,.5])box(t===0?.045:.095,2.75,.14,t*w,1.36,.31,trim);
    box(w,.065,.5,0,3.48,.2,ink);
    if(depth){
      box(w,.10,depth,0,2.68,.37+depth/2,trim);
      box(w,.14,.05,0,2.59,.37+depth,trim);
      box(w,.025,.05,0,2.53,.4+depth,ink);
    }
    if(kind==='hot'||kind==='pizza')box(w*.39,.08,.58,-w*.3,1.03,.48,'#b3aaa0');
    if(kind==='arch')for(let j=-4;j<=4;j++)box(.13,.095,.24,j*w/10,3.59,.26,'#fff5ca');
  }
  cube.dispose();
  const geo=new THREE.BufferGeometry();
  for(const [key,data,n] of [['position',pos,3],['uv',uv,2],['color',rgb,3]])geo.setAttribute(key,new THREE.Float32BufferAttribute(data,n));
  geo.setIndex(idx);
  const mesh=new THREE.Mesh(geo,mat);mesh.rotation.y=Math.atan2(nx,nz);mesh.name='food-front:'+id;
  // Clear the projecting first-floor balconies at these three addresses.
  if(id==='spinnato'||id==='davide'||id==='montepellegrino')mesh.scale.y=.77;
  return mesh;
}

export function foodFronts(){
  let mat;
  const meshes=new Map();
  return (id,originX,originZ)=>{
    if(!meshes.has(id))meshes.set(id,build(id,mat??=material()));
    const mesh=meshes.get(id);
    const [x,z]=FOOD_DOORS[id];
    mesh.position.set(x-originX,0,z-originZ);
    return mesh;
  };
}
