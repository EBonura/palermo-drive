// Mondello, the fishermen's pier and the timber fingers alongside:
// https://panormus.es/Palermo/Costa-y-playas/Mondello-imagenes/muelle-pescadores.jpg
// https://www.marinareservation.com/timthumb.php?h=605&src=%2Fupload%2Fmarina%2F481%2FMondello_Marina_1.jpg&w=910
// Original paint, one sheet for the entire marina. Each hull occupies
// 64 x 152 px above a matching side stripe. Leave gutters for minification.
import * as THREE from 'three';
import { defMat, part, RNG } from './lmc-kit.js';

const colors = [
  ['#1896c7', '#0c416c', '#2076ab'],
  ['#226eab', '#102e51', '#ad4936'],
  ['#e8e4d6', '#405763', '#91806b'],
];
function paint(g) {
  const rect = (x,y,w,h,c) => { g.fillStyle = c; g.fillRect(x,y,w,h); };
  const boat = (inset, c) => {
    g.beginPath();
    for (const [x,y] of [[32,5+inset*1.4],[55-inset,32],[61-inset,65],[54-inset,148-inset],
        [10+inset,148-inset],[3+inset,65],[9+inset,32]]) g.lineTo(x,y);
    g.closePath(); g.fillStyle = c; g.fill();
  };
  for (let k = 0; k < 3; k++) {
    const [rail, trim, floor] = colors[k], launch = k === 2;
    g.save(); g.translate(k*64, 0);
    rect(0,0,64,152,trim);
    boat(0,rail); boat(4,'#233947'); boat(6,floor);
    g.save(); g.clip();
    for (let x = 6; x < 60; x += 5) {
      rect(x,8,1,140,'#000b234d'); rect(x+1,8,1,140,'#ffffff27');
    }
    // Shadow under the gunwales, wooden cross seats and enclosed bow.
    const shade = g.createLinearGradient(10,0,54,0);
    shade.addColorStop(0,'#0e1b32a8'); shade.addColorStop(.38,'#0e1b3200');
    shade.addColorStop(.72,'#0e1b3200'); shade.addColorStop(1,'#0e1b326e');
    rect(0,0,64,152,shade);
    rect(0,0,64,launch ? 65 : 39,'#101927');
    rect(0,0,64,launch ? 61 : 35,rail);
    for (const y of launch ? [116,132] : [55,90,124]) {
      rect(4,y,56,12,'#1523329e');
      rect(4,y,56,8,launch ? '#f4eedf' : '#ce9760');
      rect(4,y,56,1,'#f7deb0');
      rect(4,y+6,56,1,'#5534238f');
    }
    g.restore();
    rect(29,19,6,7,'#dde2df');
    rect(30,21,4,4,trim);
    rect(25,134,14,16,'#1e2a32');
    rect(26,135,12,6,'#57616b');
    rect(27,135,10,1,'#adb6bd');
    g.restore();
    const y = 154 + k*34;
    rect(0,y,192,34,rail);
    rect(0,y+5,192,25,'#f2efe1');
    rect(0,y+6,192,3,trim);
    rect(0,y+19,192,2,launch ? '#a44135' : rail);
    rect(0,y+22,192,12,trim);
    if (launch) for (const x of [43,60,77]) rect(x,y+11,10,4,'#223a48');
  }
  // Raked cabin glazing, a white cap with sunroof.
  rect(192,0,64,87,'#eeeadd');
  const glass = g.createLinearGradient(0,5,0,30);
  glass.addColorStop(0,'#7a9eb0'); glass.addColorStop(.46,'#33475a'); glass.addColorStop(1,'#102635');
  rect(199,6,50,25,glass);
  rect(199,29,50,3,'#23323b');
  rect(223,6,2,25,'#e2e4df');
  rect(211,49,26,18,'#979f98');
  rect(213,51,22,13,glass);
  // Pontoon planks, metal edge strips, fasteners. The broad concrete
  // pier has larger precast panels with a dark wet tide mark.
  const r = RNG(682);
  for (const concrete of [false,true]) {
    const y = concrete ? 172 : 88, step = concrete ? 38 : 5;
    rect(192,y,64,84,concrete ? '#938878' : '#382f27');
    for (let v = 3; v < 79; v += step) {
      const c = concrete ? '#d8cfb9' : ['#af8a62','#9a7452','#b18c6e'][(r()*3)|0];
      rect(197,y+v,54,step-1,c);
      for (const x of [201,245]) rect(x,y+v+1,2,2,'#545352');
    }
    for (const x of [196,249]) rect(x,y+2,3,80,'#bbb8ab');
    for (let i=0; i<160; i++) rect(198+r()*50,y+3+r()*76,2,1,'#39291d26');
    rect(192,y+79,64,5,'#31392c61');
  }
}

