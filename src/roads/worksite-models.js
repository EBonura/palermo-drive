// Visuals only. All driving heights and traffic obstacles come from ramp-spots.
import * as THREE from 'three';
import { KINDS, ZONE_BEFORE, ZONE_AFTER } from './ramp-spots.js';
import { paint as P } from './worksite-atlas.js';

class Sheet {
  constructor() { this.points = []; this.index = []; this.uv = []; }
  // UVs are authored in atlas pixels, starting at the bottom left.
  face([x,y,w,h], points, coords) {
    const j = this.points.length / 3;
    this.index.push(j,j+1,j+2);
    if (points.length === 4) this.index.push(j,j+2,j+3);
    const a = x*128, b = (512-y-h)*128, c = (x+w)*128, d = (512-y)*128;
    if (coords) this.uv.push(...coords);
    else {
      this.uv.push(a,b,c,b,c,d);
      if (points.length === 4) this.uv.push(a,d);
    }
    for (const point of points) this.points.push(...point);
  }
  box(x0,x1,y0,y1,z0,z1,paint=P.steel,side=paint) {
    this.face(paint, [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]]);
    this.face(paint, [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]]);
    this.face(side, [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]]);
    this.face(side, [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]]);
    this.face(paint, [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]]);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3));
    g.setAttribute('uv', new THREE.Uint16BufferAttribute(this.uv, 2, true));
    g.setIndex(this.index); g.computeVertexNormals();
    return g;
  }
}

export function coneModels() {
  const base = new Sheet(), tag = new Sheet();
  // The underside becomes visible when a cone flies off the ground.
  base.box(-.23,.23,0,.056,-.23,.23,P.rubber);
  base.face(P.rubber,[[-.23,0,-.23],[.23,0,-.23],[.23,0,.23],[-.23,0,.23]]);
  base.box(-.195,.195,.056,.085,-.195,.195,P.rubber);
  const ring = (i,r,y) => [r*Math.cos(i*Math.PI/5), y, -r*Math.sin(i*Math.PI/5)];
  for (let i=0; i<10; i++) {
    base.face(P.cone,[ring(i,.15,.085),ring(i+1,.15,.085),ring(i+1,.035,.785),ring(i,.035,.785)]);
  }
  tag.face(P.label,[[.07,.46,-.096],[-.07,.46,-.096],[-.07,.55,-.084],[.07,.55,-.084]]);
  return { g:base.geo(), sg:tag.geo() };
}

export function barrierModel(length) {
  const m = new Sheet();
  m.box(-.02,.045,.48,1.02,0,length,P.steel,P.panel);
  // A-frame and feet, matching the 52 cm spread used by the old base.
  for (const z of [.72,1.28]) {
    for (const x of [-.23,.23]) {
      m.face(P.steel,[[x-.027,0,z],[x+.027,0,z],[.027,.54,z],[-.027,.54,z]]);
      m.face(P.steel,[[x,0,z-.022],[x,0,z+.022],[0,.54,z+.022],[0,.54,z-.022]]);
    }
    m.face(P.rubber,[[-.26,.02,z+.06],[.26,.02,z+.06],[.26,.02,z-.06],[-.26,.02,z-.06]]);
  }
  return m.geo();
}

export function beaconModel() {
  const m = new Sheet();
  m.box(-.09,.09,1,1.08,0,.12,P.rubber);
  m.box(-.07,.07,1.08,1.22,.01,.11,P.lamp);
  return m.geo();
}

function transportWheel(m,x,z,s) {
  const ring = (i, offset) => [x+s*offset, .5+.5*Math.cos(i*Math.PI/5), z+.5*Math.sin(i*Math.PI/5)*s];
  // One outer face with a baked rim, a dark inner face and ten tread facets.
  // No concentric cylinders or overlapping tyre/hub caps.
  const uv = point => [(32+(point[2]-z)*s*58)*128, (32+(point[1]-.5)*58)*128];
  for (let i=0; i<10; i++) {
    const a = ring(i,.15), b = ring(i+1,.15), c = ring(i+1,-.15), d = ring(i,-.15);
    m.face(P.rubber,[a,d,c,b]);
    m.face(P.wheel,[[a[0],.5,z],a,b],[4096,4096,...uv(a),...uv(b)]);
    m.face(P.rubber,[[d[0],.5,z],c,d]);
  }
}

