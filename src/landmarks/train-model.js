// Palermo Centrale, silver/blue ETR 104 with amber doors and yellow pinstripe.
// Photo reference https://www.bahnbilder.de/bild/italien~bahnhoefe~palermo-centrale/1442800/farbenpraechtig-etr-104-103-im-bahnhof.html
// 19 m game pitch. Each shell uses one opaque mesh, no glass sorting,
// shadow maps, lights or network assets. Cab lamps share a second mesh.
import * as THREE from 'three';

const steel=0xbec8ce, roof=0x768692, navy=0x123c78, blue=0x1762a2,
  rubber=0x202635, black=0x0c1721, glass=0x23435a, amber=0xff9022, gold=0xfada42;
const cache = new Map();
const paint = new THREE.MeshLambertMaterial({vertexColors:true, side:THREE.DoubleSide});
const head = new THREE.MeshBasicMaterial({color:0xfff3c9,side:THREE.DoubleSide});
const tail = new THREE.MeshBasicMaterial({color:0xff2314,side:THREE.DoubleSide});

function shell(cab,near) {
  const xyz=[],rgb=[],idx=[],c=new THREE.Color();
  function quad(a,b,d,e,color,top=color) {
    const i=xyz.length/3;
    xyz.push(...a,...b,...d,...e);
    for(const k of [color,color,top,top]){c.setHex(k); rgb.push(c.r,c.g,c.b);}
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  function panel(x,y,z,w,h,col,hi) {
    quad([x,y,z-w/2],[x,y,z+w/2],[x,y+h,z+w/2],[x,y+h,z-w/2],col,hi);
  }
  function box(x,y,z,w,h,l,col,cap=col){
    const a=x-w/2,b=x+w/2,p=z-l/2,q=z+l/2,t=y+h;
    panel(a,y,z,l,h,col);panel(b,y,z,l,h,col);
    for(const u of [p,q])quad([a,y,u],[b,y,u],[b,t,u],[a,t,u],col);
    quad([a,t,p],[b,t,p],[b,t,q],[a,t,q],cap);
    quad([a,y,p],[b,y,p],[b,y,q],[a,y,q],col);
  }
  // A horizontal section through the car, with two bevels around the nose.
  // Corresponding vertices at each height keep the windscreen flush.
  function ring(y,w,z){
    const p=cab?7.14:8.98;
    return [[-w,y,-9.08],[w,y,-9.08],[w,y,p],[w*.91,y,z-(cab ? .59 : .05)],
      [w*.68,y,z],[-w*.68,y,z],[-w*.91,y,z-(cab ? .59 : .05)],[-w,y,p]];
  }
  const sections=[
    [.56,1.18,9.02,rubber],[.86,1.35,9.30,navy],[1.12,1.4,9.37,blue],
    [1.36,1.4,9.33,gold],[1.45,1.4,9.30,steel],[1.78,1.4,9.17,black],
    [2.95,1.4,8.19,steel],[3.32,1.35,7.88,navy],[3.51,1.25,7.70,roof],
    [3.68,1.05,7.52,roof]
  ];
  let prev;
  for(let j=0;j<sections.length;j++){
    const [y,w,z]=sections[j],r=ring(y,w,cab?z:9.08);
    if(prev)for(let i=0;i<8;i++){
      const k=(i+1)%8, nose=cab&&i>=2&&i<=6;
      let col=sections[j-1][3],top=col;
      if(nose && j===6){col=black;top=0x416078;}
      if(nose && j===7)col=top=black;
      if(nose && i===4 && j===5)col=top=blue;
      quad(prev[i],prev[k],r[k],r[i],col,top);
    }
    if(!j||j===sections.length-1){
      for(let k=0;k<3;k++)quad(r[k],r[7-k],r[6-k],r[k+1],j?roof:rubber);
    }
    prev=r;
  }
  // Gangway and the underfloor battery / traction boxes.
  for(const sign of cab?[-1]:[-1,1]){
    box(0,.82,sign*9.29,2.06,2.46,.42,rubber);
    if(near)for(const dz of [.15,.29]) box(0,.85,sign*(9.08+dz),2.16,2.48,.06,0x414853);
  }
  box(0,.25,0,2.09,.46,10.6,rubber);
  for(const bogie of [-6.91,6.52]){
    box(0,near ? .29 : .02,bogie,near?1.41:1.83,near ? .46 : .73,2.87,black);
    if(!near)continue;
    for(const s of [-1,1]){
      panel(s*1.04,.33,bogie,2.25,.24,0x495660);
      for(const dz of [-.9,.9]){
        const z=bogie+dz;
        // Axle discs sit behind the side frame.
        const point=a=>[s*.90,.39+.39*Math.sin(a),z+.39*Math.cos(a)];
        for(let i=0;i<5;i++){
          const a=i*Math.PI/5,b=(i+1)*Math.PI/5;
          quad(point(a),point(b),point(-b),point(-a),0x51616f);
        }
        box(s*1.075,.3,z,.12,.22,.3,roof);
      }
    }
  }
  for(const s of [-1,1]){
    const windowZ=cab?[-8.03,-4.27,-2.14,0,2.14,6.35]:[-8.03,-4.27,-2.14,0,2.14,4.27,8.03];
    for(const z of windowZ){
      const w=Math.abs(z)>6?1.32:1.84;
      panel(s*1.404,1.86,z,w,1.03,0x101f30,glass);
      if(near){
        panel(s*1.41,2.54,z,w,.27,glass,0x608194);
        panel(s*1.413,1.87,z-.14,.055,.99,black);
        panel(s*1.403,1.74,z,w,.039,0x7e99a9);
      }
    }
    for(const z of [-6.14,cab?4.27:6.14]){
      panel(s*1.416,.89,z,1.67,2.34,amber,0xffb832);
      if(!near)continue;
      panel(s*1.424,.89,z,.046,2.34,rubber);
      for(const dz of [-.39,.39])panel(s*1.424,1.53,z+dz,.47,1.36,black,glass);
      panel(s*1.423,.90,z,1.66,.09,roof);
      panel(s*1.422,3,z,.98,.16,rubber);
      panel(s*1.426,3.07,z,.68,.045,gold);
    }
    if(near){
      panel(s*1.408,1.52,-3.95,.62,.11,0x169575);
      panel(s*1.411,1.52,-3.52,.24,.11,0xc53530);
      for(const z of [-7,6.45])panel(s*1.401,1.16,z,1.06,.081,steel);
    }
  }
  box(0,3.64,-1.86,1.77,.29,3.82,0x44586b,steel);
  box(0,3.64,3.12,1.77,.24,3.26,0x44586b,steel);
  if(near){
    for(const z of [-1.86,3.12])for(let i=-4;i<=4;i++)
      box(0,z<0?3.93:3.88,z+i*.27,1.40,.035,.15,0x435363);
    if(!cab){
      // Single-arm collector. Track origin .13 + collector 5.52 = 5.65 m wire.
      for(const x of [-.33,.33]){
        const bar=(y,z,Y,Z)=>quad([x,y,z],[x,Y,Z],[x,Y+.09,Z],[x,y+.09,z],rubber);
        bar(3.71,-5.9,4.55,-7.35);bar(4.55,-7.35,5.46,-5.7);
      }
      box(0,5.46,-5.7,1.75,.07,.14,rubber);
    }
    if(cab){
      box(0,.65,9.31,.56,.26,.34,rubber);
      quad([-.61,3.01,8.16],[.61,3.01,8.16],[.61,3.19,8.01],[-.61,3.19,8.01],0xffb530);
      for(const s of [-1,1])quad([s*.55,1.83,9.15],[s*.59,1.83,9.15],[s*.18,2.53,8.57],[s*.14,2.53,8.57],black);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
  return g;
}

function lamps(){
  const xyz=[];
  for(const s of [-1,1]){
    const a=[s*.54,1.51,9.30],b=[s*.91,1.51,9.30],c=[s*.91,1.68,9.24],d=[s*.57,1.64,9.25];
    xyz.push(...a,...b,...c,...a,...c,...d);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  return g;
}

export function createTrainCar(type){
  const cab=type!=='middle',group=new THREE.Group();
  let model=cache.get(cab);
  if(!model){
    model={near:shell(cab,true),far:shell(cab,false),lamps:cab?lamps():null};
    cache.set(cab,model);
  }
  const body=new THREE.Mesh(model.near,paint);
  if(type==='rear')body.rotation.y=Math.PI;
  group.add(body);
  group.userData.setDetail=near=>{body.geometry=near?model.near:model.far;};
  if(cab){
    const light=new THREE.Mesh(model.lamps,type==='front'?head:tail);
    body.add(light);
    group.userData.setLeading=leading=>{light.material=leading?head:tail;};
  }
  return group;
}
