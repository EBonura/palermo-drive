// Light paving and the cantilever fascia at Palermo Centrale.
// https://www.tplitalia.it/RFI/Stazioni/PalermoCentrale/PalermoCentrale003-800.jpg
// https://s1.immobiliare.it/news/app/uploads/2025/06/Tutto-sulla-Stazione-di-Palermo-Centrale-590x393-jpg.webp
// All five platforms share this texture. No per-frame canvas work.
import {defMat,panel,PI,box} from './lmc-kit.js';

const key='centralePaving';
export function platformAtlas(){
  defMat(key,512,1024,[1,1],g=>{
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    rect(0,0,512,1024,'#817b70');
    for(let y=0;y<512;y+=32)for(let x=0;x<512;x+=32){
      const v=(x/32*3+y/32*7+x*y/1024)%9;
      rect(x,y,31,31,'rgb('+[190+v,184+v,170+v]+')');
      rect(x,y,31,1,'#e6dfcf');
    }
    for(let s=0;s<2;s++){
      g.save();if(s){g.translate(512,0);g.scale(-1,1);}
      rect(0,0,21,512,'#eee9dc');
      for(let y=0;y<512;y+=64)rect(0,y,21,2,'#746f62');
      rect(21,0,2,512,'#756f65');
      rect(33,0,22,512,'#edb720');
      for(let y=0;y<512;y+=6)for(let x=35;x<54;x+=5){
        rect(x,y+1,3,3,'#ab781e');rect(x,y,3,2,'#ffe578');
      }
      g.restore();
    }
    // Streaks at the roof joints and a central cable duct.
    rect(0,512,512,256,'#dad4c9');
    for(let y=512;y<768;y+=32){
      rect(0,y,512,2,'#a8a59b');rect(0,y+2,512,1,'#eeeae2');
    }
    for(const x of [8,240,267,499])rect(x,512,5,256,'#857e74');
    rect(0,768,512,256,'#153569');
    g.textAlign='center';g.font='bold 52px Arial';g.fillStyle='#fff';
    g.fillText('Uscita   ↑',256,831);
    rect(8,861,496,154,'#121719');
    g.font='bold 58px Arial';g.fillStyle='#ffbc48';
    g.fillText('REGIONALE',256,928);
    g.font='bold 40px Arial';g.fillText('PALERMO C.LE',256,987);
  });
}

export function finishSpan(M,w,j){
  // Tiled top faces replace the old separate edge boxes and painted stripes.
  panel(key,w,12,{M,p:[0,.692,6],rx:-PI/2,uvk:[1,508/1024],uvo:[0,514/1024]});
  if(j>=9)return;
  panel(key,w+.45,12,{M,p:[0,4.624,-6],rx:PI/2,uvk:[1,252/1024],uvo:[0,258/1024]});
  const b=(x,y,z,d,h,l,c)=>box('flat',d,h,l,{M,p:[x,y,z],c});
  b(0,.68,0,.53,.62,.65,'#5b6061');
  b(0,3.98,0,.89,.36,.59,'#c2beb0');
  if(j%3!==1)return;
  const width=Math.min(w-.55,3.3);
  b(0,3.16,-2,width,.89,.15,'#242927');
  for(const s of [-1,1])b(s*width*.39,4.04,-2,.052,.6,.055,'#414748');
  panel(key,width,.875,{M,p:[0,3.17,-2.08],ry:PI,uvk:[1,160/1024],uvo:[0,0]});
  panel(key,width,.69,{M,p:[0,3.25,-1.92],uvk:[1,85/1024],uvo:[0,170/1024]});
}
