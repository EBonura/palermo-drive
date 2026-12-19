// Shared authored details baked into garage rigs. One colour sheet for printed
// parts, dark stitched upholstery, engine vents and lamp prisms across liveries.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { freeCanvas } from '../core/core.js';
import { MAT, canvasTex } from './vehicle-art.js';
import { plane, box, cylX, cylZ, PI, TAU } from './vehicle-kit.js';

export const rounded = (w,h,d,r) => new RoundedBoxGeometry(w,h,d,1,r);
const plates = ['PA 2841','PA 5096','PA 7012','PA 3815','PA 9011','PA 1987','PA 6245','PA 1030'];
function finish(g) {
  g.fillStyle='#181818';g.fillRect(0,0,512,512);
  for(let i=0;i<plates.length;i++) {
    const x=(i%2)*256, y=(i>>1)*64;
    g.fillStyle='#e7e4d6'; g.fillRect(x+6,y+6,244,52);
    g.fillStyle='#163b77';g.fillRect(x+6,y+6,18,52);g.fillRect(x+232,y+6,18,52);
    g.fillStyle='#13171a'; g.textAlign='center'; g.font='bold 45px monospace';
    g.fillText(plates[i],x+128,y+48,194);
    g.fillStyle='#fff';g.font='bold 16px sans-serif';g.fillText('I',x+15,y+45);
    g.fillStyle='#f4cd53';g.fillRect(x+12,y+15,6,6);
  }
  for(let i=0;i<8;i++) {
    const x=32*i, rib=g.createLinearGradient(x,0,x+32,0);
    for(const [t,c] of [[0,'#171412'],[.12,'#50473c'],[.38,'#574f45'],[.95,'#352e2a'],[1,'#131214']]) rib.addColorStop(t,c);
    g.fillStyle=rib;g.fillRect(x,256,32,256);
    g.fillStyle='#b19b7b';for(let j=257;j<512;j+=7)g.fillRect(x+3,j,1,4);
  }
  for(let i=0;i<16;i++) {
    const y=256+i*8;
    g.fillStyle='#0f1418';g.fillRect(256,y,256,8);
    g.fillStyle='#626666';g.fillRect(256,y,256,3);
    g.fillStyle='#a8aaab';g.fillRect(256,y,256,1);
    g.fillStyle='#181d21';for(let x=264;x<512;x+=50)g.fillRect(x,y,3,8);
  }
  for(let i=0;i<2;i++) {
    const x=256+i*128;
    g.fillStyle=i?'#a61b0e':'#eee6c8';g.fillRect(x,384,128,128);
    for(let j=0;j<128;j+=6) {
      g.fillStyle='#ffeed755';g.fillRect(x+j,384,2,128);
      g.fillStyle='#180e092e';g.fillRect(x,384+j,128,2);
    }
    g.fillStyle='#ffffff33';g.fillRect(x,395,128,25);
  }
}
let sheet;
function mapped(geo,x,y,w,h) {
  sheet ??= new THREE.MeshStandardMaterial({map:freeCanvas(canvasTex(512,512,finish),finish),roughness:.57});
  const uv=geo.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(x+2+(w-4)*uv.getX(i))/512,1-(y+h-2-(h-4)*uv.getY(i))/512);
  return [sheet,geo];
}
export const padded = (w,h,d) => mapped(rounded(w,h,d,.045),0,256,256,256);
const plate = (T,id,w,h,y,z,rx=0) => T.add(...mapped(new THREE.PlaneGeometry(w,h),256*(id%2),64*(id>>1),256,64),0,y,z,rx,z<0?PI:0);
const grille = (T,w,h,x,y,z,ry) => T.add(...mapped(new THREE.PlaneGeometry(w,h),256,256,256,128),x,y,z,0,ry);
const lamp = (T,w,h,x,y,z) => T.add(...mapped(new THREE.PlaneGeometry(w,h),z<0?384:256,384,128,128),x,y,z,0,z<0?PI:0);

