// The Kalsa fronts use the upper 384 x 320 region of each civic atlas.
// The terrazzino at Piazza Marina has its own OSM footprint, w174497973.
// https://www.palermodavedere.it/gallery/IMG_8212.jpg
// https://www.palermodavedere.it/gallery/DSCN4294.jpg
// https://cdn-media.italiani.it/site-palermo/2019/04/20190424_102156-1024x890.jpg
import { paintFacade, bx, cyl, panel, balus, rail, prism } from './lmc-kit.js';

const loggia = 6.5;
const bays = [-1.5,-.5,.5,1.5];
const doors = [-3.62,0,3.62];
const ivory = '#f7edda', sandstone = '#ebd5af';

// Work in metres above the paving, from the centre of the frontage.
export function kalsaFace(g,w,h,W,H,theatre) {
  paintFacade(g,w,h,W,H,{base:theatre?'#d6b58d':'#f3efe5',seed:381});
  g.save();
  g.translate(w/2,h);g.scale(w/W,-h/H);
  const rect=(x,y,b,d,c)=>{g.fillStyle=c;g.fillRect(x,y,b,d)};
  function line(x,y,u,v,c,d=.057) {
    g.strokeStyle=c;g.lineWidth=d;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke();
  }
  function disc(x,y,r,c) {
    g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  }
  function rose(x,y,r) {
    disc(x,y,r,'#887969');disc(x,y+.026,r*.91,ivory);disc(x,y,r*.8,'#b6a995');
    for(let i=0;i<10;i++) {
      const a=i*Math.PI/5;
      disc(x+r*.54*Math.cos(a),y+r*.54*Math.sin(a),r*.17,ivory);
    }
    disc(x,y,r*.31,'#726b62');disc(x,y+.028,r*.26,ivory);
  }
  function fan(x,y,r) {
    for(const [d,c] of [[.26,'#a08769'],[.2,ivory],[.1,'#b9a489'],[0,'#242329']]) {
      g.fillStyle=c;g.beginPath();g.arc(x,y,r+d,0,Math.PI);g.fill();
    }
    for(let j=1;j<18;j++) {
      const a=j*Math.PI/18;
      line(x,y,x+Math.cos(a)*r,y+Math.sin(a)*r,'#796652',.043);
    }
    rect(x-r-.16,y-.16,2*r+.32,.16,sandstone);
  }
  function shutter(x,y,w,h) {
    rect(x-w/2-.08,y-.1,w+.16,h+.18,'#aba495');
    rect(x-w/2,y,w,h,'#1c2926');
    for(let z=.16;z<h;z+=.16)rect(x-w/2+.09,y+z,w-.18,.064,'#3b5146');
    rect(x-.035,y,.07,h,'#0d1518');
  }
  const l=W/2;
  if(theatre) {
    rect(-l,0,W,.58,'#8d8276');
    for(let y=.65;y<6.3;y+=.44)rect(-l,y,W,.024,'#bb996f');
    for(const x of doors) {
      fan(x,4.05,1.48);
      rect(x-1.48,0,2.96,3.9,'#987653');rect(x-1.37,0,2.74,3.79,ivory);
      rect(x-1.23,.14,2.46,3.45,'#3d2019');
      for(let i=0;i<4;i++) {
        const a=x-1.19+i*.6;
        rect(a,.21,.563,3.26,i%2?'#74432c':'#693820');
        for(const [y,dy] of [[.34,.8],[1.25,.65],[2,1.33]]) {
          rect(a+.06,y,.44,dy,'#41231b');rect(a+.11,y+.04,.35,dy-.11,'#8d4f30');
          rect(a+.13,y+.07,.33,dy-.16,'#6f3b22');
        }
      }
      for(const s of [-1,1])disc(x+.16*s,1.6,.082,'#f4c577');
    }
    for(const x of [-5.43,-1.81,1.81,5.43])rose(x,5.21,.29);
    for(const s of [-1,1]) {
      const x=s*6.92;
      rect(x-.76,1.6,1.52,1.99,'#6f4b36');
      rect(x-.65,1.71,1.3,1.77,s<0?'#28384a':'#8f3631');
      disc(x,2.91,.39,'#f5cc83');
      for(const y of [1.98,2.15,2.32])rect(x-.42,y,.84,.059,ivory);
    }
    for(const x of [-6.93,...doors,6.93]) {
      const r=Math.abs(x)>6?.65:1.21;
      fan(x,9.47,r);
      rect(x-r-.13,7.2,2*r+.26,2.28,ivory);
      rect(x-r,7.22,2*r,2.26,'#2e3343');
      line(x,7.2,x,9.54,'#1a1716',.12);
      for(const y of [8.95,9.45])line(x-r,y,x+r,y,'#171514',.085);
      rect(x-r,7.22,r-.05,.44,'#41475c');
    }
    g.save();g.scale(1,-1);g.font='bold .62px Georgia';g.textAlign='center';
    g.fillStyle='#332726';g.fillText('REAL TEATRO SANTA CECILIA',0,-11.42,11.2);g.restore();
    for(let x=-l+.22;x<l;x+=.35)rect(x,12.16,.19,.27,'#9a7957');
  } else {
    rect(-l,0,W,loggia,'#bdbaac');
    for(let y=.25;y<loggia;y+=.5)rect(-l,y,W,.035,'#a8a194');
    for(const i of bays) {
      const x=i*W/4;
      // Recessed grilles above the four shopfronts, with dressed
      // limestone around each arch and little iron balcony brackets.
      fan(x,3.59,1.93);
      for(let j=0;j<=14;j++) {
        const a=Math.PI*j/14;
        line(x+1.93*Math.cos(a),3.59+1.93*Math.sin(a),
          x+2.18*Math.cos(a),3.59+2.18*Math.sin(a),'#9a8f7a');
      }
      rect(x-1.76,0,3.52,3.46,'#e4ded0');rect(x-1.56,.1,3.12,3.08,'#343331');
      for(const s of [-1,1]) {
        const a=x+.74*s;
        rect(a-.69,.4,1.38,2.64,'#635543');
        rect(a-.58,.57,1.16,.59,'#45362b');
        rect(a-.58,1.29,1.16,1.63,'#6b776f');
        for(let j=0;j<10;j++)rect(a-.58,1.32+j*.16,1.16,.07,'#394540');
        disc(x+s*.23,1.38,.086,'#f3cb7e');
      }
      rect(x-1.57,3.19,3.14,.16,'#877962');
      for(const u of [-.8,0,.8])rect(x+u-.09,14.64,.18,.61,'#8d8170');
      rose(x,13.6,.83);
      for(const [y,dy] of [[6.67,4.4],[15.33,3.7]]) {
        const r=y>10?.79:1.04;
        rect(x-r-.3,y-.14,2*r+.6,dy+.38,'#bbb5a6');
        rect(x-r-.25,y,2*r+.5,dy+.2,'#fff7e7');
        shutter(x,y,2*r,dy);
        rect(x-r-.45,y+dy+.2,2*r+.9,.17,'#9c9489');
        if(y<10) {
          g.fillStyle='#c6bdae';g.beginPath();g.moveTo(x-1.56,11.5);
          if(Math.abs(i)>1)g.lineTo(x,12.24);
          else g.quadraticCurveTo(x,12.72,x+1.56,11.5);
          g.lineTo(x+1.56,11.5);g.fill();
        }
      }
    }
  }
  g.restore();
}

