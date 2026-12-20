// Surface stops. The platforms follow the survey. Shelter lengths and
// furnishings are interpretations of local details, not measured positions.
// Roccella (green fascia, rear screens, exit panels) https://www.metroitalia.info/img/stop/stazione-palermo-roccella.jpg
// Cardillo (short shelters and railings) https://www.metroitalia.info/img/stop/stazione-palermo-cardillo.jpg
// La Malfa (metal canopy) https://www.palermoweb.com/metropa/METRO5.jpg
// Maredolce (blue station board) https://assets.gds.it/2024/09/Maredolce-970x485.jpg
import * as THREE from 'three';
import { begin,end,defMat,initShared,groundY,frame,part,box,panel,rail } from './lmc-kit.js';
import { TREE_CLEAR, WEED_CLEAR } from '../props/tree-clear.js';

// Roof bays, fascia, seat finish, back screen. No dynamic lights.
const stops = {
  'Palermo Brancaccio': [4,'#676e70','#426372',false],
  'Palermo Cardillo': [2,'#547069','#2b696f',true],
  'Palermo La Malfa': [5,'#5f7580','#647984',true],
  'Palermo Maredolce': [6,'#465660','#7d9098',false],
  'Palermo Roccella': [6,'#238461','#52686a',false],
  'Palermo Sferracavallo': [3,'#537e88','#286c78',true],
  'Isola delle Femmine': [4,'#63685b','#78533b',false],
};
const deck='surfacePlatform',steel='#52616a';
function materials(key,name){
  initShared();
  defMat(deck,128,128,[3,3],(g,w,h)=>{
    for(let i=0;i<8;i++) for(let j=0;j<8;j++){
      g.fillStyle=['#a39c8f','#9e9b91','#9c998e','#a4a093'][(i*7+j*13+i*j)%4];
      g.fillRect(i*16,j*16,16,16);
      g.fillStyle='#59575055';g.fillRect(i*16,j*16,16,1);g.fillRect(i*16,j*16,1,16);
    }
    for(const y of [0,h]){
      g.save();g.translate(0,y);if(y)g.scale(1,-1);
      g.fillStyle='#e4e1d4';g.fillRect(0,0,w,6);
      g.fillStyle='#77756d';g.fillRect(0,6,w,1);
      g.fillStyle='#eec135';g.fillRect(0,13,w,7);
      for(let x=0;x<w;x+=4){
        g.fillStyle='#fff49c';g.fillRect(x,14,2,1);g.fillRect(x,17,2,1);
        g.fillStyle='#a08034';g.fillRect(x,15,2,1);g.fillRect(x,18,2,1);
      }
      g.restore();
    }
  });
  // Keep all the platform graphics in the original 512 × 192 sheet.
  // Long approach board at top left, hanging name at top right.
  defMat(key,512,192,[1,1],g=>{
    g.fillStyle='#102658';g.fillRect(0,0,512,192);
    g.textAlign='center';g.fillStyle='#fff';g.font='bold 27px sans-serif';
    g.fillText(name,152,54,288);
    const split=name.startsWith('Palermo '), first=split?'Palermo':'Isola delle';
    g.font='bold 39px sans-serif';g.fillText(first,408,42,191);
    g.font='36px sans-serif';g.fillText(name.slice(first.length+1),408,82,191);
    for(let i=0;i<2;i++){
      g.font='bold 63px sans-serif';g.fillText(String(i+1),48+i*96,169);
    }
    g.fillStyle='#e6e5d9';g.fillRect(196,100,112,88);
    for(let x=200;x<308;x+=54){
      g.fillStyle=x===200?'#f0d172':'#fdfaf4';g.fillRect(x,104,50,80);
      g.fillStyle='#36506b';g.fillRect(x,104,50,6);
      for(let y=114;y<182;y+=5)g.fillRect(x+3,y,42,1);
    }
    g.fillStyle='#fac750';g.fillRect(312,96,200,48);
    g.fillStyle='#141929';g.font='bold 30px sans-serif';g.fillText('Uscita  Exit',412,130,184);
    // Galvanised perforated screen. All of the small holes are painted.
    g.fillStyle='#606663';g.fillRect(312,144,200,48);
    g.fillStyle='#323e41';
    for(let j=148;j<188;j+=4)for(let i=316;i<509;i+=4)g.fillRect(i,j,2,2);
    for(let i=312;i<512;i+=50){
      g.fillStyle='#303938';g.fillRect(i,144,4,48);
      g.fillStyle='#91948a';g.fillRect(i,144,1,48);
    }
    g.fillStyle='#393e3c';g.fillRect(312,165,200,3);
  });
}

