// Compact fictional patrol helicopter. The pale belly, blue cabin and
// glazing are inspired by Palermo's Boccadifalco unit.
// https://palermo.repubblica.it/cronaca/2019/11/15/foto/palermo_il_reparto_volo_della_polizia_compie_45_anni-241181358/1/
import * as T from 'three';
import { freeCanvas } from '../render/texture-engine.js';

function paint(g){
  const box=(c,x,y,w,h)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  box('#fff',0,0,256,128);
  box('#286cb3',0,0,256,111);
  box('#1b578d',0,0,256,12);
  box('#eef3f4',0,65,256,41);
  box('#174375',0,80,256,3);
  box('#ccdae1',0,84,256,22);
  const panel=(x,y,w,h,r)=>{
    g.beginPath();g.roundRect(x,y,w,h,r);
  };
  for(const [x,w] of [[58,57],[116,51]]){
    panel(x,17,w,62,3);
    g.strokeStyle='#173e65';g.lineWidth=1;g.stroke();
    box('#143048',x+5,56,9,2);box('#afc0cd',x+5,56,8,1);
    box('#99b5c2',x+w-2,26,3,4);box('#99b5c2',x+w-2,68,3,4);
  }
  const sky=g.createLinearGradient(0,18,0,62);
  for(const [p,c] of [[0,'#284965'],[.45,'#5e8ca4'],[.51,'#375973'],[1,'#132737']])sky.addColorStop(p,c);
  for(const [x,w,y,h] of [[63,47,21,30],[121,42,19,32],[169,72,10,42]]){
    panel(x,y,w,h,5);g.fillStyle='#12263a';g.fill();
    panel(x+2,y+2,w-4,h-4,4);g.fillStyle=sky;g.fill();
    box('#d8edf877',x+4,y+3,w-8,1);
  }
  box('#192b3e',190,12,3,39);
  // Mask the lower corners of the windscreen and carry the blue trim
  // around the radome instead of converging all stripes at one point.
  g.fillStyle='#286cb3';g.beginPath();g.moveTo(210,52);g.lineTo(242,48);
  g.lineTo(242,54);g.closePath();g.fill();
  box('#286cb3',241,1,15,63);
  box('#eef3f4',230,65,26,40);
  box('#d2dce1',230,84,26,22);
  box('#192b3e',110,60,3,3);
  for(let x=36;x<54;x+=3)box('#143a5e',x,27,2,14);
  for(let x=10;x<247;x+=6)box('#10294088',x,63,1,1);
  // A separate inscription patch for legible lettering on both flanks.
  box('#286cb3',0,112,110,16);
  g.font='bold 14px sans-serif';g.fillStyle='white';g.fillText('POLIZIA',3,125);
}
export function airframeMaterial(){
  const c=document.createElement('canvas');c.width=256;c.height=128;
  paint(c.getContext('2d'));
  const map=freeCanvas(new T.CanvasTexture(c),paint);
  map.colorSpace=T.SRGBColorSpace;
  return new T.MeshLambertMaterial({vertexColors:true,map});
}