// Unit templates are built once. The kit applies the actual length,
// width, yaw and tint when appending them to the landmark batch.
function model(write) {
  const p = [], uv = [];
  const face = (a,b,c,d) => {
    for (const v of d ? [a,b,c,a,c,d] : [a,b,c]) {
      p.push(v[0],v[1],v[2]); uv.push(v[3]/256,1-v[4]/256);
    }
  };
  write(face);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  return geo;
}

function hull(k, cabin, motor) {
  return model(face => {
    // Clockwise in x,z, viewed from above. Bow is +z, with a little sheer.
    const rim = [[-.78,-1],[-1,.15],[-.8,.6],[0,1],[.8,.6],[1,.15],[.78,-1]];
    const deck = rim.map(([x,z]) => [x,.47+.2*Math.max(0,z),z,k*64+32+x*30,76-z*72]);
    for (let i=1; i<rim.length-1; i++) face(deck[0],deck[i],deck[i+1]);
    for (let i=0; i<rim.length; i++) {
      const j = (i+1)%rim.length, y = 154+k*34;
      const v = (n,low,u) => {
        const [x,h,z] = deck[n];
        return [low ? x*.68 : x,low ? -.2 : h,low ? z*.91 : z,u,y+(low ? 30 : 2)];
      };
      const a = 6+(i===6 ? 0 : deck[i][2]+1)*90;
      const b = 6+(i===6 ? 2 : deck[j][2]+1)*90;
      face(v(i,true,a),v(j,true,b),v(j,false,b),v(i,false,a));
    }
    // Raised, tilted outboard on the small open Costa Sud boats. Sample
    // the existing dark engine cover and its silver highlight for the cap.
    if (motor) {
      const hood = [[-.19,-1.06],[-.19,-.87],[.19,-.87],[.19,-1.06]];
      const cover = (i,top) => {
        const [x,z] = hood[i];
        return [x,top ? .86 : .46,z+(top ? -.05 : .06),k*64+32+x*20,top ? 139 : 146];
      };
      for (let i=0; i<4; i++) {
        const j = (i+1)%4;
        face(cover(i,false),cover(j,false),cover(j,true),cover(i,true));
      }
      face(...hood.map(([x,z])=>[x,.86,z-.05,k*64+32+x*20,136+20*(z+1)]));
    }
    if (!cabin) return;
    const glass = (i,high,u) => {
      const s = i<2 ? -1 : 1, bow = i===1 || i===2;
      return [s*(high ? .48 : .66), high ? 1.26 : .47,
        bow ? (high ? .19 : .39) : (high ? -.28 : -.38),u,high ? 3 : 36];
    };
    for (let i=0; i<4; i++) {
      const j = (i+1)%4;
      face(glass(i,false,195),glass(j,false,253),glass(j,true,253),glass(i,true,195));
    }
    face([-.48,1.26,-.28,195,82],[-.48,1.26,.19,195,44],[.48,1.26,.19,253,44],[.48,1.26,-.28,253,82]);
  });
}

const hulls = [], decks = [];
let registered = false;
export function marinaPaint() {
  if (registered) return;
  registered = true;
  defMat('mnMarina',256,256,[1,1],paint,{roughness:.72});
}
export function moored(x,y,z,ry,len,beam,k,cabin,c,motor=false) {
  const geo = hulls[cabin ? 3 : motor ? 4+k : k] ??= hull(k,cabin,motor);
  part('mnMarina',geo,{p:[x,y,z],s:[beam*.5,1,len*.5],ry,c,noao:true,uv:'keep'});
}

export function walkway(x,y,z,ry,w,h,l,concrete,start,finish) {
  const geo = decks[(concrete ? 4 : 0) + (start ? 2 : 0) + (finish ? 1 : 0)] ??= model(face=>{
    const v = (x,z,t,u,b) => [x,t,z,u,b+(concrete ? 172 : 88)];
    face(v(-.5,-.5,1,196,76),v(-.5,.5,1,196,4),v(.5,.5,1,252,4),v(.5,-.5,1,252,76));
    for (const s of [-1,1]) face(v(s*.5,s*.5,0,198,82),v(s*.5,-s*.5,0,250,82),
      v(s*.5,-s*.5,1,250,4),v(s*.5,s*.5,1,198,4));
    for (const s of [-1,1]) if (s < 0 ? start : finish) {
      face(v(-s*.5,s*.5,0,198,82),v(s*.5,s*.5,0,250,82),
        v(s*.5,s*.5,1,250,4),v(-s*.5,s*.5,1,198,4));
    }
  });
  part('mnMarina',geo,{p:[x,y,z],s:[w,h,l],ry,noao:true,uv:'keep'});
}
