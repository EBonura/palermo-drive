// The open passenger Ape. Coordinates in metres, +Z towards the headlamp.
// The same shell is visible from the street and from the driver's seat.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAT, canvasTex } from './vehicle-art.js';
import { box, cylX, cylZ, tor, PI, TAU } from './vehicle-kit.js';
import { freeCanvas } from '../core/core.js';

const soft = (w,h,d,r) => new RoundedBoxGeometry(w,h,d,1,r);
const disc = (r,n=24) => new THREE.CircleGeometry(r,n);
const rubber=[424,344,88,88], silver=[424,432,88,80];
const dial = [0,256,256,256], leather = [0,0,512,256], badge = [256,256,256,88], lens = [256,344,168,168];
function tile(g,[x,y,w,h]) {
  const uv = g.attributes.uv;
  for (let i=0;i<uv.count;i++) uv.setXY(i,(x+2+(w-4)*uv.getX(i))/512,1-(y+h-2-(h-4)*uv.getY(i))/512);
  return g;
}

// A single shared sheet for the stitched vinyl, instruments, nameplate and fluted glass.
function drawDetails(g) {
  const circle = (x,y,r,color) => {
    g.fillStyle=color; g.beginPath(); g.arc(x,y,r,0,TAU); g.fill();
  };
  g.fillStyle='#221e1c'; g.fillRect(0,0,512,512);
  for (let x=0;x<512;x+=64) {
    const pleat=g.createLinearGradient(x,0,x+64,0);
    for (const [t,c] of [[0,'#826143'],[.055,'#b69b76'],[.21,'#fce8bf'],[.68,'#ebd3af'],[.94,'#d1b791'],[1,'#705137']]) pleat.addColorStop(t,c);
    g.fillStyle=pleat; g.fillRect(x,0,64,256);
    g.fillStyle='#fff2d4'; for(let y=0;y<256;y+=9) g.fillRect(x+5,y,1,6);
  }
  const edge=g.createLinearGradient(0,0,0,256);
  for(const [t,c] of [[0,'#462d1d8c'],[.09,'#462d1d00'],[.88,'#462d1d00'],[1,'#462d1da0']]) edge.addColorStop(t,c);
  g.fillStyle=edge; g.fillRect(0,0,512,256);
  const data=g.getImageData(0,0,512,256);
  for(let i=0;i<data.data.length;i+=4) {
    const grain=8*Math.sin(i*1.321+Math.sin(i*.35)*7);
    for(let j=0;j<3;j++) data.data[i+j]+=grain;
  }
  g.putImageData(data,0,0);
  g.save(); g.translate(128,384);
  circle(0,0,126,'#b9b3a6'); circle(0,0,120,'#272e31'); circle(0,0,114,'#fff3ce');
  g.textAlign='center'; g.textBaseline='middle';
  for(let i=0;i<=60;i++) {
    const angle=(i/60-.5)*4.5;
    g.save(); g.rotate(angle); g.fillStyle=i>49?'#b1321a':'#101d26';
    g.fillRect(-1.5,-109,3,i%5?7:15); g.restore();
    if(i%5===0) {
      g.font='bold 16px sans-serif'; g.fillStyle='#20232a';
      g.fillText(2*i,81*Math.sin(angle),-81*Math.cos(angle));
    }
  }
  g.font='bold 14px sans-serif'; g.fillText('km/h',0,-44);
  g.fillStyle='#252829'; g.fillRect(-40,31,80,22);
  g.fillStyle='#fdf4df'; g.font='bold 16px monospace'; g.fillText('0 0 0 8 8',0,43,72);
  g.restore();
  g.fillStyle='#12273b';g.fillRect(256,256,256,88);
  g.textAlign='center'; g.fillStyle='#f2e5cf'; g.font='italic bold 49px Georgia,serif';g.fillText('Calessino',384,316,226);
  const glass=g.createRadialGradient(316,400,4,340,428,84);
  glass.addColorStop(0,'#fff');glass.addColorStop(.65,'#f0e6bf');glass.addColorStop(1,'#878880');
  g.fillStyle=glass; g.fillRect(...lens);
  for(let x=257;x<424;x+=8) {
    g.fillStyle='#453d302e'; g.fillRect(x,344,2,168);
    g.fillStyle='#ffffff99'; g.fillRect(x+2,344,2,168);
  }
  // The last two swatches share the instrument sheet.
  g.fillStyle='#303030'; g.fillRect(...rubber);
  for(let i=0;i<2600;i++) {
    g.fillStyle=i%3?'#09080860':'#96877140';
    g.fillRect(425+(i*31.316)%86,345+Math.abs(Math.sin(i*7.56))*85,1.5,1);
  }
  const sky=g.createLinearGradient(435,433,454,513);
  for(const [t,c] of [[0,'#606c76'],[.4,'#c7d9df'],[.5,'#fff'],[.54,'#474644'],[.74,'#897f6d'],[1,'#dfdad2']]) sky.addColorStop(t,c);
  g.fillStyle=sky; g.fillRect(...silver);
}
let details, dialMaterial;
function upholstery() {
  if (!details) details=new THREE.MeshStandardMaterial({map:freeCanvas(canvasTex(512,512,drawDetails),drawDetails),roughness:.66});
  return details;
}
export function cushion(w,h,d) {
  return [upholstery(),tile(soft(w,h,d,.049),leather)];
}

