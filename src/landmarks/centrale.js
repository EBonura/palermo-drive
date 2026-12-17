import {platformAtlas,finishSpan} from './platform-finish.js';
import {box,frame,panel,groundY,initShared,begin,end,defMat,PI} from './lmc-kit.js';
import {railLandmarks} from './rail-strip.js';
import {CENTRALE_TRACKS,CENTRALE_PLATFORMS} from './centrale-data.js';
import {TREE_CLEAR,WEED_CLEAR} from '../props/tree-clear.js';

// Project the surveyed island edges on the straight part of the terminal fan.
const angle=.538, dx=Math.sin(angle), dz=Math.cos(angle);
function island(ring){
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<ring.length;i+=2){
    const u=ring[i]*dz-ring[i+1]*dx;
    if(ring[i]*dx+ring[i+1]*dz>ring[0]*dx+ring[1]*dz+28)continue;
    lo=Math.min(lo,u);hi=Math.max(hi,u);
  }
  const shift=(lo+hi)/2-ring[0]*dz+ring[1]*dx;
  return {x:ring[0]+dz*shift,z:ring[1]-dx*shift,w:hi-lo-1.6};
}
const islands=CENTRALE_PLATFORMS.map(island);
for(const {x,z} of islands){
  for(let i=-20;i<180;i+=8){
    const circle=[x+i*dx,z+i*dz,i<0?9:6];
    TREE_CLEAR.push(circle);WEED_CLEAR.push(circle);
  }
}
function build(){
  initShared();
  begin(groundY(605,800));
  platformAtlas();
  const block=(M,x,y,z,w,h,d,c)=>box('flat',w,h,d,{M,p:[x,y,z],c});
  // A single atlas for both approaches. Track 1 is on the east side.
  const label='centraleBoards';
  defMat(label,512,1024,[1,1],g=>{
    g.fillStyle='#153061';g.fillRect(0,0,512,1024);
    g.textAlign='center';g.fillStyle='white';
    for(let k=0;k<10;k++){
      const y=1024-(k+.5)*100;
      g.font='bold 35px Arial';g.fillText('Palermo Centrale',256,y+12,326);
      g.font='bold 60px Arial';
      g.fillText(k%2?k:k+2,43,y+20,70);
      g.fillText(k+1,469,y+20,70);
    }
  });
  for(const [i,{x,z,w}] of islands.entries()){
    for(let j=0;j<15;j++){
      const t=j*12+6,X=x+t*dx,Z=z+t*dz;
      const M=frame(X,groundY(X,Z),Z,dx,dz);
      block(M,0,-.38,0,w,1.06,12.02,'#a29c90');
      finishSpan(M,w,j);
      if(j>=9)continue;
      block(M,0,.67,0,.43,4,.55,'#aba69c');
      block(M,0,4.32,0,w*.86,.37,.62,'#bcb9ae');
      block(M,0,4.63,0,w+.56,.21,12.03,'#d7d3c5');
      block(M,0,4.84,-5.93,w+.56,.035,.11,'#817e73');
      block(M,0,4.84,0,.23,.09,12,'#9b9588');
      for(const s of [-1,1]){
        block(M,s*(w/2+.24),4.57,0,.1,.36,12,'#746d62');
        block(M,s*w*.31,4.56,0,.12,.07,4,'#fffde7');
      }
      if(j%3===0){
        const W=Math.min(w-.25,4.2);
        for(const side of [1,-1]){
          const k=i*2+(side<0?1:0);
          block(M,0,3.34,side*.44,W,.76,.14,'#153061');
          panel(label,W,.76,{M,p:[0,3.34,side*.52],ry:side<0?PI:0,
            uvk:[1,96/1024],uvo:[0,(100*k+2)/1024]});
        }
      }else{
        for(const t of [1.25,2.75])block(M,0,.68,t,.78,.42,.1,'#454d53');
        block(M,0,1.15,2,.095,.39,2.2,'#774f38');
        block(M,0,1.1,2,.91,.09,2.2,'#996547');
      }
    }
  }
  for(const [x,z] of CENTRALE_TRACKS){
    const M=frame(x,groundY(x,z),z,dx,dz);
    for(const s of [-1,1])block(M,s*.71,.1,.5,.17,1,.8,'#47443c');
    block(M,0,1,.52,2.4,.29,.25,'#af3428');
    block(M,0,1.01,.66,.65,.26,.03,'#fff7db');
  }
  // Common headspans keep supports off the running lines.
  for(const d of [18,62,106,150]){
    const x=555+d*dx,z=726+d*dz;
    const M=frame(x,groundY(x,z),z,dx,dz);
    for(const s of [-1,1])block(M,s*37,-.25,0,.22,7.3,.22,'#4d524f');
    block(M,0,6.8,0,74,.17,.18,'#525653');
    for(const [a,b] of CENTRALE_TRACKS){
      const u=(a-x)*dz-(b-z)*dx;
      block(M,u,5.65,0,.065,1.18,.07,'#474946');
      block(M,u,5.65,0,.035,.035,44,'#383c39');
    }
  }
  return end('Palermo Centrale · banchine');
}
export const CENTRALE_YARD=[
  ...railLandmarks(CENTRALE_TRACKS,{name:'Binari Centrale',masts:false}),
  {name:'Palermo Centrale · banchine',x:603,z:800,radius:137,skipIds:['w978238718'],build}
];
