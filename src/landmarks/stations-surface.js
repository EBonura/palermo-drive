// Surface stops. The platforms follow the survey. Shelter lengths and
// furnishings are interpretations of local details, not measured positions.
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
  'Palermo Maredolce': [3,'#45605b','#6d8082',false],
  'Palermo Roccella': [3,'#325e4d','#355d51',false],
  'Palermo Sferracavallo': [3,'#537e88','#286c78',true],
  'Isola delle Femmine': [4,'#63685b','#78533b',false],
};
const deck='surfacePlatform',steel='#52616a';
function materials(key,name){
  initShared();
  defMat(deck,128,128,[3,3],(g,w,h)=>{
    for(let i=0;i<8;i++) for(let j=0;j<8;j++){
      g.fillStyle=['#bdbbb1','#c0beb4','#b5b5ad','#b9b8b0'][(i*7+j*13+i*j)%4];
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
  // Half a sheet for the long sign, two numbered boards and a case below.
  defMat(key,512,192,[1,1],g=>{
    g.fillStyle='#103862';g.fillRect(0,0,512,192);
    g.textAlign='center';g.fillStyle='#fff';g.font='bold 50px sans-serif';
    g.fillText(name,256,67,484);
    for(let i=0;i<2;i++){
      g.font='bold 64px sans-serif';g.fillText(String(i+1),48+i*96,169);
    }
    g.fillStyle='#e6e5d9';g.fillRect(196,100,112,88);
    for(let x=200;x<308;x+=54){
      g.fillStyle=x===200?'#f0d172':'#fdfaf4';g.fillRect(x,104,50,80);
      g.fillStyle='#36506b';g.fillRect(x,104,50,6);
      for(let y=114;y<182;y+=5)g.fillRect(x+3,y,42,1);
    }
    g.fillStyle='#fff';g.font='bold 36px sans-serif';g.fillText('Uscita  →',412,157,180);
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
function buildDeck({row,width}){
  const pos=[],uv=[],index=[];
  row.forEach((p,i)=>{
    const a=row[Math.max(0,i-1)],b=row[Math.min(row.length-1,i+1)];
    const s=width*.5/Math.hypot(b.x-a.x,b.z-a.z);
    p.y=groundY(p.x,p.z)+.67;
    for(const sign of [-1,1]){
      const x=p.x+(b.z-a.z)*sign*s,z=p.z-(b.x-a.x)*sign*s;
      pos.push(x,p.y,z,x,Math.min(p.y-.82,groundY(x,z)-.15),z);
      uv.push(p.d/3,(sign+1)*.5,p.d/3,.5);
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
    for(const sign of [-1,1])board(sidePost+sign*.066,1.86,0,3.06,.60,0,.5,1,.5,sign*Math.PI/2);
    block(sidePost,-.05,end*1.26,.1,4.25,.1,steel);
    block(sidePost*.5,4.12,end*1.26,Math.abs(sidePost)+.28,.11,.23,steel);
    block(0,4.04,end*1.26,.32,.09,.2,'#f8f4de');
  }
  const center=pointAt(p,mid);
  const left=pointAt(p,mid-count*3),right=pointAt(p,mid+count*3);
  // The canopy is level, the columns meet the sloped platform individually.
  const top=Math.max(left.y,right.y,center.y)+3.36;
  for(let i=0;i<=count;i++){
    const q=pointAt(p,mid-count*3+i*6);
    M=frame(q.x,q.y,q.z,q.dx,q.dz);
    block(sidePost,-.08,0,.16,top-q.y+.08,.18,steel);
    block(sidePost,-.05,0,.29,.32,.31,'#827f76');
    block(0,top-q.y-.17,0,w,.19,.15,fascia);
    if(i===count)break;
    const bay=pointAt(p,mid-count*3+i*6+3);
    M=frame(bay.x,bay.y,bay.z,bay.dx,bay.dz);
    block(0,top-bay.y,0,w,.16,6.03,'#c4c8c6');
    for(const edge of [-1,1])block(edge*w*.49,top-bay.y-.09,0,.09,.25,6.04,fascia);
    block(0,top-bay.y-.08,0,.18,.09,2.2,'#fffbe2');
    if(wind&&p.outer)rail(M,5.86,1.08,{p:[sidePost,0,0],ry:Math.PI/2});
    if(i===0 || i===count-1){
      // Two-sided blue station signs suspended on the long eaves.
      for(const sign of [-1,1]){
        board(sign*(w*.5-.1),top-bay.y-.86,0,3.35,.63,0,.5,1,.5,sign*Math.PI/2);
      }
      block(0,top-bay.y-.99,2.1,.71,.69,.06,'#173557');
      for(const sign of [-1,1])board(0,top-bay.y-.97,2.1+sign*.035,.66,.66,(idx%2)*96/512,0,96/512,.5,sign<0?Math.PI:0);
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