// U follows the perimeter from the left sill round the nose to the right sill.
// V runs from the waist down. Extra rows catch light along the pressed lip.
function skin(rows,segments,point) {
  const geo=new THREE.PlaneGeometry(1,1,segments,rows.length-1), p=geo.attributes.position;
  for (let j=0;j<rows.length;j++) for(let i=0;i<=segments;i++)
    p.setXYZ(j*(segments+1)+i,...point(rows[j],i/segments));
  geo.computeVertexNormals();
  return geo;
}
function shell(T,M) {
  const rows=[[1.07,.526,1.365],[1.048,.553,1.415],[1.008,.57,1.48],[.948,.576,1.54],
    [.87,.578,1.578],[.76,.575,1.6],[.63,.561,1.582],[.584,.55,1.55],[.552,.52,1.506]];
  // A more elliptical section at the waist, broad shoulders at lamp height.
  const hull=skin(rows,24,([y,w,z],t)=>{
    const a=PI*(t-.5);
    return [w*Math.sin(a),y,.79+(z-.79)*Math.cos(a)];
  });
  T.add(M.cab,hull);
  // Bright pinstripes follow the curve including the return into the footwell.
  for (const [y,w,z,r] of [[.948,.58,1.547,.004],[.962,.578,1.535,.002]]) {
    for (const s of [-1,1]) {
      const line=Array.from({length:13},(_,i)=>{
        const a=.238+i*.109;
        return new THREE.Vector3(s*w*Math.sin(a),y,.79+(z-.79)*Math.cos(a));
      });
      T.add(MAT.white,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line),12,r,4));
    }
  }
  const inner=hull.clone().scale(.975,.98,.979).translate(0,.008,.016);
  const index=inner.index.array;
  for(let i=0;i<index.length;i+=3) [index[i],index[i+1]]=[index[i+1],index[i]];
  inner.computeVertexNormals(); T.add(M.body,inner);
  T.add(MAT.dark,soft(.986,.118,.615,.057),0,.55,.981);
  T.add(M.body,soft(1.15,.115,1.01,.052),0,.385,.315);
  T.add(MAT.floor,box(1.06,.027,.94),0,.452,.31);
  for(let i=-7;i<=7;i++) T.add(MAT.dark,box(.026,.011,.85),i*.068,.47,.32);
  T.add(M.body,soft(.99,.345,.53,.062),0,.63,.12);
  for(const s of [-1,1]) {
    T.add(MAT.dark,box(.09,.033,.85),s*.57,.36,.31);
    T.add(MAT.chrome,box(.02,.024,.86),s*.614,.37,.31);
    T.add(M.body,soft(.065,.41,.32,.031),s*.558,.632,-.004);
    T.add(MAT.chrome,box(.042,.025,.29),s*.584,.84,0);
    T.add(MAT.dark,box(.04,.038,.15),s*.588,.714,.01);
    T.add(MAT.chrome,box(.043,.012,.13),s*.59,.725,.01);
    T.tube(MAT.chrome,[s*.557,.82,.13],[s*.557,.48,.26],.014);
    T.tube(M.body,[s*.537,.42,.81],[s*.552,1.018,.8],.035);
    T.tube(M.body,[s*.552,1.018,.8],[s*.526,1.058,1.18],.034);
    T.add(M.body,box(.031,.147,.219),s*.507,.507,.897);
    T.tube(MAT.dark,[s*.551,.535,.789],[s*.552,1.021,.79],.038);
    T.tube(MAT.chrome,[s*.532,.48,.794],[s*.544,1.033,.794],.011);
  }
  // Continuous wraparound impact rubber with polished upper moulding.
  for (const [y,w,z,r,material] of [[.604,.57,1.594,.037,MAT.dark],[.649,.566,1.596,.012,MAT.chrome]]) {
    const pts=Array.from({length:19},(_,i)=>new THREE.Vector3(w*Math.sin((i-9)*.155),y,.79+(z-.79)*Math.cos((i-9)*.155)));
    T.add(material,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),18,r,6,false));
  }
  T.add(MAT.dark,cylZ(.135,.148,.078,24),0,.784,1.6);
  T.add(MAT.chrome,tor(.127,.017,6,28),0,.784,1.647);
  T.add(upholstery(),tile(disc(.115),lens),0,.784,1.653);
  T.add(MAT.chrome,soft(.241,.076,.026,.012),0,.973,1.526,-.79);
  T.add(upholstery(),tile(new THREE.PlaneGeometry(.222,.063),badge),0,.984,1.539,-.79);
  for (const s of [-1,1]) {
    T.add(MAT.chrome,cylZ(.052,.057,.036,12),s*.421,.795,1.347,0,s*.92);
    T.add(MAT.orange,cylZ(.039,.047,.04,12),s*.447,.795,1.367,0,s*.92);
    for(let j=0;j<4;j++) T.add(MAT.dark,box(.118,.012,.014),s*(.283-j*.003),.728+j*.039,1.498+(j===1?.006:j===2?.005:-.001),0,s*.65);
  }
}