// Sample the shared terrain at each join. Use the same pair of vertices for
// adjoining spans on a bend so there are no little holes in the yellow line.
function platform(points,width){
  const row=[];
  let d=0;
  for(let i=2;i<points.length;i+=2){
    const x=points[i-2],z=points[i-1],dx=points[i]-x,dz=points[i+1]-z,L=Math.hypot(dx,dz);
    if(L<.01)continue;
    const n=Math.ceil(L/9);
    for(let k=0;k<n;k++)row.push({x:x+dx*k/n,z:z+dz*k/n,d:d+L*k/n});
    d+=L;
  }
  if(!row.length)return null;
  row.push({x:points.at(-2),z:points.at(-1),d});
  return {row,width,length:d};
}
function buildDeck({row,width,outer}){
  const pos=[],uv=[],index=[];
  row.forEach((p,i)=>{
    const a=row[Math.max(0,i-1)],b=row[Math.min(row.length-1,i+1)];
    const s=width*.5/Math.hypot(b.x-a.x,b.z-a.z);
    p.y=groundY(p.x,p.z)+.67;
    for(const sign of [-1,1]){
      const x=p.x+(b.z-a.z)*sign*s,z=p.z-(b.x-a.x)*sign*s;
      pos.push(x,p.y,z,x,Math.min(p.y-.82,groundY(x,z)-.15),z);
      // Only the track edge gets a tactile strip on side platforms.
      uv.push(p.d/3,sign===outer ? .5+sign*.29 : (sign+1)*.5,p.d/3,.5);
    }
    if(!i)return;
    const j=4*i;
    index.push(j-4,j,j+2,j-4,j+2,j-2, j-4,j-3,j+1,j-4,j+1,j, j-2,j+2,j+3,j-2,j+3,j-1);
  });
  const n=pos.length/3;
  index.push(0,2,3,0,3,1,n-4,n-3,n-1,n-4,n-1,n-2);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(index);
  const faces=g.toNonIndexed();
  // Keep the warning strip on the walking surface only. Side vertices
  // sample the centre of the paving atlas, clear of the yellow dots.
  const tex=faces.attributes.uv;
  for(let k=0;k<tex.count;k++){
    if(k>=(row.length-1)*18 || k%18>=6)tex.setY(k,.5+(k%2)*.24);
  }
  faces.computeVertexNormals();
  part(deck,faces,{uv:'keep',noao:true});
}

function pointAt(p,d){
  const row=p.row;
  let i=1;
  while(i<row.length-1&&row[i].d<d)i++;
  const a=row[i-1],b=row[i],L=b.d-a.d,t=(d-a.d)/L;
  return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),z:a.z+t*(b.z-a.z),dx:(b.x-a.x)/L,dz:(b.z-a.z)/L};
}

