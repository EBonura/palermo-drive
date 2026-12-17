// Street elevations from Mapillary. Unknown rear elevations follow the baked
// outline. Keep stone, shutters and recesses in the existing material batches.
import {begin,end,initShared,groundY,groundRange,frame,bx,prism,archShape,extrude,
  gable,cyl,mul,tr,pairsOf,rotY} from './lmc-kit.js';

function chapel(id,name,footprint,x,z,nx,nz,wide) {
  const ring=pairsOf(footprint), h=wide?8.15:8.9, w=wide?12.65:7.86;
  function build(){
    initShared();
    const y=groundY(x,z), M=frame(x,y,z,nx,nz);
    const trim=wide?'#e6dbcb':'#d19d7f', wall=wide?'#f2e9d9':'#e6b397', ink='#423533';
    begin(y);
    const beam=(a,b,l,r,d,c=trim,t=.22)=>bx('flat',M,a,b,l,r,d-t,d,{c});
    const arch=(cx,lo,width,height,d,c,F=M)=>extrude('flat',archShape(width,height),d,{M:F,p:[cx,lo,0],c,cs:6});
    prism('plaster',ring,groundRange(ring).lo-1,y+h,{c:wall});
    gable('tile','flat',mul(M,tr(0,0,wide?-8.1:-7.4)),w,wide?16.2:14.8,h,wide?1.52:.9,{wc:wall,ov:.11});
    beam(-w/2,w/2,-.38,.49,.18,'#978470');
    beam(-w/2,w/2,h-.24,h,.28);
    for(const s of [-1,1]){
      const a=s*(w*.5-.34);
      beam(a-.25,a+.25,0,h-.23,.19);
      beam(a-.34,a+.34,h-.68,h-.4,.28);
    }
    if(wide){
      beam(-1.75,1.75,.03,3.64,.24,ink);
      beam(-1.94,1.94,3.64,3.85,.44);
    } else {
      arch(0,0,2.86,4.28,.27,trim);
      arch(0,0,2.27,3.94,.31,ink);
      beam(-.94,.94,.04,2.88,.36,'#653f31');
      beam(-1.67,1.67,4.32,4.56,.41);
      gable('flat','flat',mul(M,tr(0,0,.2)),3.31,.4,4.56,.86,{c:trim,wc:wall,ov:.05});
      // Three openings over the cornice, the middle arch higher.
      beam(-3.04,3.04,h,h+3.45,.15,wall,.85);
      for(const a of [-1.78,0,1.78]){
        arch(a,h+.56,1.32,a?2.45:2.85,.25,trim);
        arch(a,h+.56,1.04,a?2.28:2.67,.28,ink);
      }
      beam(-3.19,3.19,h+3.45,h+3.72,.33,trim,1.1);
      for(const s of [-1,1]) {
        const F=mul(mul(M,tr(s*3.95,0,-7.2)),rotY(s*Math.PI/2));
        for(const a of [-2.55,2.55])arch(a,5.72,2.2,1.14,.19,'#756960',F);
      }
    }
    for(const [r,d,c] of [[1.02,.22,trim],[.79,.31,wide?ink:'#82716b']])
      cyl('flat',r,r,.09,18,{M,p:[0,6.59,d],rx:Math.PI/2,c});
    const top=h+(wide?1.52:3.72);
    beam(-.055,.055,top,top+1.15,.09,ink,.11);
    beam(-.4,.4,top+.73,top+.84,.09,ink,.11);
    return end(name);
  }
  return {name,x,z,radius:21,skipIds:[id],build};
}

// Mapillary 934420027359523. Only the tower is identifiable, retain the nave.
function bellTower(){
  initShared();
  const y=groundY(-3669,2097), M=frame(-3669,y,2097,.94,.34);
  begin(y);
  const slab=(w,lo,hi,c)=>bx('flat',M,-w,w,lo,hi,-w,w,{c});
  slab(1.42,-1,16.1,'#dbd2b9');
  for(const level of [10.3,15.6,19.7]) slab(1.57,level,level+.31,'#948676');
  for(const a of [-1,1])for(const b of [-1,1])
    bx('flat',M,a*1.19-.23,a*1.19+.23,0,19.72,b*1.19-.23,b*1.19+.23,{c:'#aa997f'});
  for(let i=0;i<4;i++)bx('flat',mul(M,rotY(i*Math.PI/2)),-.36,.36,11.4,14.94,1.4,1.45,{c:'#443f39'});
  cyl('flat',.43,.67,.89,10,{M,p:[0,17.21,0],c:'#4b4232'});
  slab(1.72,20,20.3,'#e5ddc7');
  return end('Campanile di San Basilio');
}

export const CHURCHSOUTH=[
  // Mapillary 3939259232776980, 239955551253118
  chapel('w285397765','Cappella a sud di Palermo',[595.5,4163.9,596.6,4163,597.7,4162.4,609.9,4157.8,610.3,4158.5,610.8,4158.6,613.5,4166,612.6,4166.5,600.9,4170.8,600.5,4171,599.6,4171,598,4170.6,596.5,4170.2,596.3,4169.7,595.6,4167.9,595.4,4165.4],612.15,4162.3,.9394,-.3428,false),
  // Mapillary 2885433901728424, 523660651989681
  chapel('w48009588','San Agatone Papa',[6358.5,3351.7,6371.4,3351.7,6372,3359.4,6372,3367.6,6359.3,3368.6],6365.65,3368.1,.0785,.997,true),
  {name:'Campanile di San Basilio',x:-3669,z:2097,radius:5,photoId:'w356789645',build:bellTower},
];