export function theatreFront(M,W,H) {
  const b=(x,X,y,Y,d,c)=>bx('flat',M,x,X,y,Y,0,d,{c});
  const l=W/2;
  // The street is 41 cm below the mean elevation of the theatre.
  // The first tread also needs to be reachable from the dropped kerb.
  b(-5.85,5.85,-.65,-.14,1.48,'#ac9b89');
  b(-5.76,5.76,-.14,.03,1.01,'#cdbda5');
  b(-5.68,5.68,.03,.18,.54,ivory);
  b(-l,l,6.12,6.42,.48,sandstone);
  b(-l,l,6.42,6.61,.63,ivory);
  b(-l,l,12.43,H,.57,ivory);
  b(-l+.51,l-.51,H,H+.36,.27,sandstone);
  for(const x of [-5.43,-1.81,1.81,5.43]) {
    b(x-.18,x+.18,.3,3.94,.22,sandstone);
    b(x-.2,x+.2,6.61,11.18,.34,ivory);
    b(x-.36,x+.36,6.61,7.12,.44,sandstone);
    b(x-.33,x+.33,10.99,11.19,.45,sandstone);
  }
  // A small copper relief breaks the silhouette above the inscription.
  b(-1.85,1.85,H+.36,H+.73,.28,ivory);
  b(-.19,.19,H+.73,H+1.49,.11,'#687b7b');
  for(const s of [-1,1]) {
    const x=s*.56;
    cyl('flat',.16,.49,1.06,5,{M,p:[x,H+.73,.09],c:'#819593'});
    cyl('flat',.15,.16,.33,6,{M,p:[x,H+1.79,.09],c:'#9aaba9'});
  }
}

const terrace=[[587.4,-192],[593.8,-209.1],[598,-207.6],[591.6,-190.4]];
export function fattaFront(M,W,H,key,avg,lo) {
  // Keep the low terrace solid at street level and use the lower part
  // of the front texture again on the exposed ends.
  prism('flat',terrace,lo-1,avg+loggia,{c:'#c3b9a7'});
  const l=W/2, top=loggia;
  const uvk=[1,(320*top/H-3)/512],uvo=[0,194/512];
  panel(key,W,top,{M,p:[0,0,4.54],uvk,uvo});
  for(const s of [-1,1]) {
    panel(key,4.46,top,{M,p:[s*(l+.095),0,2.24],ry:s*Math.PI/2,uvk:[.25,uvk[1]],uvo});
    balus(M,4.46,.97,{p:[s*l,top,2.22],ry:s*Math.PI/2});
  }
  bx('flat',M,-l-.16,l+.16,top-.2,top,0,4.68,{c:ivory});
  balus(M,W,.97,{p:[0,top,4.48]});
  bx('flat',M,-l,l,H-.45,H-.21,0,.42,{c:ivory});
  for(const i of bays) {
    const x=i*W/4;
    bx('flat',M,x-1.72,x+1.72,-.33,.36,4.44,5.32,{c:'#c2b9a6'});
    bx('flat',M,x-1.06,x+1.06,15.15,15.34,0,.85,{c:ivory});
    rail(M,2.02,.87,{p:[x,15.34,.78]});
    cyl('flat',.33,.22,.59,6,{M,p:[x,top,3.91],c:'#a75d3e'});
    cyl('flat',.17,.49,.94,5,{M,p:[x,top+.59,3.91],c:'#48723f'});
  }
  for(const x of [-3.81,0,3.81])bx('flat',M,x-.06,x+.06,top,10.53,3.43,3.55,{c:'#826e51'});
  bx('flat',M,-3.92,3.92,10.53,10.7,.09,3.65,{c:'#efe2bc'});
}
