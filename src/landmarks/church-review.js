// Geometry for previously generic parcels. See docs/faithfulness/photo-register.json,
// indexed as in church-survey.js. Preserve the exact parcel and ground collider.
// The roof folds are cut through the triangulated ring, so even concave lots
// have no spans crossing the neighbouring street or cloister.
import * as THREE from 'three';
import { begin, end, initShared, bx, lathe, cyl, frame, groundRange, groundY, obb, centroid, pairsOf, part, extrude, defMat, panel, noiseDots } from './lmc-kit.js';
import { survey } from './church-survey.js';

const roofColor = {
  clay:'#bc7651', terracotta:'#b46d4a', red:'#a1503c', orange:'#cb8053',
  pale:'#cf9f79', brown:'#7a5c47', sand:'#cfb79b', rose:'#d29883',
  charcoal:'#625d5b', slate:'#777879', terrace:'#a69e92', silver:'#b6bec5',
  mixed:'#ad6243', zinc:'#a6b1be', chalk:'#e2dac8', fan:'#ded1bd',
  court:'#e4d8c8', radial:'#726963', rays:'#ac5040', canopy:'#dcd3bf',
  drum:'#495158', dome:'#595651', rotunda:'#b36b54', round:'#bcb7ac', cross:'#aaa194'
};
function cover(pts, y, type) {
  const {cx,cz,ux,uz,vx,vz,w,d} = obb(pts);
  const M = frame(cx,y,cz,ux,uz);
  const color = roofColor[type];
  const tiled = ['clay','red','terracotta','mixed','brown','pale','orange','zinc'].includes(type);
  const across = p => (p[0]-cx)*vx + (p[1]-cz)*vz;

  const rise = tiled ? Math.min(d * (type==='zinc' ? .085 : .16), 3.2) : 0;
  const height = p => y + .18 + rise * (1-Math.abs(across(p))*2/d);
  const surface = [], trim = [];
  function triangle(a,b,c) {
    if ((b[1]-a[1])*(c[0]-a[0]) < (b[0]-a[0])*(c[1]-a[1])) [a,b] = [b,a];
    for (const p of [a,b,c]) surface.push(p[0],height(p),p[1]);
  }
  // Shared ridge intersections, independently clipped on either slope.
  function cross(a,b) {
    const f = across(a)/(across(a)-across(b));
    return [a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])];
  }
  for (const face of THREE.ShapeUtils.triangulateShape(pts.map(([x,z])=>new THREE.Vector2(x,z)), [])) {
    const tri=face.map(i=>pts[i]);
    if (!rise) { triangle(...tri); continue; }
    for (const side of [-1,1]) {
      const poly=[];
      tri.forEach((a,k)=>{
        const b=tri[(k+1)%3];
        if (side*across(a)>=0) poly.push(a);
        if (across(a)*across(b)<0) poly.push(cross(a,b));
      });
      for(let k=2;k<poly.length;k++) triangle(poly[0],poly[k-1],poly[k]);
    }
  }
  const ccw=pts.reduce((s,p,i)=>s+p[0]*pts[(i+1)%pts.length][1]-p[1]*pts[(i+1)%pts.length][0],0)>0;
  function edge(a,b) {
    const p=[a[0],y-.04,a[1]], q=[b[0],y-.04,b[1]];
    const r=[a[0],height(a),a[1]], s=[b[0],height(b),b[1]];
    trim.push(...p,...q,...r,...r,...q,...s);
  }
  pts.forEach((p,i)=>{
    const q=pts[(i+1)%pts.length], [a,b]=ccw?[q,p]:[p,q];
    if(rise && across(a)*across(b)<0) { const k=cross(a,b); edge(a,k); edge(k,b); }
    else edge(a,b);
  });
  function emit(points,key,c) {
    if(!points.length)return;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    g.computeVertexNormals(); part(key,g,{c,noao:true});
  }
  emit(surface,type==='zinc'?'lead':tiled?'tile':'flat',color);
  emit(trim,'flat',type==='radial'?'#bd5d4a':'#e4d4b5');
  const deck=(x,z,r,h,c)=>cyl('flat',r,r,h,18,{p:[x,y+.13,z],c,noao:true});
  if (type==='dome') {
    const r=d*.30;
    lathe('flat',[[0,0],[r,0],[r,.6],[r*.93,r*.37],[r*.7,r*.65],[r*.37,r*.82],[0,r*.86]],20,{M,c:'#e5ab92'});
    deck(cx,cz,1.1,r*.86+1.6,'#e9d8ba');
    deck(cx-1.3,cz+11,3.25,1.25,'#dfab96');
  } else if(type==='round') {
    deck(-2085,-3051,12.3,1.15,'#a8a499');
    deck(-2085,-3051,11.75,1.32,'#f3f0e3');
  } else if(type==='rotunda'||type==='drum') {
    const r=d*.45, dark=type==='drum';
    lathe('flat',[[0,0],[r,0],[r,.76],[r-.3,.76],[r-.3,.52],[0,dark?2.7:1.35]],18,{M,c:color});
    if(dark) deck(cx,cz,1.5,3.1,'#847968');
  } else if(type==='cross') {
    const T = frame(-1730,y,-2952,.96,-.28);
    for (const [a,b] of [[15,5],[5,10]]) bx('tile',T,-b,b,.17,b===5?1:1.18,-a,a,{c:'#ba7556'});
    for(const s of [-1,1]) deck(-1730+s*9.6,-2952-s*2.8,4.9,1.03,'#ae6446');
  } else if(type==='radial'||type==='rays') {
    const radius=d*.43;
    cyl('flat',.35,radius,3.25,8,{M,p:[0,.18,0],c:color});
    for(let i=0;i<8;++i) {
      const a=i*Math.PI/4;
      const F=frame(cx,y,cz,Math.sin(a),Math.cos(a));
      const l=Math.hypot(3.25,radius);
      bx('flat',F,-.11,.11,1.82,1.98,radius/2-l/2,radius/2+l/2,{c:'#efe3d2',rx:Math.atan2(3.25,radius)});
    }
  } else if(type==='court'||type==='terrace'||type==='mixed'||type==='fan') {
    const court=type==='court', l=w*(court?.39:.26), r=d*(court?.19:.11);
    bx('flat',M,-r,r,.2,.25,-l,l,{c:court?'#968d83':'#cdc1ac'});
    if (court) for (const s of [-1,1]) bx('flat',M,s*r-.1,s*r+.1,.2,.46,-l,l,{c:'#edded0'});
  }
}