export function commercialCab(T,B,operable) {
  // Defroster vents, throttle and brake cables inside the delivery cab.
  for(const s of [-1,1]) {
    grille(T,.19,.066,s*.292,1.001,1.081,PI);
    T.add(MAT.dark,box(.024,.035,.69),s*.579,.373,.25,0,-s*.082);
    T.add(MAT.alu,box(.033,.025,.68),s*.58,.396,.25,0,-s*.082);
    if(!operable) T.add(MAT.chrome,box(.025,.022,.185),s*.596,.802,.127,0,-s*.082);
    T.add(MAT.dark,box(.07,.026,.26),s*.49,.324,.35);
    B.tube(MAT.chrome,[s*.253,.012,0],[s*.296,.023,.064],.007);
    B.tube(MAT.chrome,[s*.296,.023,.064],[s*.397,.018,.044],.007);
    B.tube(MAT.dark,[s*.254,0,.018],[0,-.2,.12],.007);
    for(let i=0;i<4;i++)B.add(MAT.dark,cylX(.024,.024,.007,5,true),s*(.325+i*.02),0,0);
  }
  T.add(MAT.dark,rounded(.225,.12,.19,.041),0,1.067,1.158);
  T.add(MAT.chrome,cylZ(.051,.051,.03,10),0,1.074,1.061,.28);
  T.add(MAT.white,new THREE.CircleGeometry(.043,10).rotateY(PI),0,1.079,1.044,.28);
  T.limb(MAT.tail,[0,1.08,1.033],[.03,1.061,1.028],.005);
  grille(T,.255,.066,0,.908,1.605,0);
  lamp(T,.293,.114,0,.76,1.627);
}

export function freight(T,M,van) {
  const z=van?-1.6:-1.8;
  plate(T,van?1:0,.31,.103,van?.57:.47,z-.017);
  for(const s of [-1,1]) {
    if (van) {
      // Rolled rain gutters, horizontal pressings, latch rods and hinge pins.
      for(const y of [.61,.73,1.13,1.25,1.37,1.49]) {
        T.add(M.body,box(.022,.036,1.26),s*.666,y,-.895);
        if(y>1)T.add(M.body,box(.44,.034,.023),s*.342,y,z-.008);
      }
      T.add(MAT.chrome,box(.031,.038,1.42),s*.655,1.756,-.892);
      T.add(MAT.alu,box(.023,1.06,.026),s*.116,1.137,z-.026);
      for(const y of [.738,1.019,1.553])T.add(MAT.dark,box(.052,.043,.04),s*.116,y,z-.027);
      T.add(MAT.chrome,box(.155,.023,.032),s*.18,1.012,z-.05);
      lamp(T,.128,.062,s*.52,.7,z-.023);
    } else {
      for(const y of [.67,.775,.88]) {
        T.add(M.body,box(.016,.032,1.53),s*.702,y,-.99);
        T.add(M.body,box(.63,.032,.016),s*.34,y,z-.003);
      }
      for(const x of [.18,.532]) T.add(MAT.alu,cylX(.022,.022,.133,6,true),s*x,.61,z-.026);
      T.add(MAT.dark,box(.088,.107,.027),s*.614,.863,z-.018);
      T.add(MAT.chrome,box(.068,.024,.038),s*.614,.894,z-.036);
      lamp(T,.125,.063,s*.56,.5,z-.01);
    }
  }
}
export function cycleTrim(T,B,id) {
  const [x,y,z,py,pz,a]=[[.34,.03,-.04,.37,-1.081,.3],[.3,.02,-.12,.46,-1.121,.3],[.36,.1,-.04,.6,-.932,-.5]][id];
  plate(T,id+2,id===1?.182:.15,.095,py,pz,a);
  for(const s of [-1,1]) {
    const root=[s*(x-.087),y,z];
    B.add(MAT.dark,rounded(.046,.061,.062,.015),...root);
    B.add(s>0?MAT.orange:MAT.tail,box(.019,.011,.01),root[0],y+.005,z-.033);
    for(let i=-2;i<=2;i++)B.add(MAT.dark,cylX(.028,.028,.007,8,true),s*(x+i*.017),y,z);
    B.tube(MAT.chrome,root,[s*(x-.052),y+.022,z+.086],.007);
    B.tube(MAT.chrome,[s*(x-.052),y+.022,z+.086],[s*(x+.051),y+.014,z+.067],.007);
    B.tube(MAT.dark,root,[s*.078,-.105,.035],.006,4);
    if(id===0) {
      T.tube(MAT.chrome,[s*.248,.235,.396],[s*.199,.91,.299],.009);
      for(let i=0;i<5;i++) T.add(MAT.dark,box(.011,.012,.136),s*(.277-.004*Math.abs(i-2)),.413+i*.026,-.71);
      T.add(MAT.chrome,box(.018,.021,.31),s*.269,.482,-.56,0,s*.024);
      T.tube(MAT.chrome,[s*.201,.258,-.822],[s*.222,.267,-.396],.009);
      T.tube(MAT.chrome,[s*.13,.642,-.81],[s*.127,.699,-.962],.012);
      T.add(MAT.dark,box(.028,.018,.48),s*.083,.232,.153);
    } else if(id===1) {
      T.add(MAT.alu,box(.027,.016,.43),s*.191,1.116,-1);
      T.add(MAT.orange,box(.07,.035,.021),s*.137,1.062,-1.209);
    } else {
      T.add(MAT.chrome,cylX(.066,.066,.017,12),s*.11,.376,-.072);
      T.add(MAT.dark,cylX(.019,.019,.022,8),s*.113,.376,-.072);
      for(let i=0;i<6;i++)T.add(MAT.dark,new THREE.CircleGeometry(.009,6).rotateY(s*PI/2),s*.122,.376+.05*Math.cos(i*TAU/6),-.072+.05*Math.sin(i*TAU/6));
    }
  }
}