export function rampModel(kind) {
  const m = new Sheet(), signs = new Sheet();
  const truck = kind === 'truck', { w, profile } = KINDS[kind], hw = w/2;
  const [L,H] = profile.at(-1), [foot, rise] = profile[1];
  // A single quad per straight run, preserving every vertex of the collision profile.
  for (let i=1; i<profile.length; i++) {
    const [a,h0] = profile[i-1], [b,h1] = profile[i];
    const [x,y,width,h] = P.ramp;
    m.face(i>1 ? P.deck : [x,y,width*(b-a)/10,h], [[-hw,h0,a],[-hw,h1,b],[hw,h1,b],[hw,h0,a]]);
    for (const sx of [hw,-hw]) {
      m.face(truck ? P.steel : P.yellow, [[sx,h0,a],[sx,h1,b],[sx,h1+.12,b],[sx,h0+.12,a]]);
    }
  }
  for (const s of [-1,1]) {
    const x = hw*s;
    m.face(P.plate,[[x,0,0],[x,0,foot],[x,rise,foot]]);
    if (truck) {
      // Cut the skirt on the diagonal, keeping the belt and hinges level.
      const [u,v,width,height] = P.skirt, y0 = 512-v-height;
      m.face(P.skirt,[[x,.62,foot],[x,.62,L],[x,H,L],[x,rise,foot]],
        [u,y0,u+width,y0,u+width,y0+height,u,y0+height*(rise-.62)/(H-.62)].map(t => t*128));
      const at = z => rise + (H-rise)*(z-foot)/(L-foot);
      for (let z=6.6; z<L-.2; z+=2.2) {
        const h = at(z);
        m.face(P.steel,[[x,h,z-.045],[x,h,z+.045],[x,h+.95,z+.045],[x,h+.95,z-.045]]);
        m.face(P.steel,[[x-.035,h,z],[x+.035,h,z],[x+.035,h+.95,z],[x-.035,h+.95,z]]);
      }
      for (const dy of [.45,.9]) {
        const y0 = at(6.6)+dy, y1 = at(15.4)+dy;
        m.face(P.steel,[[x+s*.04,y0,6.6],[x+s*.04,y1,15.4],[x+s*.04,y1+.07,15.4],[x+s*.04,y0+.07,6.6]]);
      }
      m.box(x-s*.1,x+s*.4,1.04,1.1,8.9,13.1,P.rubber);
      m.box(x-s*.5-.05,x-s*.5+.05,0,.9,6.6,6.7,P.steel);
      for (const z of [9.6,11,12.4]) transportWheel(m,x+s*.04,z,s);
    } else {
      // Standing ribs stop short of the deck. A painted stripe replaces the
      // coplanar warning panels and the lip stays clear of the top face.
      for (let r=1.2; r<L; r+=2.2) m.box(x,x+s*.1,.12,H*r/L-.12,r-.07,r+.07,P.steel);
      m.box(x,x+s*.12,0,.14,0,L,P.rubber);
    }
  }
  if (truck) {
    m.box(-hw+.35,hw-.35,.62,1,6,L-.4,P.rubber);
    m.face(P.tail,[[-hw,.62,L],[hw,.62,L],[hw,H,L],[-hw,H,L]]);
  } else {
    m.face(P.plate,[[-hw,0,L],[hw,0,L],[hw,H,L],[-hw,H,L]]);
    m.face(P.hazard,[[-hw,H-.5,L+.015],[hw,H-.5,L+.015],[hw,H-.2,L+.015],[-hw,H-.2,L+.015]]);
    for (const x of [-hw+.35,hw-.35]) m.box(x-.15,x+.15,.3,H-.5,L,L+.05,P.steel);
  }
  m.box(-hw,hw,H-.14,H,L,L+.04,P.rubber);

  const start = -ZONE_BEFORE, end = L + ZONE_AFTER, kerb = -(hw+.45);
  // Capped stakes in the original positions: crossed strips share a painted cap.
  for (let z=start; z<=end; z+=2) {
    m.face(P.post,[[kerb-.03,0,z],[kerb+.03,0,z],[kerb+.03,1.5,z],[kerb-.03,1.5,z]]);
    m.face(P.post,[[kerb,0,z],[kerb,0,z+.06],[kerb,1.5,z+.06],[kerb,1.5,z]]);
  }
  for (const [name,z] of [[P.notice,start+3.4],[P.hand,start+4.5]]) {
    const x = kerb+.035;
    signs.face(name,[[x,.425,z+.275],[x,.425,z-.275],[x,1.275,z-.275],[x,1.275,z+.275]]);
  }
  const bag = (x,z) => {
    const a=[x-.21,0,z-.125], b=[x+.21,0,z-.125], c=[x+.21,0,z+.125], d=[x-.21,0,z+.125];
    const e=[x-.15,.13,z-.08], f=[x+.16,.135,z-.08], g=[x+.16,.11,z+.08], h=[x-.16,.1,z+.08];
    for (const q of [[b,a,e,f],[a,d,h,e],[d,c,g,h],[c,b,f,g],[h,g,f,e]]) m.face(P.bag,q);
  };
  const x = hw+1.3, z = start-.5;
  for (const s of [-1,1]) {
    const a = x+s*.52, b = x+s*.3;
    m.face(P.steel,[[a-.025,0,z],[a+.025,0,z],[b+.025,.78,z],[b-.025,.78,z]]);
    m.face(P.steel,[[a,0,z-.025],[a,0,z+.025],[b,.78,z+.025],[b,.78,z-.025]]);
    bag(x+s*.4,z-.02);
  }
  m.box(x-.31,x+.31,.7,.76,z-.025,z+.03);
  m.box(x-.5,x+.5,.02,.05,z-.02,z+.02);
  const bx = hw+3.3, bz = start-2.6;
  m.box(bx-.025,bx+.025,0,.8,bz-.025,bz+.025);
  m.box(bx-.35,bx+.35,0,.04,bz-.03,bz+.03);
  m.box(bx-.03,bx+.03,0,.04,bz-.3,bz+.3);
  bag(bx-.3,bz-.15); bag(hw+.75,end+.3); bag(hw+.75,end+.45);
  for (const [paint,cx,cy,cz,r] of [[P.lavori,x,1.2,z-.04,.525],[P.arrow,bx,1,bz-.04,.4]]) {
    signs.face(paint,[[cx+r,cy-r,cz],[cx-r,cy-r,cz],[cx-r,cy+r,cz],[cx+r,cy+r,cz]]);
  }
  const g = m.geo(), net = new THREE.PlaneGeometry((end-start),1.22).rotateY(-Math.PI/2);
  net.translate(kerb,.69,(start+end)/2);
  const uv = net.attributes.uv;
  for (let i=0; i<uv.count; i++) uv.setXY(i,uv.getX(i)*(end-start)/.3,uv.getY(i)*1.22/.3);
  g.userData.net = net;
  g.userData.signs = signs.geo();
  return g;
}