function fitOut(p,idx,key,name){
  const [bays,fascia,seat,wind]=stops[name];
  const screened=name==='Palermo Roccella'||name==='Palermo Maredolce';
  const mid=p.length*.5, w=Math.min(p.width-.16,4.5);
  const count=Math.min(bays,Math.floor((p.length-5)/6));
  if(count<1)return;
  // Keep the windscreen on the outside edge of paired platforms.
  // Single islands also need a consistent furniture side so the back
  // rest sits behind the seat rather than through its middle.
  const side=p.outer || 1;
  const sidePost=side*Math.min(w*.32,1.45);
  let M;
  const block=(x,y,z,width,height,depth,c)=>box('flat',width,height,depth,{M,p:[x,y,z],c,noao:true});
  function board(x,y,z,width,height,u,v,du,dv,angle=0){
    panel(key,width,height,{M,p:[x,y,z],ry:angle,uvk:[du,dv],uvo:[u,v]});
  }
  // Freestanding approach boards and lamps beyond each end of the roof.
  // Use the same sheet and material bins as the existing shelter.
  for(const end of [-1,1]){
    const offset=Math.min(mid-3,count*3+15);
    if(offset<count*3+3)continue;
    const q=pointAt(p,mid+end*offset);
    M=frame(q.x,q.y,q.z,q.dx,q.dz);
    block(sidePost,-.05,-end*1.26,.085,2.67,.085,steel);
    block(sidePost,1.83,0,.12,.66,3.1,'#143865');
    for(const sign of [-1,1])board(sidePost+sign*.066,1.86,0,3.06,.60,0,.51,304/512,.48,sign*Math.PI/2);
    block(sidePost,-.05,end*1.26,.1,4.25,.1,steel);
    block(sidePost*.5,4.12,end*1.26,Math.abs(sidePost)+.28,.11,.23,steel);
    block(0,4.04,end*1.26,.32,.09,.2,'#f8f4de');
  }
  // Back screens and kick plates extend a bay past each end of the roof.
  // Follow the individual platform tangents instead of bridging a curve.
  if(screened)for(let i=-1;i<=count;i++){
    const q=pointAt(p,mid-count*3+i*6+3);
    M=frame(q.x,q.y,q.z,q.dx,q.dz);
    const x=side*(p.width*.5-.04);
    block(x,-.09,0,.11,.43,6.03,'#a5a293');
    for(const sign of [-1,1])board(x+sign*.023,.34,0,6.03,1.64,313/512,1/192,198/512,45/192,sign*Math.PI/2);
  }
  if(name==='Palermo Roccella'){
    // The two short survey fragments through the station are below
    // rail-strip's mast threshold. Bridge them between the shelter ends.
    const outer=side*(p.width*.5-.18), contact=-side*3.73;
    for(const d of [-22,22]){
      const q=pointAt(p,mid+d);
      M=frame(q.x,q.y,q.z,q.dx,q.dz);
      block(outer,-.05,0,.17,5.94,.17,steel);
      block((outer+contact)*.5,5.21,0,Math.abs(outer-contact)+.42,.13,.12,steel);
    }
    const q=pointAt(p,mid);
    M=frame(q.x,q.y,q.z,q.dx,q.dz);
    block(contact,5.18,0,.035,.035,44.1,'#33373a');
  }
  const center=pointAt(p,mid);
  const left=pointAt(p,mid-count*3),right=pointAt(p,mid+count*3);
  // The canopy is level, the columns meet the sloped platform individually.
  const top=Math.max(left.y,right.y,center.y)+3.36;
  // One continuous slab for a straight section. Keep shorter sections
  // over a bend so the eaves still follow the platform.
  const slab=count%2===0 ? 2 : 1;
  for(let i=0;i<count;i+=slab){
    const bay=pointAt(p,mid-count*3+(i+slab*.5)*6);
    M=frame(bay.x,bay.y,bay.z,bay.dx,bay.dz);
    block(0,top-bay.y,0,w,.16,6*slab+.03,'#c4c8c6');
    for(const edge of [-1,1])block(edge*w*.49,top-bay.y-.09,0,.09,.25,6*slab+.04,fascia);
  }
  for(let i=0;i<=count;i++){
    const q=pointAt(p,mid-count*3+i*6);
    M=frame(q.x,q.y,q.z,q.dx,q.dz);
    block(sidePost,-.08,0,.16,top-q.y+.08,.18,screened?fascia:steel);
    block(sidePost,-.05,0,.29,.32,.31,'#827f76');
    block(0,top-q.y-.17,0,w,.19,.15,fascia);
    if(i===count)break;
    const bay=pointAt(p,mid-count*3+i*6+3);
    M=frame(bay.x,bay.y,bay.z,bay.dx,bay.dz);
    block(0,top-bay.y-.08,0,.18,.09,2.2,'#fffbe2');
    if(wind&&p.outer)rail(M,5.86,1.08,{p:[sidePost,0,0],ry:Math.PI/2});
    if(i===0 || i===count-1){
      // Two-line boards hang from the canopy on steel straps. The plate
      // itself is one box with a printed face on each side.
      const x=-side*(w*.5-.23), h=top-bay.y;
      block(x,h-1.14,0,.068,.88,1.84,'#142043');
      for(const z of [-.64,.64])for(const sign of [-1,1])
        panel('flat',.044,.28,{M,p:[x+sign*.005,h-.273,z],ry:sign*Math.PI/2,c:steel});
      for(const sign of [-1,1])board(x+sign*.038,h-1.12,0,1.8,.84,306/512,.51,205/512,.48,sign*Math.PI/2);
      block(0,top-bay.y-.99,2.1,.71,1,.06,'#173557');
      for(const sign of [-1,1])board(0,top-bay.y-.97,2.1+sign*.035,.66,.66,(idx%2)*96/512,0,96/512,.5,sign<0?Math.PI:0);
    }
    if(screened && i===1){
      const h=top-bay.y;
      block(0,h-.68,0,1.43,.69,.07,'#1c293c');
      for(const sign of [-1,1])board(0,h-.64,.039*sign,1.37,.33,313/512,49/192,198/512,46/192,sign<0?Math.PI:0);
      for(const z of [-2,2]){
        block(sidePost,.02,z,.21,1.14,.25,'#344c50');
        block(sidePost,1.16,z,.24,.08,.29,'#f8c82d');
      }
    }
    if(i===Math.floor(count/2)){
      const x=sidePost-side*.27;
      block(x,.46,0,.46,.10,2.3,seat);
      block(sidePost,.61,0,.08,.42,2.3,seat);
      for(const z of [-.85,.85])block(x,-.06,z,.33,.53,.10,steel);
      block(sidePost,-.05,-2,.09,2.13,1.15,steel);
      for(const sign of [-1,1])board(sidePost+sign*.051,1.15,-2,1.1,.88,192/512,0,120/512,.5,sign*Math.PI/2);
      block(x,-.04,1.85,.36,.83,.36,'#52646c');
      block(x,.79,1.85,.39,.065,.39,'#acb5b9');
    }
  }
}