export function hatchTrim(T,M) {
  plate(T,5,.423,.111,.3,1.829); plate(T,5,.423,.111,.33,-1.829);
  grille(T,.38,.126,0,.531,1.764,0);
  for(const s of [-1,1]) {
    lamp(T,.398,.134,s*.5,.64,-1.763);
    for(let j=0;j<3;j++) T.add(MAT.dark,box(.009,.14,.013),s*(.39+j*.113),.64,-1.767);
    T.add(MAT.chrome,box(.041,.018,.108),s*.875,.715,.006);
    T.add(M.trim,box(.022,.046,1.415),s*.875,.447,0);
    T.add(MAT.chrome,box(.022,.009,1.42),s*.878,.472,0);
    T.add(MAT.orange,box(.026,.049,.115),s*.875,.623,1.445);
    // Screen arms stowed at the scuttle.
    T.limb(MAT.dark,[s*.31,.817,.782],[s*.31-.23,.854,.745],.012);
    T.limb(MAT.dark,[s*.31-.418,.848,.754],[s*.31-.02,.881,.717],.014);
  }
  T.add(MAT.dark,rounded(.217,.046,.04,.015),0,.674,-1.764);
  T.add(MAT.alu,cylZ(.016,.016,.013,8),0,.674,-1.788);
}

export function lorryTrim(T,M) {
  plate(T,6,.5,.125,.7,4.417);plate(T,6,.5,.125,.96,-4.46);
  grille(T,1.54,.45,0,1.42,4.324,0);
  for(const s of [-1,1]) {
    for(let i=0;i<3;i++) {
      T.add(MAT.dark,box(.18,.044,.61),s*1.15,.55+.208*i,2.755);
      T.add(MAT.alu,box(.036,.022,.61),s*1.24,.564+.208*i,2.755);
    }
    T.tube(MAT.chrome,[s*1.21,1.05,2.522],[s*1.21,1.91,2.522],.019);
    for(let i=0;i<6;i++) {
      const z=-4.18+i*1.22;
      T.add(MAT.dark,box(.056,.087,.154),s*1.235,1.229,z);
      T.add(MAT.orange,box(.021,.052,.128),s*1.266,1.229,z);
    }
    for(const x of [.36,.925]) T.add(MAT.alu,cylX(.044,.044,.257,8),s*x,1.239,-4.475);
    T.add(MAT.dark,box(.56,.37,.032),s*.956,.326,-2.237);
    T.add(MAT.alu,box(.494,.032,.035),s*.956,.213,-2.245);
    lamp(T,.194,.086,s*.95,.96,-4.459);
  }
}

export function transitTrim(T) {
  for(const s of [-1,1]) {
    plate(T,7,.52,.14,.57,s>0?6.116:-5.918);
    for (const z of [-5.15,-3.71,-1.93,-.95,.636,2.26,4.107,5.34]) {
      T.add(MAT.dark,plane(.164,.093),s*1.269,.641,z,0,s*PI/2);
    }
    for(const z of [-5.02,-3.598,-2.22,-.905,.506,1.903,3.13,4.116])
      T.add(MAT.dark,plane(.055,1.186),s*1.268,1.87,z,0,s*PI/2);
    for(const z of [-1.612,1.48,3.79]) T.add(MAT.dark,box(.016,.478,.014),s*1.252,.994,z);
    T.add(MAT.dark,box(.033,.053,11.313),s*1.251,2.451,-.11);
    T.add(MAT.chrome,box(.034,.019,11.31),s*1.253,2.477,-.11);
    for(const z of [-2.31,1.54,3.93]) {
      const hatch = new THREE.PlaneGeometry(.55,1.05).rotateX(-PI/2);
      T.add(...mapped(hatch,256,256,256,128),s*.311,z<0?3.266:3.306,z);
    }
  }
  grille(T,1.688,.568,0,1.11,-5.919,PI);
  grille(T,.864,.756,1.269,1.888,-5.255,PI/2);
}