const finishes={ivory:'#eee5d6',cream:'#e8d4b7',white:'#f0ecde',pink:'#dca593',rose:'#e3bea6',ochre:'#ca9866',sand:'#d7b78f',ashlar:'#bba888',stone:'#ac9878',rubble:'#a5947e'};
function paint(g,base,hood,light,details,n) {
  const [paper,ink,wood,dim]=['#f2e4c8','#51443b','#5a3425','#242426'];
  const line=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const oval=(x,y,a,b,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);g.fill();};
  const lintel=(x,y,w)=>{
    line(x,y,w,12,'#53341e60');line(x-1,y,w+2,6,ink);line(x-3,y-2,w+6,5,paper);
  };
  line(0,0,256,384,finishes[base]);
  if(['ashlar','rubble','stone'].includes(base)) for(let i=0;i<26;i++) {
    line(0,i*15,256,1,'#46302055');
    for(let x=(i%2)*16;x<256;x+=32) line(x,i*15,1,15,'#46302055');
  }
  line(0,350,256,34,'#59462a4d');
  line(0,0,256,11,'#3425163a');
  if(details.has('order')) lintel(0,152,256);
  const aperture=(x,y,w,h,arched=false)=>{
    const r=w/2;
    if(arched){oval(x,y,r+5,r+5,ink);oval(x,y,r+3,r+3,paper);oval(x,y,r,r,dim);}
    else lintel(x-r-5,y-7,w+10);
    line(x-r-4,y,w+8,h+3,paper);line(x-r,y,w,h,dim);
    for(let k=3;k<w;k+=7)line(x-r+k,y,1,h,'#b4ac92');
    line(x-r,y+h/2,w,2,'#b4ac92');line(x-r-6,y+h,w+12,4,paper);
  };
  function portal(x,w,h) {
    const y=384-h,r=w/2;
    line(x-r-17,y-8,w+34,h+8,'#3f302884');
    line(x-r-13,y-3,w+26,h+3,'#b99c78');
    if(hood==='round') {oval(x,y,r+9,r+9,paper);oval(x,y,r,r,dim);}
    if(hood==='scroll') {oval(x,y-6,r+16,24,ink);oval(x,y-3,r+12,22,paper);oval(x,y,r+10,14,'#ad9071');}
    if(hood==='triangle'||hood==='split') for(const s of [-1,1]) {
      g.save();g.translate(x+s*(r+12),y-7);g.rotate(s*.46);
      const d=(r+12)*(hood==='split'?.69:1.12);lintel(s===1?-d:0,0,d);g.restore();
    }
    if(hood!=='round')lintel(x-r-14,y-7,w+28);
    line(x-r,y,w,h,dim);
    for(const s of [-1,1]) {
      line(x+s*(r+8)-3,y,6,h,paper);
      for(let j=0;j<4;j++){
        const l=x+s*r*.47-r*.38,t=y+8+j*(h-12)/4;
        line(l,t,r*.76,h*.2,wood);line(l,t,r*.76,2,'#a46c47');line(l,t,2,h*.2,'#966243');
      }
      oval(x+s*4,y+h*.56,2,3,'#ddbd80');
    }
  }
  if(hood!=='none')portal(details.has('offset')?78:128,hood==='wide'?93:62,n===43?176:130);
  if(details.has('doors'))for(const x of [30,226])portal(x,23,98);
  if(details.has('shutter'))for(let i=0;i<23;i++)line(160,246+i*6,85,5,ink);
  if(light==='eye')for(const [r,c] of [[32,ink],[30,paper],[26,'#9a825f'],[22,dim]])oval(128,103,r,r,c);
  if(light==='thermal') {
    oval(128,135,72,61,paper);oval(128,135,62,53,dim);line(50,135,156,65,finishes[base]);
    for(const x of [104,152])line(x-4,78,8,58,paper);lintel(54,135,148);
  }
  if(light==='three'||light==='pair')for(const x of light==='three'?[60,128,196]:[57,199])aperture(x,103,27,56,light==='three');
  if(light==='grid'||light==='square'||light==='tall'||light==='cross'||light==='small')aperture(128,58,light==='small'?26:44,light==='tall'?76:47);
  if(light==='cross') {line(124,58,8,47,paper);line(106,78,44,8,paper);}
  if(light==='offset'){aperture(48,72,23,39);aperture(201,108,20,37);}
  if(light==='niche'||details.has('niche')||light==='icon'){
    const y=n===43?144:162;
    oval(128,y,23,23,paper);oval(128,y,19,20,ink);line(109,y,38,44,ink);
    oval(128,y,6,7,paper);oval(128,y+22,10,17,paper);lintel(103,y+42,50);
  }
  noiseDots(g,256,384,1150,2,n+53,['#ffffff30','#472e1918','#241e1a22']);
}