export function surfaceStations(stations){
  const landmarks=[];
  for(const station of stations){
    const {name,platforms,widths}=station;
    if(station.underground||!stops[name]||!platforms?.length)continue;
    // Keep clearance for the moving stock along the narrow Brancaccio island.
    const paths=platforms.map((p,i)=>platform(p,Math.min(widths?.[i]||2,name==='Palermo Brancaccio'?4.3:Infinity))).filter(Boolean);
    if(!paths.length)continue;
    let radius=0;
    for(const p of paths){
      const c=pointAt(p,p.length*.5);
      const other=paths.find(q=>q!==p);
      const o=other&&pointAt(other,other.length*.5);
      p.outer=o ? Math.sign((c.x-o.x)*c.dz-(c.z-o.z)*c.dx) : 0;
      // Roccella is a centreline-only survey. Expand the waiting space
      // towards the screen while keeping train clearances unchanged.
      if(name==='Palermo Roccella'){
        const extra=1.75, q=pointAt(p,p.length*.5);
        for(const v of p.row){
          v.x+=p.outer*q.dz*extra*.5;
          v.z-=p.outer*q.dx*extra*.5;
        }
        p.width+=extra;
      }
      for(const q of p.row){
        radius=Math.max(radius,Math.hypot(q.x-station.x,q.z-station.z)+p.width);
        TREE_CLEAR.push([q.x,q.z,5]);WEED_CLEAR.push([q.x,q.z,5]);
      }
    }
    const key='banchina'+name.replaceAll(' ','');
    landmarks.push({name:'Banchine · '+name,x:station.x,z:station.z,radius,skipIds:name==='Palermo Roccella'?['w346035149']:[],build(){
      materials(key,name);
      begin(groundY(station.x,station.z));
      paths.forEach((p,i)=>{
        buildDeck(p);
        fitOut(p,i,key,name);
      });
      return end(name);
    }});
  }
  return landmarks;
}
