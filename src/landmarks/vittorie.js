// Galleria delle Vittorie. Facade, chamfered portals, covered arcade and
// marble grid based on the Via Maqueda facade and 2014 reopening photos.
// https://tour.palermo.it/it/palermo/cosa-vedere/dettagli/galleria-delle-vittorie
// https://palermo.repubblica.it/cronaca/2014/07/12/foto/riapre_la_galleria_delle_vittorie_in_via_maqueda-91412596/1/
import * as THREE from 'three';
import { begin, endSteps, pauseModel, initShared, defMat, groundY, frame, box, panel, gridMesh, prism,
  paintFacade, noiseDots, streaks, ringSegs } from './lmc-kit.js';
import { streamed } from './parts.js';
import { vittorieId, outer, inner, mix, length, passages, wings } from './vittorie-plan.js';

const both = {side:THREE.DoubleSide};
function materials() {
  initShared();
  defMat('gvUpper',256,256,[8,4],(g,w,h)=> {
    paintFacade(g,w,h,8,4,{base:'#edaf93',trim:'#ffdbc1',seed:14,grime:0,
      rows:[{y0:.32,y1:3.12,w:1.65,n:2,m:2,fr:.1}],bands:[{y:3.88,h:.12,c:'#e2a384'}]});
    g.fillStyle='#7e9287';g.fillRect(37,56,54,109);g.fillRect(165,56,54,29);
    g.fillStyle='#394f4b88';for(let y=56;y<164;y+=4){g.fillRect(37,y,54,1);if(y<85)g.fillRect(165,y,54,1);}
  },both);
  defMat('gvStores',512,512,[10,9],(g,w,h)=>{
    paintFacade(g,w,h,10,9,{base:'#d1bda1',trim:'#9d927f',glass:'#3c3731',seed:9,
      rows:[{y0:5.9,y1:7.5,w:2.9,n:2,m:2.5,fr:.08}],
      bands:[{y:5.25,h:.22,c:'#ccc2af'},{y:8.3,h:.56,c:'#8e8273'}]});
    for(let i=0;i<2;i++){
      let x=i*256;
      g.fillStyle='#37332e';g.fillRect(x+19,229,218,283);
      g.fillStyle=i?'#818680':'#435650';g.fillRect(x+24,236,208,276);
      for(let y=239;y<512;y+=5){g.fillStyle='#17151188';g.fillRect(x+24,y,208,2);g.fillStyle='#efe6dd44';g.fillRect(x+24,y+2,208,1);}
      g.fillStyle='#211f1c';g.fillRect(x+110,454,36,5);
      g.fillStyle='#e2d5bd';g.fillRect(x+3,221,9,254);
      g.fillStyle='#382e24';for(let k=0;k<10;k++)g.fillRect(x+54+k*16,85,3,91);
    }
    streaks(g,w,h,65,788,.25,145);
    noiseDots(g,w,h,3900,3,27,['#45372630','#e6e2d422']);
  },both);
  defMat('gvName',512,128,[6,1.5],(g,w,h)=>{
    g.textAlign='center';g.font='900 49px sans-serif';
    for(let i=0;i<2;i++){
      g.fillStyle=i?'#353638':'#5b332688';
      g.fillText('G A L L E R I A  D E L L E',256,i?53:58,488);
      g.fillText('V I T T O R I E',256,i?111:116,325);
    }
  },{alphaTest:.45,noShadow:true});
  defMat('gvFloor',256,256,[3.6,3.6],(g,w,h)=>{
    g.fillStyle='#ece3d2';g.fillRect(0,0,w,h);
    g.fillStyle='#535657';
    for(const x of [0,119,247]){g.fillRect(0,x,w,17);g.fillRect(x,0,17,h);}
    for(const x of [32,159])for(const y of [32,159]){
      g.fillStyle='#646463';g.fillRect(x,y,74,74);
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){g.fillStyle=(i+j)%2?'#9e9a8e':'#a9a89f';g.fillRect(x+1+i*18,y+1+j*18,17,17);}
    }
    noiseDots(g,w,h,1750,2,68,['#482e1725','#fff5ec44']);
  },both);
  defMat('gvGlass',256,256,[4,4],(g,w,h)=>{
    g.fillStyle='#d5e0dc';g.fillRect(0,0,w,h);
    for(let i=0;i<6;i++)for(let j=0;j<5;j++){
      const x=i*w/6,y=j*h/5;
      g.fillStyle=['#b8d7d9','#f8f6e3','#d8e6df','#eed5a9','#97beb9','#faf0d4'][(i+j*3+i*j*2)%6];
      g.fillRect(x,y,w/6,h/5);
      g.strokeStyle='#4b4540';g.lineWidth=3;g.strokeRect(x,y,w/6,h/5);
    }
    noiseDots(g,w,h,900,4,317,['#76523120','#ffe39d35']);
  },{...both,emissive:0x74746d,noShadow:true});
  defMat('gvIron',0,0,[1,1],null,{noShadow:true});
  defMat('gvStone',0,0,[1,1],null,both);
}