function frontage(n,fr,h,style) {
  const [x,z,nx,nz,width]=fr;
  const [base,hood,light,...flags]=style.split(' '), details=new Set(flags);
  const F=frame(x,groundY(x,z),z,nx,nz), w=Math.min(width,17), r=w/2;
  const key='surveyChurch'+n;
  defMat(key,256,384,[w,h],g=>paint(g,base,hood,light,details,n));
  panel(key,w,h,{M:F,p:[0,0,.11]});
  const stone='#d4bb98', pale='#f0e3c9';
  const box=(a,b,c,d,depth,col=pale)=>bx('flat',F,a,b,c,d,-.16,depth,{c:col});
  box(-r-.1,r+.1,h-.15,h+.13,.42);
  box(-r,r,h-.32,h-.15,.24,stone);
  if(details.has('columns')||details.has('pillars')||details.has('order')){
    for(const s of [-1,1]) {
      const a=s*(r-.39);
      box(a-.24,a+.24,0,h-.14,.28,details.has('pillars')?'#b0906c':pale);
      box(a-.34,a+.34,0,.65,.37,stone);
      box(a-.34,a+.34,h-.59,h-.36,.39);
      if(details.has('columns')) cyl('flat',.18,.23,h*.347,8,{M:F,p:[s*w*.19,0,.28],c:stone});
    }
    if(details.has('order'))box(-r,r,h*.60,h*.60+.22,.47);
  }
  if(details.has('gable')||details.has('curve')||details.has('centre')) {
    const top=new THREE.Shape(), a=details.has('centre')?r*.55:r, b=Math.min(2.6,a*.42);
    top.moveTo(-a,0);
    if(details.has('curve')) top.bezierCurveTo(-a*.36,0,-a*.63,b,0,b).bezierCurveTo(a*.63,b,a*.36,0,a,0);
    else {top.lineTo(0,b);top.lineTo(a,0);}
    top.closePath();extrude('flat',top,.55,{M:F,p:[0,h,-.36],cs:4,c:finishes[base]});
    if(!details.has('curve')) for(const s of [-1,1])
      bx('flat',F,s*a*.5-Math.hypot(a,b)*.51,s*a*.5+Math.hypot(a,b)*.51,h+b*.5,h+b*.5+.19,-.48,.31,{rz:-s*Math.atan2(b,a),c:pale});
  }
  const slots=details.has('triple')?3:details.has('double')?2:flags.some(f=>['right','rear','tower','loggia'].includes(f))?1:0;
  if(slots) {
    const off=details.has('right')?r-1.02:details.has('tower')?-r+1.1:0;
    const rear=details.has('rear')?-5:0;
    const tall=details.has('tower')||details.has('rear');
    const y=h+(details.has('curve')||details.has('gable')?Math.min(2.6,r*.42):0);
    const b=slots*.78+.17;
    const bar=(a,c,y0,y1,depth=.06,col=stone)=>bx('flat',F,a+off,c+off,y0,y1,rear-(tall?1.9:.58),rear+depth,{c:col});
    bar(-b,b,h,y+.26);
    for(let k=0;k<=slots;k++) {
      const a=(k-slots*.5)*1.56;
      bar(a-.17,a+.17,y+.24,y+2.08);
      if(k<slots&&!details.has('loggia'))cyl('flat',.21,.41,.71,8,{M:F,p:[off+a+.78,y+1.23,rear-.26],c:'#544c36'});
    }
    bar(-b-.11,b+.11,y+2.08,y+2.34,.19,pale);
  }
  if(details.has('steps')) for(let i=0;i<3;i++)box(-2.2-i*.14,2.2+i*.14,-.26,.35-i*.11,.34+i*.21);
}
function parcel([n,id,name,h,flat,type,fr,style]) {
  const pts=pairsOf(flat),[x,z]=centroid(pts);
  const radius=Math.max(12,...pts.map(([a,b])=>Math.hypot(a-x,b-z)))+6;
  function build() {
    initShared();
    const gr=groundRange(pts),base=fr.length?groundY(fr[0],fr[1]):gr.avg;
    const top=base+h;
    begin(base);
    // Recessed openings mark the long side bays. Avoid false doors and towers on annexes.
    defMat('surveyChurchWall',96,192,[5,12],paintSide);
    const ccw=pts.reduce((s,p,i)=>s+p[0]*pts[(i+1)%pts.length][1]-p[1]*pts[(i+1)%pts.length][0],0)>0;
    const low=Math.min(base,gr.lo)-.28;
    const tint=['zinc','silver','slate','round','terrace'].includes(type)?'#e7edf5':type==='sand'?'#ebcbac':'#fffcf6';
    for(let k=0;k<pts.length;k++) {
      const a=pts[k],b=pts[(k+1)%pts.length],dx=b[0]-a[0],dz=b[1]-a[1];
      const len=Math.hypot(dx,dz);
      if(len<.01)continue;
      const nx=(ccw?dz:-dz)/len,nz=(ccw?-dx:dx)/len;
      const M=frame((a[0]+b[0])/2,low,(a[1]+b[1])/2,nx,nz);
      const windows=h>4.6&&len>=3;
      const u=windows?Math.max(1,Math.round(len/5)):.2;
      // Align full windows to real bays, keeping short return walls blank.
      const span=Math.min(h+.28,top-low);
      panel('surveyChurchWall',len,span,{M,p:[0,top-low-span,0],uvk:[u,1],c:tint,noao:false});
      if(top-low-span>.01) panel('surveyChurchWall',len,top-low-span,{M,uvk:[u,.055],c:tint,noao:false});
    }
    cover(pts,top,type);
    if(style)frontage(n,fr,h,style);
    else if(fr.length) {
      // Keep a small inferred street portal on the existing exposed edge.
      const [x,z,nx,nz,len]=fr,F=frame(x,base,z,nx,nz);
      const w=Math.min(4.7,len*.77,h*.39),dh=Math.min(h*.445,5.4);
      defMat('surveyChurchPortal',128,192,[4,5],paintPortal);
      panel('surveyChurchPortal',w,dh,{M:F,p:[0,0,.09]});
      bx('flat',F,-.53*w,.53*w,dh-.1,dh+.13,0,.31,{c:'#eadcc0'});
    }
    const group=end(name);
    group.userData.solids=[[flat,null,top]];
    return group;
  }
  return {x,z,radius,name,build,skipIds:[id]};
}
function paintSide(g,w,h) {
  g.fillStyle='#d6c5a7';g.fillRect(0,0,w,h);
  for(let j=0;j<16;j++){
    g.fillStyle='#62451d36';g.fillRect(0,j*12,w,1);g.fillRect((j%2)*24,j*12,1,12);
  }
  g.fillStyle='#b19c7c';g.fillRect(0,0,6,h);
  g.fillStyle='#f7e5c1';g.fillRect(0,0,4,h);g.fillRect(0,7,w,3);
  g.fillStyle='#77644e';g.fillRect(0,10,w,2);g.fillRect(29,101,38,5);
  g.fillStyle='#f1dec0';g.fillRect(29,100,38,3);
  for(const [r,c] of [[15,'#987e61'],[13,'#eee1c3'],[10,'#393335']]) {
    g.fillStyle=c;g.beginPath();g.arc(48,62,r,Math.PI,Math.PI*2);g.fill();g.fillRect(48-r,62,r*2,38);
  }
  g.fillStyle='#b6a992';g.fillRect(47,52,2,47);g.fillRect(37,72,22,2);
  g.fillStyle='#47332060';g.fillRect(0,0,w,9);g.fillRect(0,h-12,w,12);
  noiseDots(g,w,h,650,2,37,['#ffffff40','#29150921']);
}
function paintPortal(g) {
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  rect(0,0,128,192,'#d3b78c');
  for(const [r,c] of [[54,'#8e7254'],[50,'#f1dfbd'],[44,'#513f32'],[40,'#292125']]){
    g.fillStyle=c;g.beginPath();g.arc(64,76,r,Math.PI,2*Math.PI);g.fill();
    rect(64-r,76,2*r,116,c);
  }
  for(let i=-2;i<=2;i++) {
    const a=i*Math.PI/6;
    g.strokeStyle='#97704f';g.lineWidth=2;g.beginPath();g.moveTo(64,76);g.lineTo(64+40*Math.sin(a),76-40*Math.cos(a));g.stroke();
  }
  for(const x of [27,66])for(let j=0;j<3;j++) {
    rect(x,81+36*j,35,33,'#644633');rect(x+3,83+36*j,29,28,'#442e22');
    rect(x+5,85+36*j,25,25,'#59392b');
  }
  for(const x of [0,105]){rect(x,70,23,6,'#f4e4c6');rect(x,76,23,2,'#87654e');}
}
export function reviewChurches(city) {
  const owners=new Map();
  for(const l of city)for(const id of l.skipIds||[])owners.set(id,l);
  for(const row of survey) {
    const old=owners.get(row[1]), next=parcel(row);
    if(!old)city.push(next);
    else if(old.skipIds.length===1)city[city.indexOf(old)]=next;
  }
}
