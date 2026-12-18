// Ground-level details. Positions follow the local street footprints, dimensions
// estimated from the photos rather than surveyed. All coordinates in metres.
import { begin, end, initShared, defMat, frame, groundY, bx, boxPts, cyl, rail, lathe, panel, ringSegs, furniture } from './lmc-kit.js';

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
    if(i===3){
      for(const x of [22,101]){
        rect(x-16,35,32,82,'#302c32');
        g.fillStyle='#d9b69c';g.beginPath();g.arc(x,50,5,0,Math.PI*2);g.fill();
        rect(x-4,81,3,28,'#c3aea0');rect(x+2,81,3,28,'#c3aea0');
        g.fillStyle=x<40?'#b97762':'#a5ab9c';g.beginPath();
        g.moveTo(x-9,57);g.lineTo(x+9,57);g.lineTo(x+5,71);
        g.lineTo(x+13,91);g.lineTo(x-13,91);g.lineTo(x-5,71);g.fill();
        rect(x-16,109,32,3,'#ffe0b5');
      }
    }
    if(i===1)for(const x of [22,102])for(let y=48;y<105;y+=14){
      rect(x-16,y-9,32,12,'#abaaa0');rect(x-16,y+3,32,1,'#ffeec2');
      rect(x-10,y-6,8,6,'#202633');rect(x+2,y-6,8,6,'#202633');rect(x-2,y-5,4,1,'#312c27');
    }
    rect(0,0,128,17,['#463f39','#2e4341','#643431','#343136'][i]);
    if(i){
      g.font='bold 9px sans-serif';g.textAlign='center';g.fillStyle='#f4dfb8';
      g.fillText(['','OTTICA','CAFFÈ','MODA'][i],64,12);
    }
    g.restore();
  }
}
// Giornale di Sicilia, Ungheria3/5/9 (2023) and parking entrance (2024).
// One sheet for the kiosk fascia and four different weathered pier skins.
function ungheriaSigns(g) {
  let seed=376;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<4;i++){
    g.save();g.translate(i*128,0);
    g.beginPath();g.rect(0,0,128,320);g.clip();
    g.fillStyle=['#bc9e7b','#9e8c77','#bda686','#afa694'][i];g.fillRect(0,0,128,320);
    for(let j=0;j<380;j++){
      g.fillStyle=j%2?'#ffc98112':'#2818030b';
      g.fillRect(rand()*128,rand()*320,rand()*8,rand()*98);
    }
    g.fillStyle='#44383366';g.fillRect(0,0,4,320);g.fillRect(123,0,5,320);
    for(let j=0;j<5;j++){
      g.save();g.translate(rand()*62-15,170+rand()*145);g.rotate(rand()*.45-.25);
      g.font='900 italic '+(24+rand()*45)+'px sans-serif';
      g.lineWidth=6;g.strokeStyle='#232122';g.strokeText(['K','83','SUD','Z','PA'][(j+i)%5],0,0);
      g.fillStyle=['#8b9a9a','#b54d39','#ceaf49','#7f615d','#925574'][(j+2*i)%5];
      g.fillText(['K','83','SUD','Z','PA'][(j+i)%5],0,0);g.restore();
    }
    for(let j=0;j<10;j++){
      g.strokeStyle=['#271728','#344d45','#811e29'][j%3];g.lineWidth=1.6;
      g.beginPath();const x=rand()*112,y=120+rand()*190;
      g.moveTo(x,y);g.bezierCurveTo(x+45,y-47,x-30,y+50,x+33,y-14);g.stroke();
    }
    g.restore();
  }
  g.fillStyle='#114e47';g.fillRect(0,320,512,192);
  g.fillStyle='#2055a4';g.fillRect(9,330,108,110);
  g.fillStyle='#fff';g.font='bold 104px sans-serif';g.fillText('P',28,423);
  g.font='bold 41px sans-serif';g.fillText('PARCHEGGIO',135,376);
  g.font='bold 33px sans-serif';g.fillText('PIAZZALE UNGHERIA',135,422);
  g.fillStyle='#f6f0cf';g.fillRect(0,451,512,61);
  g.fillStyle='#164b44';g.font='bold 32px sans-serif';g.fillText('USCITA     ↑        INGRESSO',42,492);
}
const signs=()=>defMat('ungheriaSigns',512,512,[1,1],ungheriaSigns);
function planter(x,z){
  const y=groundY(x,z);
  furniture('planter',x,y,z,.33,0,1.45,()=>{
    cyl('flat',.37,.25,.59,8,{p:[x,y,z],c:'#383a36'});
    cyl('flat',.405,.4,.08,8,{p:[x,y+.55,z],c:'#55524b'});
    cyl('flat',.04,.07,.77,5,{p:[x,y+.57,z],c:'#8a6945'});
    for(let i=0;i<12;i++){
      const a=i*2.4;
      cyl('flat',0,.087,.74,3,{p:[x,y+1.24,z],ry:a,rx:.52+i%4*.33,
        c:['#53642b','#304626','#819341'][i%3],open:true});
    }
  });
}
// Centre the booth on the raised splitter. Keep both striped arms raised
// so neither service lane requires a scripted interaction.
const unit=1/Math.sqrt(5),gateX=-530.6+17.55*unit,gateZ=-636.1-24.9*unit;
function entrance(){
  initShared(); signs();
  const y=groundY(gateX,gateZ), M=frame(gateX,y,gateZ,-2*unit,unit);
  begin(y);
  const green='#205449',cream='#efebce',red='#ca3526';
  block(M,-1.21,1.21,-.3,1.13,-1.65,1.65,green);
  block(M,-1.15,1.15,1.13,2.37,-1.59,1.59,'#24383c');
  block(M,-.04,.04,1.2,2.3,1.59,1.64,green);
  block(M,-1.01,-.54,1.34,1.96,1.59,1.63,cream);
  for(let i=0;i<5;i++)block(M,-.96,-.61,1.8-i*.08,1.82-i*.08,1.63,1.65,green);
  for(const s of [-1,1]){
    for(const z of [-1.58,0,1.58])block(M,s*1.15-.055,s*1.15+.055,1.1,2.42,z-.055,z+.055,green);

    for(let i=0;i<10;i++)block(M,s*1.21-.02,s*1.21+.02,.12,1.1,i*.32-1.52,i*.32-1.49,'#487668');
    const a=s*1.71;
    block(M,a-.19,a+.19,-.2,1.14,2.14,2.6,'#e4ad33');
    block(M,a-.2,a+.2,.91,1.2,2.13,2.61,iron);
    block(M,a-.14,a+.14,.98,1.11,2.61,2.63,'#67c987');
    for(let j=0;j<8;j++)block(M,a-.065,a+.065,1.2+j*.4,1.6+j*.4,2.32,2.42,j%2?red:cream);
  }
  for(const h of [1.14,2.29])block(M,-1.26,1.26,h,h+.07,-1.67,1.67,cream);
  block(M,-1.44,1.44,2.37,2.57,-1.9,1.9,green);
  block(M,-1.55,1.55,2.57,2.65,-2,2,cream);
  block(M,-1.34,1.34,2.65,3.65,1.45,1.55,green);
  panel('ungheriaSigns',2.68,1,{M,p:[0,2.65,1.57],uvo:[0,.002],uvk:[1,.37]});
  for(const side of [-1,1])planter(gateX+side*1.4*unit-4*unit,gateZ+side*2.8*unit+2*unit);
  return end('Parcheggio Piazzale Ungheria');
}