// Longitudinal stations, z, centre height, half width and half height.
// A continuous skin avoids the intersecting nose, cabin and belly shells.
const cabin=[
  [-1.76,1.65,.21,.24],[-1.43,1.50,.54,.56],[-.94,1.42,.86,.81],
  [-.45,1.42,.96,.90],[.46,1.42,.98,.91],[1.02,1.41,.93,.88],
  [1.44,1.36,.80,.77],[1.83,1.30,.64,.63],[2.10,1.23,.45,.41],[2.20,1.20,.22,.22]
];
const blue=0x286cb3, white=0xf4f7f8, metal=0x788795, ink=0x273440;
export function airframe(tier){
  const p=[],uv=[],colors=[],idx=[],c=new T.Color();
  function point(x,y,z,col,u=196,v=120){
    p.push(x,y,z);uv.push(u/256,1-v/128);
    c.setHex(col);
    colors.push(Math.round(255*c.r),Math.round(255*c.g),Math.round(255*c.b));
    return p.length/3-1;
  }
  function quad(a,b,c,d){idx.push(a,b,c,a,c,d);}
  function shell(rows,n,col){
    const first=p.length/3;
    for(const [z,y,w,h] of rows){
      for(let i=0;i<n;i++){
        const a=i*Math.PI*2/n, x=w*Math.sin(a),dy=h*Math.cos(a);
        if(col)point(x,y+dy,z,col);
        else {
          const along=3+(z+1.76)*63,around=4+Math.min(i,n-i)*198/n;
          if(z<=1.44)point(x,y+dy,z,0xffffff,along,around);
          else {
            // Project the windscreen from ahead. A narrow blue mullion
            // joins both halves at the roof instead of a radial UV pinch.
            const t=Math.min(1,(z-1.44)/.39);
            const u=242-43*Math.abs(x);
            const v=Math.max(11,Math.min(100,50+(1.28-y-dy)*48));
            point(x,y+dy,z,0xffffff,along*(1-t)+u*t,around*(1-t)+v*t);
          }
        }
      }
    }
    const last=first+n*(rows.length-1);
    for(let j=first;j<last;j+=n)for(let i=0;i<n;i++){
      const a=j+i,b=j+(i+1)%n;quad(a,a+n,b+n,b);
    }
    for(let i=1;i<n-1;i++)idx.push(first,first+i,first+i+1,last,last+i+1,last+i);
  }
  // Struts and running gear. Share each ring's vertices with its neighbours.
  function tube(a,b,r,s,col,n=6){
    const axis=new T.Vector3().subVectors(b,a).normalize();
    const u=new T.Vector3(Math.abs(axis.y)>.9?1:0,Math.abs(axis.y)>.9?0:1,0).cross(axis).normalize();
    const v=new T.Vector3().crossVectors(axis,u);
    const k=p.length/3;
    for(const [o,radius] of [[a,r],[b,s]]) for(let i=0;i<n;i++){
      const t=i*Math.PI*2/n;
      const q=o.clone().addScaledVector(u,Math.cos(t)*radius).addScaledVector(v,Math.sin(t)*radius);
      point(q.x,q.y,q.z,col);
    }
    for(let i=0;i<n;i++){
      const j=k+i,l=k+(i+1)%n;quad(j,l,l+n,j+n);
    }
    for(let i=1;i<n-1;i++)idx.push(k,k+i+1,k+i,k+n,k+n+i,k+n+i+1);
  }
  const vec=(...args)=>new T.Vector3(...args);
  const near=tier<=1,mid=tier<=2;
  // Give distant aircraft their own profile. Grid reduction used to
  // merge the running gear and the two faces of the vertical fin.
  if(tier>=4){
    const far=tier===5;
    shell(far?[cabin[0],cabin[4],cabin[8]]:[cabin[0],cabin[2],cabin[5],cabin[8]],far?4:6,0);
    shell([[-4.34,2.05,.1,.13],[-1.43,1.61,.25,.3]],4,blue);
    const a=point(0,1.75,-4.42,blue),b=point(0,2.9,-4.39,blue),d=point(0,2.02,-3.8,blue);
    idx.push(a,b,d,point(0,2.02,-3.8,blue),point(0,2.9,-4.39,blue),point(0,1.75,-4.42,blue));
    tube(vec(0,2.2,0),vec(0,2.93,0),.17,.08,metal,3);
    if(!far){
      shell([[-1.15,2.12,.26,.15],[.36,2.32,.43,.28]],4,blue);
      for(const side of [-1,1]){
        const x=side*.76;
        tube(vec(x,.055,-1.43),vec(x,.055,1.58),.075,.075,ink,3);
        tube(vec(x,.055,.4),vec(side*.4,.85,.4),.07,.07,metal,3);
      }
    }
    return finish();
  }
  shell(near?cabin:mid?cabin.filter((_,i)=>i!==1&&i!==3&&i!==6):[cabin[0],cabin[2],cabin[5],cabin[7],cabin[9]],near?16:mid?12:8,0);
  shell([[-4.34,2.05,.083,.105],[-1.43,1.61,.245,.27]],near?10:6,blue);
  // Tapered vertical fin, swept back at the top.
  const fin=[[-4.05,1.71],[-4.43,1.7],[-4.49,2.87],[-4.26,2.87],[-3.88,2.06]];
  for(const side of [-1,1]){
    const k=p.length/3;
    for(const [z,y] of fin)point(side*.055,y,z,y>2.6?white:blue);
    for(let i=1;i<4;i++)side>0?idx.push(k,k+i,k+i+1):idx.push(k,k+i+1,k+i);
  }
  const end=p.length/3-10;
  for(let i=0;i<5;i++){
    const a=end+i,b=end+(i+1)%5;quad(a,b,b+5,a+5);
  }
  const engine=[[-1.3,2.03,.24,.14],[-.62,2.24,.46,.29],[.35,2.34,.42,.24],[.74,2.27,.24,.09]];
  shell(engine,near?10:mid?6:4,blue);
  tube(vec(0,2.39,0),vec(0,2.93,0),.11,.075,metal,near?8:4);
  const sides=near?6:mid?4:3;
  for(const side of [-1,1]){
    const x=side*.76;
    tube(vec(x,.055,-1.43),vec(x,.055,1.48),.055,.055,ink,sides);
    if(mid)tube(vec(x,.055,1.46),vec(x,.205,1.78),.055,.04,ink,4);
    for(const z of [-.61,.85])tube(vec(x,.055,z),vec(side*.44,.84,z),.045,.055,metal,sides);
    tube(vec(0,2.03,-3.83),vec(side*.81,2.1,-3.97),.15,.065,white,mid?4:3);
    if(near){
      // The decal sits on the straight cabin panel between two rings.
      const patch=(row,f,u,v)=>{
        const [z,y,w,h]=cabin[row];
        return point(side*(w*(1-f*(1-Math.cos(Math.PI/8)))+.006),y-h*f*Math.sin(Math.PI/8),z,0xffffff,u,v);
      };
      const a=side===1?4:3,b=7-a;
      quad(patch(a,.055,1,113),patch(a,.75,1,127),patch(b,.75,64,127),patch(b,.055,64,113));
      tube(vec(side*.30,2.29,-.7),vec(side*.32,2.33,-1.15),.15,.13,metal);
      tube(vec(side*.32,2.33,-1.15),vec(side*.32,2.33,-1.17),.115,.115,ink);
    }
  }
  if(mid){
    tube(vec(0,.80,1.37),vec(0,.525,1.48),.17,.15,ink);
    tube(vec(0,.525,1.48),vec(0,.465,1.57),.13,.12,0xffefb0);
    tube(vec(0,2.85,-4.34),vec(0,2.93,-4.34),.065,.05,0xff3020);
    tube(vec(0,2.80,0),vec(0,2.91,0),.21,.19,ink);
  }
  return finish();
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Uint8BufferAttribute(colors,3,true));
    g.setIndex(idx);g.computeVertexNormals();
    return g;
  }
}