function screen(T,M) {
  // Arched header and convex single glass pane with a rubber channel.
  const edge=(t,v)=>{
    const x=2*t-1;
    return [x*(.526-.051*v),1.067+v*(.862-.059*x*x),1.342-.47*v-.163*x*x];
  };
  T.add(MAT.plastic,skin([1,0],12,(v,t)=>edge(t,v)));
  for (const v of [0,1]) {
    const path=new THREE.CatmullRomCurve3(Array.from({length:13},(_,i)=>new THREE.Vector3(...edge(i/12,v))));
    T.add(MAT.dark,new THREE.TubeGeometry(path,12,.021,6));
    const rim=new THREE.TubeGeometry(path,12,.032,6);
    T.add(M.pillar,rim,0,v?.029:-.028,0);
  }
  for (const s of [-1,1]) {
    const side=(s+1)/2;
    T.tube(M.pillar,edge(side,0),edge(side,1),.034,8);
    T.tube(MAT.dark,edge(side*.956+.022,0),edge(side*.956+.022,1),.015);
    T.tube(MAT.chrome,[s*.501,1.128,1.15],[s*.708,1.342,1.125],.012);
    T.add(MAT.chrome,cylZ(.092,.088,.04,16),s*.71,1.395,1.12,0,-s*.31);
    T.add(MAT.dark,cylZ(.083,.083,.013,16),s*.717,1.395,1.098,0,-s*.31);
    T.add(upholstery(),tile(disc(.08,16),silver),s*.72,1.395,1.089,0,PI-s*.31);
    T.add(MAT.chrome,cylZ(.033,.047,.023,12),s*.705,1.393,1.14,0,-s*.31);
  }
  T.add(MAT.dark,cylZ(.027,.027,.058,10),0,1.047,1.36);
  T.limb(MAT.dark,[0,1.052,1.382],[.193,1.238,1.256],.015);
  T.limb(MAT.dark,[-.034,1.166,1.317],[.388,1.303,1.139],.018);
}