// Recessed windows in the limestone end wall facing the INA tower.
function endWall(M,r){
  defMat('ungEnd',256,256,[1,1],g=>{
    for(let i=0;i<2;i++){
      g.fillStyle='#bcb19d';g.fillRect(0,128*i,256,128);
      for(let j=0;j<2;j++){
        const u=j*128,v=i*128;
        g.fillStyle='#887965';g.fillRect(u+25,v+19,78,93);
        g.fillStyle=['#302f2e','#383633','#454242','#404048'][2*i+j];
        g.fillRect(u+29,v+22,70,87);
        g.fillStyle='#807465';g.fillRect(u+62,v+22,4,87);
        g.fillRect(u+29,v+49,70,4);g.fillRect(u+29,v+77,70,3);
        g.fillStyle='#655b4f';g.fillRect(u+28,v+21,72,6+((i+j)%3)*8);
        g.fillStyle='#ede3d0';g.fillRect(u+22,v+109,84,4);
      }
    }
  });
  block(M,-r,r,4.75,25.78,-.18,1.61,'#e1d4bc','marble');
  panel('ungEnd',2*r,20.1,{M,p:[0,5.1,1.66],uvk:[5,3],noao:false});
  for(let i=0;i<=10;i++){
    const a=-r+i*r/5;
    block(M,a-.14,a+.14,5,25.28,1.6,1.94,'#e3d9c6','marble');
  }
  for(const h of [5,8.4,18.45,25.26])block(M,-r,r,h-.13,h+.13,1.61,2.12,'#e9e2cc','marble');
}
function arcade(x0,z0,x1,z1,depth,bays,overhang,terminal=false){
  const length=Math.hypot(x1-x0,z1-z0), ux=(x1-x0)/length, uz=(z1-z0)/length;
  const nx=-uz,nz=ux, x=(x0+x1)/2,z=(z0+z1)/2, h=4.8;
  const name='Portici di Piazzale Ungheria '+x0;
  const walls=[],pitch=(length-1)/bays;
  const columns=Array.from({length:bays+1},(_,i)=>i*pitch-(length-1)/2);
  // The raised roadway cuts diagonally across the pavement. Keep the
  // whole plinth inside the curb, including at the narrow end of each run.
  const d=depth-overhang;
  const skin=i=>bays>6 && i>0 && i<bays && i%6>=2 && i%6<=4 ? (i%6===3?3.35:1.32) : 0;
  for(const [i,a] of columns.entries()) walls.push(...hard(boxPts(x+ux*a,z+uz*a,nx,nz,skin(i)||.74,.74,d),h));
  function build(){
    initShared();
    defMat('ungheriaGlass',512,128,[1,1],displays);
    const y=groundY(x,z),M=frame(x,y,z,nx,nz);
    begin(y);
    const beam=(a,b,v,w,j,k,c,key)=>block(M,a,b,v,w,j,k,c,key);
    const r=length/2;
    signs();
    if(terminal)endWall(M,r);
    rail(M,length,.91,{p:[0,h,depth-.16],c:'#494942'});
    beam(-r,r,h-.38,h,-.12,depth,'#ded3bd','marble');
    beam(-r,r,h-.43,h-.34,depth-.18,depth+.03,'#6b6359');
    beam(-r,r,h-.47,h-.37,.45,.8,'#958975');
    for(const [i,a] of columns.entries()){
      const foot=groundY(x+ux*a+nx*d,z+uz*a+nz*d)-y;
      const top=foot+.55;
      if(!skin(i)){
        beam(a-.33,a+.33,top,h-.6,d-.33,d+.33,'#cec4b2','marble');
        beam(a-.37,a+.37,foot-.45,top,d-.37,d+.37,'#545456','marble');
      }
      beam(a-.38,a+.38,h-.6,h-.38,d-.38,d+.38,'#948777');
      if(skin(i)){
        const width=skin(i);
        beam(a-width/2,a+width/2,foot-.23,h-.4,d-.36,d+.36,'#ad987f');
        for(const side of [-1,1]) panel('ungheriaSigns',width,h-.46-foot,{
          M,p:[a,foot+.05,d+side*.38],ry:side===1?0:Math.PI,uvo:[(i%4)*.25+.002,.38],uvk:[.246,.618],noao:false});
      }
      if(i>0 && i%6===1)planter(x+ux*(a-.97)+nx*d,z+uz*(a-.97)+nz*d);
      if(!i) continue;
      const mid=a-pitch/2;
      beam(mid-.04,mid+.04,h-.78,h-.36,d*.55-.04,d*.55+.04,iron);
      cyl('flat',.1,.32,.16,8,{M,p:[mid,h-.94,d*.55],c:'#423e37'});
      cyl('flat',.25,.23,.07,8,{M,p:[mid,h-1.01,d*.55],c:'#fff0c9',noao:true});
      beam(a-pitch,a,-1.1,h-.44,-.18,.28,'#453e38');
      const shop=(i+bays+Math.floor(i/5))%4;
      panel('ungheriaGlass',pitch-.38,4.12,{M,p:[mid,.015,.31],uvo:[shop*.25+.002,0],uvk:[.246,1]});
      // Projecting double-sided shop signs read along the covered walk.
      if(shop && i%2 && !terminal && bays>6){
        const edge=mid-pitch*.33;
        beam(edge-.04,edge+.04,2.93,3.4,.28,1.48,'#222523');
        for(const side of [-1,1])panel('ungheriaGlass',1.12,.36,{
          M,p:[edge+side*.05,3,.89],ry:side*Math.PI/2,uvo:[shop*.25+.003,.875],uvk:[.244,.12]});
      }
      beam(a-pitch+.14,a-.14,4.12,4.24,.27,.54,'#988570');
    }
    return end(name);
  }
  return {name,x,z,radius:length/2+1,walls,build,
    landingSurfaces:()=>[[boxPts(x,z,nx,nz,length,depth,depth/2).flat(),groundY(x,z)+h]]};
}
export const PIAZZE=[
  {name:'Parcheggio Piazzale Ungheria',x:gateX,z:gateZ,radius:6,build:entrance,
    walls:hard(boxPts(gateX,gateZ,-2*unit,unit,2.42,3.3),2.65)},
  {name:'Croce dei Vespri',x:401,z:95,radius:4,build:vespri,
    walls:[...hard(boxPts(401,95,.83,.558,2.8,2.8),1.5),...hard(boxPts(401,95,.83,.558,.8,.8),7.1)]},
  {name:'Giardino Pitrè',x:-675,z:-784,radius:10,build:garden},
  arcade(-523,-633.4,-506,-601.7,4.05,5,.65),
  arcade(-413.7,-688,-523,-633.4,4.3,19,1.1),
  arcade(-502,-670.8,-385.7,-728.42,4.2,21,1.48),
  arcade(-381.9,-730.3,-371.1,-708.9,3.95,5,.8,true)
];
