// Ground-level details. Positions follow the local street footprints, dimensions
// estimated from the photos rather than surveyed. All coordinates in metres.
import { begin, end, initShared, defMat, frame, groundY, bx, boxPts, cyl, lathe, panel, ringSegs, furniture } from './lmc-kit.js';

const hard = (points,h) => ringSegs(points).map(w=>Object.assign(w,{aboveGround:h}));
const iron = '#292f2b';
const block = (M,x0,x1,y0,y1,z0,z1,c,key='flat') => bx(key,M,x0,x1,y0,y1,z0,z1,{c});

// Palazzo Gangi side of the square. Palermoviva, Piazza Croce dei Vespri:
// stepped pedestal, marble shaft and cross, iron precinct.
function vespri(){
  initShared();
  const y=groundY(401,95), M=frame(401,y,95,.83,.558);
  begin(y);
  const step=(r,a,b,c)=>block(M,-r,r,a,b,-r,r,c,'marble');
  step(1.6,-.35,.13,'#b7afa4'); step(1.42,.13,.29,'#d8cdbb');
  step(1.26,.29,.44,'#e0d7c7'); step(.78,.44,.62,'#c3b6a4');
  step(.64,.62,1.44,'#ebdfce'); step(.73,1.44,1.58,'#fff5dc');
  lathe('marble',[[.56,1.58],[.56,1.72],[.42,1.76],[.5,1.87],[.37,1.97],
    [.3,4.93],[.37,4.98],[.36,5.08],[.5,5.27],[.5,5.36]],16,{M,c:'#f4ead9'});
  step(.5,5.36,5.48,'#f2efdf'); step(.26,5.48,5.64,'#d8c7aa');
  for(const [a,b] of [[.1,1.02],[.067,1.07]]){
    block(M,-a,a,5.64,5.64+1.42*b,-a,a,'#fff8ea','marble');
    block(M,-.52*b,.52*b,6.61-a,6.61+a,-a,a,'#fff8ea','marble');
  }
  for(let k=0;k<4;k++){
    const face=frame(401,y,95,Math.cos(.592+k*Math.PI/2),Math.sin(.592+k*Math.PI/2));
    for(const h of [.57,1.25]) block(face,-1.16,1.16,h,h+.04,1.13,1.17,iron);
    for(let i=-6;i<6;i++){
      const x=i*1.15/6;
      block(face,x-.019,x+.019,.44,1.39,1.13,1.17,iron);
      cyl('flat',0,.057,.13,4,{M:face,p:[x,1.39,1.15],c:iron,open:true});
    }
  }
  return end('Croce dei Vespri');
}

// Giardino Pitrè. Keep the existing stone bust and mature trees. Four
// clipped beds leave axial paths to the pedestal and breaks for benches.
function garden(){
  initShared();
  defMat('pitreLeaves',128,128,[1.3,1.3],g=>{
    g.fillStyle='#49632c';g.fillRect(0,0,128,128);
    let s=123;
    const r=()=> (s=s*16807%2147483647)/2147483647;
    for(let i=0;i<2900;i++){
      g.fillStyle=['#2c4828','#789440','#54732d','#99ad50'][i%4];
      g.fillRect(r()*128,r()*128,1+r()*4,1+r()*4);
    }
  });
  defMat('pitreFlower',128,128,[1.6,1.6],g=>{
    let s=83;
    const r=()=> (s=s*16807%2147483647)/2147483647;
    g.fillStyle='#32401c';g.fillRect(0,0,128,128);
    for(let i=0;i<2200;i++){
      g.fillStyle=['#1d3018','#66783a','#889845','#50682a'][i%4];
      g.fillRect(r()*128,r()*128,2+r()*5,2+r()*3);
    }
    for(let i=0;i<65;i++){
      const x=r()*128,z=r()*128;
      g.fillStyle=['#dd4745','#ffb346','#faf2db'][i%3];
      for(let j=0;j<6;j++) g.fillRect(x+Math.cos(j)*3,z+Math.sin(j)*3,3,3);
      g.fillStyle='#fff685';g.fillRect(x,z,2,2);
    }
  });
  const y=groundY(-675,-784);
  begin(y);
  for(let k=0;k<4;k++){
    const a=k*Math.PI/2-.42, nx=Math.sin(a),nz=Math.cos(a);
    const M=frame(-675,y,-784,nx,nz);
    const hedge=(x,X,z,Z,h)=>{
      block(M,x-.08,X+.08,-.28,.18,z-.08,Z+.08,'#d2c3a9','marble');
      block(M,x,X,.17,h,z,Z,'#ffffff','pitreLeaves');
    };
    hedge(1.4,5.65,1.4,2,.72);hedge(1.4,2,2,5.65,.72);
    hedge(5.05,5.65,2,5.65,.83);hedge(2,5.05,5.05,5.65,.83);
    block(M,2,5.05,-.2,.61,2,5.05,'#ffffff','pitreFlower');
    const x=-675+nz*3.4+nx*6.2,z=-784-nx*3.4+nz*6.2;
    furniture('bench',x,y,z,nz,-nx,.94,()=>{
      for(const u of [2.65,4.15]) block(M,u,u+.09,-.18,.49,5.96,6.49,iron);
      for(let i=0;i<3;i++){
        block(M,2.35,4.45,.46,.52,5.91+i*.2,6.09+i*.2,'#885835');
        block(M,2.35,4.45,.55+i*.14,.67+i*.14,5.88,5.97,'#774831');
      }
      for(const u of [2.65,4.15]) block(M,u,u+.08,.4,.94,5.8,5.89,iron);
    });
  }
  return end('Giardino Pitrè');
}