function dash(K,T,M) {
  const B=K.on('bar');
  T.add(upholstery(),tile(soft(.941,.112,.347,.052),rubber),0,1.018,1.048);
  T.add(M.body,soft(.97,.208,.16,.048),0,.925,.978);
  T.add(MAT.chrome,box(.92,.012,.019),0,.967,.883);
  T.add(MAT.dark,soft(.272,.1,.026,.012),-.295,.893,.88);
  T.add(MAT.chrome,box(.072,.012,.013),-.295,.917,.863);
  for(const s of [-1,1]) {
    for(let i=0;i<5;i++) T.add(MAT.floor,box(.155,.017,.009),s*.322,1.072,1.01+.021*i);
    T.add(MAT.dark,box(.135,.019,.05),s*.284,.995,.87);
  }
  for(let j=0;j<4;j++) {
    const x=.197+.061*j;
    T.add(MAT.dark,box(.048,.069,.031),x,.896,.882,-.12);
    T.add(j===0?MAT.orange:MAT.alu,box(.021,.008,.01),x,.908,.864);
  }
  T.add(upholstery(),tile(soft(.29,.224,.223,.068),rubber),0,1.105,.98);
  T.add(MAT.chrome,cylZ(.104,.104,.026,28),0,1.132,.863,.34);
  // Warm backlighting on the dial alone. Reuse the sheet across liveries.
  dialMaterial ??= new THREE.MeshBasicMaterial({map:upholstery().map,color:0xfdebc6});
  T.add(dialMaterial,tile(disc(.097,32),dial),0,1.138,.847,.34,PI);
  const centre=[0,1.14,.841];
  K.spec.dial=centre;
  K.group('needle',centre);
  const needle=K.on('needle',...centre);
  needle.add(MAT.tail,box(.005,.087,.003),0,.031,0);
  needle.add(MAT.dark,cylZ(.012,.012,.007,10));
  T.add(MAT.dark,cylZ(.091,.081,.107,12),0,.49,.805,1.86);
  T.add(MAT.dark,box(.215,.105,.16),0,.507,.792);
  T.add(MAT.dark,box(.115,.17,.17),0,.568,.84);
  T.tube(M.body,[0,.445,.814],[0,1.12,.62],.053,10);
  for(let i=0;i<5;i++) T.add(MAT.dark,tor(.058,.008,4,12),0,.748+.026*i,.729-.008*i,1.87);
  B.add(MAT.chrome,cylX(.017,.017,.73,10));
  B.add(M.body,soft(.152,.088,.11,.037),0,0,0);
  B.add(MAT.chrome,cylZ(.028,.028,.02,16),0,0,-.053);
  B.add(MAT.dark,cylZ(.022,.022,.012,16),0,0,-.061);
  B.add(MAT.chrome,box(.025,.005,.008),0,0,-.066,0,0,.44);
  for(const s of [-1,1]) {
    B.add(upholstery(),tile(cylX(.026,.026,.128,12).clone(),rubber),s*.342,0,0);
    for(const x of [.29,.31,.33,.35,.37,.39]) B.add(MAT.dark,cylX(.0275,.0275,.005,10, true),s*x,0,0);
    B.add(MAT.chrome,cylX(.026,.026,.01,10),s*.41,0,0);
    B.add(MAT.dark,box(.056,.066,.063),s*.243,0,0);
    B.add(s===1?MAT.orange:MAT.tail,box(.022,.019,.012),s*.245,0,-.034);
    B.tube(MAT.chrome,[s*.236,.022,.02],[s*.28,.024,.08],.008);
    B.tube(MAT.chrome,[s*.28,.024,.08],[s*.401,.02,.054],.008);
    B.tube(MAT.dark,[s*.238,0,.025],[s*.116,-.134,.102],.007,4);
    B.tube(MAT.dark,[s*.116,-.134,.102],[0,-.206,.05],.007,4);
  }
}

export function passengerCab(K,M,P,addWheel) {
  const T=K.on('tilt');
  T.add(MAT.tyre,soft(.865,.118,2.32,.05),0,.283,-.35);
  K.stage=1;
  T.add(...cushion(.596,.225,.508),0,.928,.173);
  T.add(...cushion(.577,.414,.122),0,1.197,-.067,-.11);
  shell(T,M); screen(T,M); dash(K,T,M);
  K.stage=null;
  const wheel=K.wheel(0,.23,1.15,.23,.15,true);
  for(const s of [-1,1]) wheel.p.add(MAT.chrome,cylZ(.021,.021,.37,8),s*.095,.17,-.04,1.35);
  const fender=skin([-.99,-.8,-.5,0,.5,.8,.99],16,(x,t)=>{
    const a=-.38+t*3.77, r=.293-.048*x**4;
    return [.124*x,r*Math.sin(a),r*Math.cos(a)];
  });
  wheel.p.add(M.arch,fender);
  addWheel(K,wheel,'lapa',P.rims);
}