function* build(){
  materials();
  const y=groundY(-50,-224), top=y+29.3, spring=y+8.6, peach='#ffbaa1', metal='#3d3834';
  begin(y);
  const pt=(p,h)=>[p[0],h,p[1]];
  function face(key,a,b,lo,hi,n=1,r=1,c='#ffffff'){
    gridMesh(key,[[pt(a,lo),pt(b,lo)],[pt(a,hi),pt(b,hi)]],(i,j)=>[j*n,i*r],{c,noao:true});
  }
  function beam(a,b,d,c=metal){
    const dx=b[0]-a[0],dh=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dh,dz);
    box('gvIron',d,l,d,{p:a,ry:Math.atan2(dx,dz),rx:Math.atan2(Math.hypot(dx,dz),dh),c,noao:true});
  }
  const ledge=(a,b,h,w,c)=>beam(pt(a,h),pt(b,h),w,c);
  // Front of a bay points out of the building, with U increasing to the right.
  const basis=(a,b,h)=>{
    const [x,z]=mix(a,b,.5), d=length(a,b);
    return frame(x,h,z,(a[1]-b[1])/d,(b[0]-a[0])/d);
  };
  const stores=(a,b,inside)=>{
    const n=Math.max(1,Math.round(length(a,b)/9.5));
    face('gvStores',a,b,y-.85,spring,n,1,inside?'#e2d7c5':'#fff8ee');
    for(let i=0;i<=n*2;i++){
      const [x,z]=mix(a,b,i/(n*2));
      box('plaster',.31,6.1,.33,{p:[x,y-.8,z],c:'#d0c8b9'});
    }
  };
  function opening(pair,innerSide,principal){
    const [a,b]=pair, d=length(a,b), M=basis(a,b,y), cap=y+6.6;
    const lintel=innerSide?'#e4d8c2':peach;
    face('gvStone',a,b,cap,spring,1,1,lintel);
    const s=1.05/d;
    const outline=[pt(a,y-1),pt(a,cap-1),pt(mix(a,b,s),cap),pt(mix(a,b,1-s),cap),pt(b,cap-1),pt(b,y-1)];
    for(let i=0;i<5;i++)beam(outline[i],outline[i+1],.2,'#fff0d7');
    for(const sign of [-1,1]){
      const p=sign===1?b:a;
      gridMesh('gvStone',[[pt(p,cap-1),pt(mix(a,b,sign===1?1-s:s),cap)],[pt(p,cap),pt(p,cap)]],()=>[0,0],{c:lintel});
    }
    if(!innerSide){
      for(const sign of [-1,1]){
        const x=sign*(d/2+.3);
        box('plaster',.62,6.58,1.05,{M,p:[x,-.8,.06],c:'#eee1cc'});
        box('gvStone',.62,2.84,.53,{M,p:[x,5.78,.025],c:peach});
      }
      panel('gvName',d*.98,1.48,{M,p:[0,6.86,.12]});
      if(principal)for(const sign of [-1,1]){
        const x=sign*(d/2+.55);
        box('gvIron',.075,.09,.66,{M,p:[x,4.7,.31],c:metal});
        box('gvIron',.12,.5,.12,{M,p:[x,4.72,.59],c:metal});
        box('gvGlass',.32,.49,.32,{M,p:[x,5.14,.59]});
        for(const h of [5.11,5.63])box('gvIron',.44,.08,.44,{M,p:[x,h,.59],c:metal});
      }
    }
  }
  for(const {i,j,outside,inside} of passages){
    stores(outer[i],outside[0],false);stores(outside[1],outer[j],false);
    stores(inside[0],inner[i],true);stores(inner[j],inside[1],true);
    opening(outside,false,i===0);opening([inside[1],inside[0]],true,false);
    for(let k=0;k<2;k++){
      const a=outside[k],b=inside[k];
      face('gvStores',a,b,y-1,y+5.62,1,1,'#bc9d84');
      ledge(a,b,y+5.64,.16,'#d9c3aa');
    }
    // Return the bevel along both reveals, not just across the sign.
    const ceiling=pair=>{
      const t=1.05/length(...pair);
      return [pt(pair[0],y+5.6),pt(mix(...pair,t),y+6.6),
        pt(mix(...pair,1-t),y+6.6),pt(pair[1],y+5.6)];
    };
    gridMesh('gvStone',[ceiling(outside),ceiling(inside)],(i,j)=>[j,i],{c:'#d3bfa8'});
    for (const t of [.22,.5,.78]){
      const [x,z]=mix(mix(...outside,.5),mix(...inside,.5),t);
      box('gvIron',.65,.09,.65,{p:[x,y+6.49,z],c:metal});
      box('gvGlass',.53,.06,.53,{p:[x,y+6.44,z]});
    }
    yield* pauseModel();
  }
  for(const ring of [outer,inner])for(let i=0;i<4;i++){
    const a=ring[i],b=ring[(i+1)%4],n=Math.max(1,Math.round(length(a,b)/8));
    face('gvUpper',a,b,spring,top,n,5);
    ledge(a,b,spring,.33,'#dcc7af');ledge(a,b,top,.43,'#efd7bf');
    if(ring===outer){
      const M=basis(b,a,spring);
      for(let floor=0;floor<5;floor++)for(let side of [-1,1]){
        const x=side*(length(a,b)/2-4), h=(top-spring)*floor/5+.2;
        box('plaster',5,.18,1.25,{M,p:[x,h,.55]});
        panel('rail',5,1.02,{M,p:[x,h+.18,1.16]});
      }
    }
    yield* pauseModel();
  }
  prism('stone',outer,top-.16,top,{holes:[inner]});
  // A weathered two-pitch skylight. Crossbeams and diagonal bracing cast
  // the silhouette, the patterned panes cost one opaque material.
  const span=t=>[mix(inner[0],inner[1],t),mix(inner[3],inner[2],t)];
  const ridge=t=>pt(mix(...span(t),.5),spring+2.35);
  const eave=(t,k)=>pt(span(t)[k],spring);
  for(let k=0;k<2;k++){
    gridMesh('gvGlass',[[eave(0,k),eave(1,k)],[ridge(0),ridge(1)]],(i,j)=>[15*j,2*i],{noao:true});
    for(let i=0;i<=15;i++){
      const t=i/15;
      beam(eave(t,k),ridge(t),.14);
      if(i<15)beam(eave(t,k),ridge((i+1)/15),.065);
      if(k===0)beam(eave(t,0),eave(t,1),.14);
    }
  }
  beam(ridge(0),ridge(1),.22);
  for (const t of [0,1]) {
    gridMesh('gvGlass',[[eave(t,0),eave(t,1)],[ridge(t),ridge(t)]],(i,j)=>[i?1.5:j*3,i*.8],{noao:true});
    beam(pt(mix(...span(t),.5),spring),ridge(t),.11);
  }
  // Follow the grade beneath the arcade. The two side streets are
  // shallower than Maqueda, so a single plane would bury the pattern.
  function paving(from,to,n){
    const rows=[];
    for(let i=0;i<=n;i++)rows.push(from.map((a,k)=>{
      const p=mix(a,to[k],i/n);
      return pt(p,groundY(...p)+.115);
    }));
    gridMesh('gvFloor',rows,(_i,_j,[x,,z])=>[(x*.976-z*.218)/3.6,(x*.218+z*.976)/3.6],{noao:true});
  }
  paving(span(0),span(1),30);
  for(const p of passages)paving(p.outside,p.inside,6);
  const group=yield* endSteps('Galleria delle Vittorie');
  group.userData.solids=wings.map(p=>[p,null,top-.4]);
  return group;
}
const walls=wings.flatMap(ring=>ringSegs(Array.from({length:ring.length/2},(_,i)=>ring.slice(i*2,i*2+2))));
export const VITTORIE={
  name:'Galleria delle Vittorie',x:-50,z:-224,radius:54,
  skipIds:[vittorieId],dropWalls:[vittorieId],walls,...streamed(build)
};
