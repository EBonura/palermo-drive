// Close-range fittings share the vehicle's vertex colours and draw call.
// All spans below are local metres. No animated parts or separate textures.
import { SURF } from './surface.js';

export function vendorLoad(name,face,side,end) {
  const steel=0xb4bbb9, dark=0x232322, cream=0xffeac5;
  const top=(x,y,z,w,d,c)=>face([x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],c);
  if(name==='apeCrate'){
    for(const s of [-1,1]){
      for(const z of [-1.25,-.62]) {
        const y=(z<-.9)===(s<0)?1.06:.76;
        const x=s*.37;
        for(let i=-2;i<=2;i++) for(let j=-1;j<=1;j++){
          const u=x+i*.108,v=z+j*.143;
          const at=(k,r,h)=>[u+r*Math.cos(k*Math.PI/3),y+h,v+r*Math.sin(k*Math.PI/3)];
          for(let a=0;a<6;a++)face(at(a,.058,0),at(a,.017,.064),at(a+1,.017,.064),at(a+1,.058,0),
            (i+j)%3?0xf39922:0xf2c332);
        }
        const h=y-.093;
        side(s*.696,h,z,.044,.17,dark);
        for(let k=-2;k<=2;k++)side(s*.699,h-.068,z+k*.092,.051,.056,0x493523);
        if(z<-.9){
          end(x,h,-1.529,.192,.047,dark);
          for(let k=-2;k<=2;k++)end(x+k*.101,h-.068,-1.525,.064,.05,0x4d351e);
        }
      }
    }
    return;
  }
  const gas=name==='apeBummuli', food=name==='apeFood', pizza=name==='apeSfincione';
  if(!gas&&!food&&!pizza)return;
  // Metal speaker flare, rubber edge, inner cone and central driver.
  const cy=gas?1.855:food?2.27:2.22, cz=gas ? .676:food?-.524:-.374;
  const speaker=(i,r,d)=>[.228*r*Math.cos(i*Math.PI/8),cy+.127*r*Math.sin(i*Math.PI/8),cz+d];
  for(let j=0;j<16;j++)for(const [a,b,h,H,c] of [[1,.86,0,.02,steel],[.86,.38,.02,.004,0x34383a],[.38,.02,.004,.049,0x929491]])
    face(speaker(j,a,h),speaker(j+1,a,h),speaker(j+1,b,H),speaker(j,b,H),c);
  if(gas){
    for(const s of [-1,1]){
      for(const y of [.934,1.008])side(s*.68,y,-.88,.034,1.42,steel,SURF.steel);
      for(const z of [-1.556,-.21,-.88])side(s*.684,.909,z,.303,.035,dark);
      end(s*.36,.994,-1.58,.693,.045,0xf5af34);
    }
    for(const z of [-1.4,-1.06,-.72,-.38])for(const x of [-.46,0,.46]){
      end(x,.84,z-.155,.153,.09,cream);
      end(x,.85,z-.156,.108,.019,0x414141);
      top(x,1.063,z,.054,.039,0xffb956);
    }
    return;
  }
  // Fold-down stainless counter with brackets, an inset service opening,
  // shade battens and individually cut canvas scallops.
  const y=food?1:.97, height=food?1.62:1.4, outer=food?-1.4:-1.35;
  const eave=food?1.362:1.122;
  side(-.748,(height+y)/2,-.87,height-y,1.112,0x30241a);
  for(const z of [-1.408,-.87,-.334])side(-.758,(height+y)/2,z,height-y,.027,steel);
  for(const z of [-1.29,-.47]){
    face([-.764,y-.27,z],[-.764,y-.212,z],[-1.123,y,z],[-1.161,y,z],steel);
    face([-1.161,y,z],[-1.123,y,z],[-.764,y-.212,z],[-.764,y-.27,z],steel);
  }
  const strips=food?6:5, step=food ? .26:.28;
  for(let j=0;j<strips;j++){
    const z=-1.45+j*step;
    for(let i=0;i<6;i++){
      const p=(k,b)=>[outer-.002,eave+(b?-.048-.054*Math.sin(k*Math.PI/6):.012),z+step*k/6];
      const q=[p(i,true),p(i+1,true),p(i+1,false),p(i,false)];
      const color=(j%2)?cream:food?0xb42b20:0xe9ae38;
      face(...q,color);face(...q.reverse(),color);
    }
  }
  if(pizza){
    for(let i=0;i<3;i++)for(const s of [-1,1]){
      const h=1.667+i*.113;
      side(s*.571,h,-.85,.034,1.24,steel,SURF.steel);
      side(s*.574,h+.051,-.85,.026,1.144,0xad4122);
      for(let k=0;k<3;k++)side(s*.577,h+.029,-1.14+.29*k,.071,.012,0x784829);
      end(s*.418,h,-1.486,.152,.042,dark);
    }
    for(let i=0;i<54;i++)top(.48*Math.sin(i*43),1.972,-.85+.54*Math.cos(i*17),.023,.019,i%3?0xf4b643:0x67532b);
    for(let j=0;j<4;j++)top(-.929,y+.009,-1.193+j*.203,.213,.181,0xc46124);
  } else {
    for(const s of [-1,1]){
      side(s*.746,1.812,-.85,.083,1.401,0x942620);
      side(s*.746,.748,-.85,.078,1.401,0x942620);
      for(let j=0;j<10;j++)side(s*.749,.748,-1.48+.14*j,.078,.07,cream);
    }
    for(let i=0;i<4;i++){
      const z=-1.23+i*.191;
      side(-.979,1.082,z,.166,.105,[0xd7c488,0xa62d14,0xc38d1c,0x6b821c][i]);
      side(-.979,1.189,z,.053,.038,cream);
      side(-.981,1.083,z,.061,.089,cream);
    }
    for(const z of [-1.357,-.437])side(.769,1.25,z,.554,.037,0xba884d);
    for(const h of [.984,1.512])side(.769,h,-.895,.036,.964,0xba884d);
  }
}
