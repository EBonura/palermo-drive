// Outdoor OSM monuments n9035702247, n4715467192 and n10683051164.
// Positions are mapped. Silhouettes and facing are interpretations, not
// measured replicas. The plaques identify sites without inventing epitaphs.
import {begin,end,initShared,groundY,frame,bx,cyl,defMat,panel,rotY,mul,tr} from './lmc-kit.js';

function marker(name,x,z,nx,nz,kind) {
  function build() {
    initShared();
    const y=groundY(x,z), F=frame(x,y,z,nx,nz);
    begin(y);
    const stone='#e2d8c4', bronze='#45534d', pale='#f3eadc';
    const slab=(w,d,a,b,c=stone)=>bx('flat',F,-w/2,w/2,a,b,-d/2,d/2,{c});
    slab(2,1.7,-.65,.15,'#99958c');
    slab(1.73,1.45,.15,.32);
    slab(1.5,1.25,.32,.46,pale);
    if(kind==='stele'){
      slab(1.18,1.18,.46,1.04,'#c7a582');
      slab(1.26,1.26,1.04,1.18);
      const M=mul(F,rotY(Math.PI/4));
      cyl('flat',.39,.65,3.8,4,{M,p:[0,1.18,0],c:'#c6a27e'});
      cyl('flat',0,.39,.62,4,{M,p:[0,4.98,0],c:'#ecd0a1'});
    } else {
      const tall=kind==='column', h=tall?1.4:2.27;
      slab(1.34,.8,.46,h,stone);
      slab(1.48,.93,h,h+.14,pale);
      if(tall) {
        cyl('stone',.32,.4,2.35,12,{M:F,p:[0,h+.14,0]});
        slab(.82,.82,h+2.49,h+2.66);
        cyl('flat',.34,.19,.26,10,{M:F,p:[0,h+2.66,0],c:bronze});
      } else {
        for(const s of [-1,1]) bx('flat',F,.51*s-.06,.51*s+.06,.48,h,.39,.44,{c:pale});
        cyl('flat',.23,.1,.42,8,{M:F,p:[0,h+.14,0],c:bronze});
      }
      const key='memorial-'+kind;
      defMat(key,256,128,[1,.5],g=>{
        g.fillStyle=bronze;g.fillRect(0,0,256,128);
        g.strokeStyle='#bea977';g.strokeRect(6,6,244,116);
        g.fillStyle='#efdfb4';g.font='bold 23px serif';g.textAlign='center';
        g.fillText('AI CADUTI',128,tall?72:56);
        if(!tall)g.fillText('DEI CARABINIERI',128,87,222);
      });
      panel(key,.86,.43,{M:mul(F,tr(0,h*.55,.411))});
    }
    return end(name);
  }
  return {name,x,z,radius:4,build};
}
export const STELAE=[
  marker('Stele egizia',-2128.1,-5944.3,.44,.9,'stele'),
  marker('Ai Caduti dei Carabinieri',-3756.2,-914.7,.72,.69,'slab'),
  marker('Monumento ai Caduti di Belmonte Mezzagno',2531.6,7468.5,-.8,.6,'column'),
];