// Piazzale Ungheria, west return and the two sides of the pedestrian
// passage. Keep the canopy outside the solid apartment footprints, with
// collision only at the individual piers. GdS, Ungheria9 (October 2023).
// Four shop bays in one shared texture instead of modelling every
// shutter rib and shelf on both sides of the block.
function displays(g){
  for(let i=0;i<4;i++){
    g.save(); g.translate(128*i,0);
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
    rect(0,0,128,128,'#27272a');
    if(!i){
      for(let y=18;y<123;y+=4){
        rect(3,y,122,3,'#68635e');rect(3,y,122,1,'#827c75');
      }
    }else{
      const glow=g.createLinearGradient(0,20,0,125);
      glow.addColorStop(0,'#18222a');glow.addColorStop(.43,'#664836');glow.addColorStop(1,'#241f1e');
      rect(3,20,122,102,glow);
      for(let y=42;y<110;y+=21){
        for(let j=0;j<16;j++){
          const h=5+(y*j+i)%10;
          rect(5+j*7.5,y-h,6,h,['#b87b58','#d2af7e','#afa987','#76634e','#ceb399'][(j*i+y)%5]);
        }
        rect(4,y,120,3,'#41372e');rect(4,y,120,1,'#f5c780');
      }
      rect(44,20,37,104,'#242629');rect(47,35,31,79,'#384043');
      rect(3,21,122,96,'#58758c30');
      for(const x of [3,25,44,80,101,123])rect(x,20,2,102,'#1c2024');
      rect(4,32,119,2,'#242629');rect(74,72,1,13,'#f0c888');
      rect(5,21,117,2,'#f9ddb1');
    }
    rect(0,0,128,17,['#463f39','#2e4341','#643431','#343136'][i]);
    if(i){
      g.font='bold 9px sans-serif';g.textAlign='center';g.fillStyle='#f4dfb8';
      g.fillText(['','OTTICA','CAFFÈ','MODA'][i],64,12);
    }
    g.restore();
  }
}
function arcade(x0,z0,x1,z1,depth,bays,overhang){
  const length=Math.hypot(x1-x0,z1-z0), ux=(x1-x0)/length, uz=(z1-z0)/length;
  const nx=-uz,nz=ux, x=(x0+x1)/2,z=(z0+z1)/2, h=4.8;
  const name='Portici di Piazzale Ungheria '+x0;
  const walls=[],pitch=(length-1)/bays;
  const columns=Array.from({length:bays+1},(_,i)=>i*pitch-(length-1)/2);
  // The raised roadway cuts diagonally across the pavement. Keep the
  // whole plinth inside the curb, including at the narrow end of each run.
  const d=depth-overhang;
  for(const a of columns) walls.push(...hard(boxPts(x+ux*a,z+uz*a,nx,nz,.74,.74,d),h));
  function build(){
    initShared();
    defMat('ungheriaGlass',512,128,[1,1],displays);
    const y=groundY(x,z),M=frame(x,y,z,nx,nz);
    begin(y);
    const beam=(a,b,v,w,j,k,c,key)=>block(M,a,b,v,w,j,k,c,key);
    const r=length/2;
    beam(-r,r,h-.38,h,-.12,depth,'#ded3bd','marble');
    beam(-r,r,h-.43,h-.34,depth-.18,depth+.03,'#6b6359');
    beam(-r,r,h-.47,h-.37,.45,.8,'#958975');
    for(const [i,a] of columns.entries()){
      const foot=groundY(x+ux*a+nx*d,z+uz*a+nz*d)-y;
      const top=foot+.55;
      beam(a-.33,a+.33,top,h-.6,d-.33,d+.33,'#cec4b2','marble');
      beam(a-.37,a+.37,foot-.45,top,d-.37,d+.37,'#545456','marble');
      beam(a-.38,a+.38,h-.6,h-.38,d-.38,d+.38,'#948777');
      if(!i) continue;
      const mid=a-pitch/2;
      beam(mid-.04,mid+.04,h-.78,h-.36,d*.55-.04,d*.55+.04,iron);
      cyl('flat',.1,.32,.16,8,{M,p:[mid,h-.94,d*.55],c:'#423e37'});
      cyl('flat',.25,.23,.07,8,{M,p:[mid,h-1.01,d*.55],c:'#fff0c9',noao:true});
      beam(a-pitch,a,-1.1,h-.44,-.18,.28,'#453e38');
      panel('ungheriaGlass',pitch-.38,4.12,{M,p:[mid,.015,.31],uvo:[i%4*.25+.002,0],uvk:[.246,1]});
      beam(a-pitch+.14,a-.14,4.12,4.24,.27,.54,'#988570');
    }
    return end(name);
  }
  return {name,x,z,radius:length/2+1,walls,build,
    landingSurfaces:()=>[[boxPts(x,z,nx,nz,length,depth,depth/2).flat(),groundY(x,z)+h]]};
}
export const PIAZZE=[
  {name:'Croce dei Vespri',x:401,z:95,radius:4,build:vespri,
    walls:[...hard(boxPts(401,95,.83,.558,2.8,2.8),1.5),...hard(boxPts(401,95,.83,.558,.8,.8),7.1)]},
  {name:'Giardino Pitrè',x:-675,z:-784,radius:10,build:garden},
  arcade(-523,-633.4,-506,-601.7,4.05,5,.65),
  arcade(-413.7,-688,-523,-633.4,4.3,19,1.1),
  arcade(-502,-670.8,-401,-720.8,4.2,18,1.48)
];
