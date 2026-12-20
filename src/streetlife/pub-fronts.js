// Drawn fronts of the pubs (src/streetlife/pubs.js places them on the real facade). Everything is procedural: a canvas texture for the wall of the ground floor and
// for each sign, a handful of vertex-coloured solids (frames, lanterns, air-conditioners, bins) merged into one mesh, additive glow sprites. About 6 draw
// calls and 1 to 3 MB of texture per venue, and a venue is only visible within a few hundred metres (src/streetlife/pubs.js hides the rest).
//
// Frame of a front: origin on the wall at the pavement under the door, +x to the right as seen from the street, +y up, +z out into the street.
//   buildFront(kind) -> { group, update(night 0..1, open bool, t seconds), dispose() }
//   buildFrontIter(kind) is the same as a generator that yields after each painted canvas, so that src/streetlife/pubs.js can build a front a few milliseconds a frame (docs/PERF.md, pub fronts)
//   The canvases share one random stream (rnd): they are painted in the order of the code, and a front is built whole before the next one starts, so the picture does not depend on the slicing.
// The photos these are drawn from are listed in docs/pubs.md (reference only, nothing is copied from them).
import { breakable, edge, detach } from '../walls/breakables.js';
import { SHARE } from '../core/mat-share.js';
import * as THREE from 'three';

const TAU = Math.PI * 2;
const hex = h => new THREE.Color(h);
let paintSeed = 12345;
const rnd = () => (paintSeed = (Math.imul(paintSeed, 1664525) + 1013904223) >>> 0) / 4294967296;

function* P(paint) { const t = paint(); yield; return t; }   // one step of a front's build: a canvas painted, then the frame is given back
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texOf(c, aniso = 4) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; }
function speck(g, w, h, n, a, dark = '#000', light = '#fff', from = 0, to = n) {
  for (let i = from; i < to; i++) { g.fillStyle = (i & 1 ? dark : light); g.globalAlpha = a * (0.4 + rnd() * 0.6); g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  g.globalAlpha = 1;
}

function* speckIter(g, w, h, n, a, dark, light) { for (let i = 0; i < n; i += 1500) { speck(g, w, h, n, a, dark, light, i, Math.min(n, i + 1500)); yield; } }   // the same specks in pieces of 1500, a step each

let glowTex = null;
// Backlit shelves painted into the existing room map, never separate meshes.
function shelves(g,x,y,w,h,rows,cols) {
  const dx=w/cols, dy=h/rows, colors=['#976427','#476052','#a03e28','#674031','#617968'];
  g.save();
  for(let r=0;r<rows;r++){
    const base=y+(r+1)*dy;
    const light=g.createLinearGradient(0,base-dy,0,base);
    light.addColorStop(0,'#281412');
    light.addColorStop(.83,'#ffac58');
    light.addColorStop(1,'#714229');
    g.fillStyle=light; g.fillRect(x,base-dy,w,dy);
    for(let i=0;i<cols;i++){
      const n=i*13+r*7, b=dx*(.5+.06*(n%4)), a=x+(i+.5)*dx-b/2, t=dy*(.62+.04*(n%6));
      g.fillStyle=colors[n%5]; g.fillRect(a,base-t*.7,b,t*.7); g.fillRect(a+b*.31,base-t,b*.38,t);
      g.fillStyle=n%3?'#efd496':'#b13723'; g.fillRect(a,base-t*.52,b,t*.29);
      g.fillStyle='rgba(255,245,207,.6)'; g.fillRect(a+b*.12,base-t*.66,b*.15,t*.55);
    }
    g.fillStyle='#341f18'; g.fillRect(x,base-dy*.09,w,dy*.09);
  }
  g.restore();
}

function glowTexture() {
  if (glowTex) return glowTex;
  const [c, g] = canvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; return glowTex;
}

// Retain indexed corners of each primitive and omit UVs on the
// untextured solids. The painted signs and their glow maps stay separate.
function joinSolids(parts) {
  let vertices = 0, indices = 0;
  for (const {g} of parts) {
    vertices += g.attributes.position.count;
    indices += (g.index || g.attributes.position).count;
  }
  const position = new Float32Array(vertices*3), normal = new Int8Array(vertices*3);
  const color = new Uint16Array(vertices*3);
  const index = vertices < 65535 ? new Uint16Array(indices) : new Uint32Array(indices);
  let offset = 0, cursor = 0;
  for (const {g, color:c, fixture} of parts) {
    if (fixture) {
      if (!fixture.range) fixture.range = {start:offset,count:0,linear:true};
      fixture.range.count += g.attributes.position.count;
    }
    const p = g.attributes.position, n = g.attributes.normal;
    position.set(p.array,offset*3);
    for (let i=0; i<p.count; i++) {
      const k = (offset+i)*3;
      normal[k] = Math.round(n.getX(i)*127);
      normal[k+1] = Math.round(n.getY(i)*127);
      normal[k+2] = Math.round(n.getZ(i)*127);
      const scale = 65535 * (n.getY(i)<-.5 ? .77 : 1);
      color[k] = Math.round(c.r*scale);
      color[k+1] = Math.round(c.g*scale);
      color[k+2] = Math.round(c.b*scale);
    }
    for (let i=0; i<(g.index || p).count; i++) index[cursor++] = offset + (g.index ? g.index.getX(i) : i);
    offset += p.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(new THREE.BufferAttribute(index,1));
  geo.setAttribute('position',new THREE.BufferAttribute(position,3));
  geo.setAttribute('normal',new THREE.BufferAttribute(normal,3,true));
  geo.setAttribute('color',new THREE.BufferAttribute(color,3,true));
  return geo;
}

// Collects the pieces of one front
class Front {
  constructor() {
    this.furniture = [];
    this.group = new THREE.Group(); this.parts = []; this.owned = []; this.lights = []; this.signs = []; this.pools = []; this.hooks = [];
    this.solidMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }); this.owned.push(this.solidMat);
  }
  // solids: x, z centre, y bottom
  box(x, y, z, w, h, d, color) { return this.push(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), color); }
  cyl(x, y, z, r, h, color, seg = 10, r2 = r) { return this.push(new THREE.CylinderGeometry(r2, r, h, seg).translate(x, y + h / 2, z), color); }
  push(g, color) {
    this.parts.push({g, color:hex(color)});
    return this;
  }
  // a textured rectangle on the wall: y bottom, z the plane's depth. kind 'wall' is lit by the sun and the lamps, 'lit' is a shop interior that glows
  quad(tex, x, y, z, w, h, o = {}) {
    const mat = o.basic ? new THREE.MeshBasicMaterial({ map: tex, transparent: !!o.alpha, toneMapped: false })
      : new THREE.MeshStandardMaterial({ map: tex, roughness: o.rough ?? 0.9, transparent: !!o.alpha, emissive: o.glow ? '#ffffff' : '#000000', emissiveMap: o.glow ? tex : null, emissiveIntensity: 0 });
    if (o.offset) { mat.polygonOffset = true; mat.polygonOffsetFactor = -o.offset; mat.polygonOffsetUnits = -o.offset; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y + h / 2, z); if (o.ry) m.rotation.y = o.ry;
    this.group.add(m); this.owned.push(mat, tex, m.geometry);
    if (o.glow) this.signs.push({ mat, k: o.glow }); if (o.name) this[o.name] = m;
    return m;
  }
  // a soft light: sprite on the wall (lantern halo) with a night-dependent opacity
  light(x, y, z, size, color, k = 1) {
    const mat = new THREE.SpriteMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false });
    const s = new THREE.Sprite(mat); s.scale.set(size, size, 1); s.position.set(x, y, z); this.group.add(s); this.owned.push(mat);
    this.lights.push({ mat, k, o: s }); return s;
  }
  // warm pool of light on the pavement in front of the door
  pool(x, z, r, color, k = 0.5) {
    const mat = new THREE.MeshBasicMaterial({ map: glowTexture(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2).rotateX(-Math.PI / 2), mat); m.position.set(x, 0.05, z); m.renderOrder = 2; this.group.add(m); this.owned.push(mat, m.geometry);
    this.pools.push({ mat, k, o: m }); return m;
  }
  // street furniture (rotated about y by ry)
  place(g, x, y, z, ry, color) { if (ry) g.rotateY(ry); return this.push(g.translate(x, y, z), color); }
  chair(x, z, ry, color = '#1c1c1e') {
    const first = this.parts.length;
    const c = Math.cos(ry), s = Math.sin(ry), W = (a, b) => [x + a * c + b * s, z - a * s + b * c];   // local (a right, b forward) -> world
    const frame = color === '#1c1c1e' ? '#343436' : color;
    const folding = color === '#b82a2a' || color === '#2a52b8' || color === '#6a4a30';
    // Splayed frame, open back and separate slats. The red and blue
    // Lizard chairs have scissor legs, the moulded chairs a broad top.
    const tube = (a, bottom, top, b0, b1) => {
      const [lx,lz] = W(a,(b0+b1)*.5);
      const leg = new THREE.CylinderGeometry(.015,.018,Math.hypot(top-bottom,b1-b0),4,1,true);
      leg.rotateX(Math.atan2(b1-b0,top-bottom));
      this.place(leg,lx,(bottom+top)*.5,lz,ry,frame);
    };
    for (const side of [-1,1]) {
      const a = side * .18;
      tube(a,0,.445,folding ? .2 : -.19,-.155);
      tube(a,0,.445,folding ? -.2 : .19,.155);
      tube(a,.44,.89,-.155,-.216);
    }
    this.place(new THREE.BoxGeometry(.425,.035,.404),x,.45,z,ry,color);
    for (const y of [.68,.832]) {
      const [bx,bz] = W(0,-.155-(y-.44)*.136);
      const plank = new THREE.BoxGeometry(.425,folding ? .085 : .115,.025).rotateX(-.136);
      this.place(plank,bx,y,bz,ry,color);
    }
    this.fixture(first,'chair',x,z,.2,.9);
    return this;
  }
  table(x, z, r = 0.38, h = 0.74, color = '#2a2420', top = '#cfc8b8') {
    const first = this.parts.length;
    this.push(new THREE.CylinderGeometry(.026,.04,h,6,1,true).translate(x,h/2,z),color);
    this.cyl(x,h,z,r,.035,top,12);
    this.cyl(x,0,z,.22,.045,color,8,.145);
    // Thin rolled edge below the tabletop.
    this.push(new THREE.CylinderGeometry(r*.998,r*.97,.025,10,1,true).translate(x,h-.012,z),color);
    this.fixture(first,'table',x,z,r,h+.04);
    return this;
  }
  parasol(x, z, color = '#e8dfc6', r = 1.5, y = 2.3) {
    const first = this.parts.length;
    const side = r * 1.52, trim = '#b1a182';
    this.cyl(x,0,z,.032,y+.45,'#51483e',6);
    this.push(new THREE.ConeGeometry(side/Math.SQRT2,.45,4).rotateY(Math.PI/4).translate(x,y+.225,z),color);
    for (let i=0;i<4;i++) {
      const angle = i * Math.PI/2;
      const flap = new THREE.PlaneGeometry(side,.145).rotateY(angle);
      this.push(flap.translate(x+Math.sin(angle)*side/2,y-.072,z+Math.cos(angle)*side/2),color);
      const hem = new THREE.PlaneGeometry(side,.022).rotateY(angle);
      this.push(hem.translate(x+Math.sin(angle)*side/2,y-.155,z+Math.cos(angle)*side/2),trim);
    }
    this.cyl(x,y+.42,z,.042,.095,'#72593d',5);
    this.fixture(first,'parasol',x,z,.1,y+.52);
    return this;
  }
  sphere(x, y, z, r, color) { return this.push(new THREE.SphereGeometry(r, 14, 10).translate(x, y + r, z), color); }
  fixture(first,kind,x,z,r,height) {
    const f = breakable(kind,0,1.3);
    Object.assign(f,{x,z,r,height});
    this.furniture.push(f);
    for(let i=first;i<this.parts.length;i++) this.parts[i].fixture=f;
  }
  // The mesh stays in facade-local space. Only collision edges are world-space.
  showFurniture(grid,visible) {
    this.hideFurniture();
    if(!grid || !visible)return;
    this.grid=grid;
    const {position,rotation}=this.group, c=Math.cos(rotation.y), s=Math.sin(rotation.y);
    for(const f of this.furniture){
      if(f.gone)continue;
      f.localYaw=rotation.y;
      f.worldX=position.x; f.worldY=position.y; f.worldZ=position.z;
      const x=position.x+c*f.x+s*f.z, z=position.z-s*f.x+c*f.z;
      const line=edge(f,x-c*f.r,z+s*f.r,x+c*f.r,z-s*f.r,position.y+f.height);
      grid.addSeg(line,...line);
    }
  }
  hideFurniture() {
    if(!this.grid)return;
    for(const f of this.furniture){
      for(const line of f.edges)this.grid.removeSeg(line);
      f.edges.length=0;
    }
    this.grid=null;
  }
  finish() {
    if (this.parts.length) { const g = joinSolids(this.parts);
      for(const f of this.furniture){
        f.range.geometry=g;
        f.ranges.push(f.range);
      }
      this.parts.length = 0; const m = new THREE.Mesh(g, this.solidMat); m.castShadow = false; this.group.add(m); this.owned.push(g); }
    return this;
  }
  update(night, open, t) {
    for (const s of this.signs) { s.mat.emissiveIntensity = s.k * night; }
    // an additive draw at opacity 0 adds nothing, so it is left out: by day every light and pool of a front was a draw and a material run for no pixel (?mats=off draws them as before)
    for (const l of this.lights) { l.mat.opacity = Math.min(1, l.k * night * (0.92 + 0.08 * Math.sin(t * 11 + l.k * 7))); if (SHARE) l.o.visible = l.mat.opacity > 0; }
    for (const p of this.pools) { p.mat.opacity = p.k * night; if (SHARE) p.o.visible = p.mat.opacity > 0; }
    for (const h of this.hooks) h(night, open, t);
  }
  trimAfterUpload() {
    // Only private wall and sign canvases. The small halo is shared by
    // multiple venues and needs to survive individual fronts streaming out.
    for (const o of this.owned) if (o.isCanvasTexture) o.onUpdate = trimCanvas;
  }
  dispose() {
    this.hideFurniture();
    for(const f of this.furniture)detach(f);
    for (const o of this.owned) {
      if (o.isCanvasTexture && o.onUpdate === trimCanvas) {
        o.onUpdate = null;
        o.image.width = o.image.height = 0;
      }
      o.dispose?.();
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------- Krust
// Via Dante 19: a plain late-19th-century ground floor, cream stucco with rustication over a base of grey rough-cut stone, a band of green and cream tiles
// above, one recessed doorway in a dusty pink frame with a dark green roller shutter and a small square sign over it, two black lanterns, two air
// conditioners and two green wheelie bins. By day the shutter is down and the place looks shut; at night it is up on a dark doorway with an amber floor.
function krustSign() {
  const [c, g] = canvas(512, 512); g.scale(2, 2);   // drawn on a 256 grid, 1.8 m on the wall
  g.fillStyle = '#ededed'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#3a3a3a'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 246);
  g.strokeStyle = '#a9a9a9'; g.lineWidth = 2; g.strokeRect(14, 14, 228, 228);
  // The spiral sun has a long painted tail running over the lettering.
  g.save();g.translate(104,89);g.fillStyle='#781e21';
  for(let i=0;i<10;i++){
    g.rotate(TAU/10);g.beginPath();g.moveTo(-10,-44);g.lineTo(10,-44);g.lineTo(5,-65);g.lineTo(-8,-65);g.fill();
  }
  g.beginPath();g.arc(0,0,49,0,TAU);g.fill();
  g.lineCap='round';g.lineJoin='round';g.strokeStyle='#ededed';g.lineWidth=8;
  g.beginPath();g.moveTo(3,7);g.bezierCurveTo(-19,18,-32,-14,-8,-23);g.bezierCurveTo(22,-36,37,3,23,28);g.stroke();
  g.strokeStyle='#781e21';g.lineWidth=12;g.beginPath();g.moveTo(34,8);g.lineTo(120,18);g.stroke();
  g.restore();
  g.strokeStyle='#281619';g.lineWidth=10;g.lineCap='round';g.lineJoin='round';
  function stroke(...points){g.beginPath();for(let i=0;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);g.stroke()}
  stroke(40,115,31,208);stroke(78,128,38,172,65,211);
  stroke(79,212,88,155);stroke(79,156,110,151,116,161,88,183,111,206);
  stroke(130,159,125,198,136,204,152,190,157,157);
  stroke(199,153,171,158,166,175,189,185,182,203,159,206);
  stroke(141,136,232,129);stroke(213,132,208,207);
  speck(g, 256, 256, 500, 0.35, '#555', '#fff');
  return texOf(c, 8);
}
function* krustWall() {
  const PX = 100, W = 6.6, H = 5.7, [c, g] = canvas(W * PX, H * PX), y = m => (H - m) * PX, x = m => (m + W / 2) * PX;
  g.fillStyle = '#e4d5b8'; g.fillRect(0, 0, W * PX, H * PX); yield* speckIter(g, W * PX, H * PX, 5000, 0.12, '#8a7a5c', '#fff4dc');
  // rustication of the ground floor: courses every 45 cm, a shadow line under each
  for (let m = 0.8; m < 3.7; m += 0.45) { g.fillStyle = 'rgba(120,100,70,.28)'; g.fillRect(0, y(m) - 1, W * PX, 3); g.fillStyle = 'rgba(255,248,230,.25)'; g.fillRect(0, y(m) + 2, W * PX, 2); }
  // grey rough-cut base course, 80 cm, either side of the pink frame
  for (const [a, b] of [[-W / 2, -1.62], [1.62, W / 2]]) {
    g.fillStyle = '#8c877f'; g.fillRect(x(a), y(0.8), (b - a) * PX, 0.8 * PX);
    let row = 0; for (let m = 0; m < 0.8; m += 0.4, row++) { for (let u = a - (row ? 0.45 : 0); u < b; u += 0.9) { g.strokeStyle = '#5f5a54'; g.lineWidth = 2; g.strokeRect(x(u) + 1, y(m + 0.4) + 1, 0.9 * PX - 2, 0.4 * PX - 2); } }
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = i & 1 ? 'rgba(60,56,50,.35)' : 'rgba(200,196,188,.3)'; const u = rnd() < 0.5 ? rnd() * (W / 2 - 1.62) : W / 2 + 1.62 + rnd() * (W / 2 - 1.62); g.fillRect(u * PX, y(rnd() * 0.8), 2, 2); }
  // the frieze of green and cream tiles over the first storey line
  g.fillStyle = '#d9ceb0'; g.fillRect(0, y(5.45), W * PX, 0.36 * PX);   // the frieze sits above the big sign, level with the top of the frame
  for (let u = 0; u < W * PX; u += 24) { g.fillStyle = '#3f7a5a'; g.fillRect(u + 3, y(5.41), 18, 0.28 * PX); g.fillStyle = '#e9e2c6'; g.beginPath(); g.moveTo(u + 12, y(5.35)); g.lineTo(u + 18, y(5.27)); g.lineTo(u + 12, y(5.19)); g.lineTo(u + 6, y(5.27)); g.closePath(); g.fill(); }
  // inside of the frame: lighter stucco
  g.fillStyle = '#ecdfc6'; g.fillRect(x(-1.32), y(4.9), 2.64 * PX, 4.9 * PX);
  return texOf(c);
}
function krustShutter() {
  const [c, g] = canvas(220, 280);
  g.fillStyle = '#2f4a38'; g.fillRect(0, 0, 220, 280);
  for (let m = 0; m < 280; m += 7) { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, m + 4, 220, 3); g.fillStyle = 'rgba(190,230,200,.12)'; g.fillRect(0, m, 220, 1.5); }
  g.fillStyle = '#1a2a20'; g.fillRect(0, 268, 220, 12); g.fillStyle = '#9a9a92'; g.fillRect(100, 250, 20, 6);
  speck(g, 220, 280, 600, 0.25, '#000', '#9ab8a0');
  return texOf(c);
}
// A small version of the room shares a draw with the two swung leaves.
// The atlas contains individual surfaces. Perspective comes from the mesh.
function krustDoorway() {
  const [c, g] = canvas(512, 512);
  function rect(color,x,y,w,h) {
    g.fillStyle=color;
    g.fillRect(x,y,w,h);
  }
  rect('#311419',0,0,512,512);
  for (const y of [0,128]) {
    rect('#721919',0,y,384,128);
    shelves(g, 4, y+11, 376, 78, 3, 27);
    for (let i=0; i<6; i++) {
      rect('#301515',i*64,y,5,128);
      rect('#ffa752',i*64,y+8,64,2);
      rect('#3e1914',i*64,y+89,64,39);
      rect('#592521',i*64+2,y+93,60,31);
    }
  }
  // Back wall and the bathroom directly down the aisle.
  rect('#781e24',0,256,192,128);
  rect('#29131a',73,296,46,88);
  rect('#512b22',77,300,38,84);
  rect('#ffda89',83,312,26,13);
  rect('#e99a44',107,342,6,2);
  g.font='bold 10px sans-serif'; g.fillStyle='#361614'; g.fillText('WC',88,322);
  for (const x of [15,129]) {
    rect('#291318',x,289,47,57);
    rect('#b44229',x+3,292,41,51);
    g.font='bold 10px sans-serif'; g.fillStyle='#ffe290'; g.fillText('KRUST',x+5,313);
    rect('#331720',x+6,322,35,12);
  }
  // Counter, ceiling and lights.
  rect('#44181a',192,256,192,64);
  for(let i=0;i<8;i++) rect('#813d22',194+i*24,268,20,43);
  rect('#ffbf5c',192,262,192,3);
  rect('#1a1015',192,320,192,64);
  for(let i=0;i<4;i++) rect('#5f3225',193+i*48,320,5,64);
  rect('#ffe3a2',352,338,24,24);
  rect('#a72429',352,366,24,16);
  rect('#c7b194',320,366,24,16);
  // A strip of concert prints on the left, between the wood and the bottles.
  for (let i=0; i<10; i++) {
    const x=11+i*36;
    rect('#cd9e66',x,92,24,17);
    rect(i%2?'#37191b':'#562732',x+1,93,22,15);
    rect('#ac5837',x+4,96,6,10);
    rect('#d5aa75',x+12,96,7,2);
  }
  for(let y=0;y<8;y++) for(let x=0;x<12;x++){
    const light=.52+.45*Math.sin((y+.5)*Math.PI/8)+.1*((x+y)%2);
    rect('rgb('+[169,91,50].map(k=>Math.round(k*light))+')',x*32,384+y*16,31,15);
  }
  g.translate(384,0); g.scale(128/100,512/280); g.translate(-220,0);
  // The last 100 pixels hold the dark frames, reflections and gig stickers.
  g.fillStyle = '#211819'; g.fillRect(220, 0, 100, 280);
  for (const y of [9, 152]) {
    g.fillStyle = '#35424a'; g.fillRect(228, y, 83, 116);
    g.fillStyle = '#202633'; g.fillRect(228, y + 8, 72, 108);
    g.fillStyle = '#dd985b'; g.fillRect(231, y, 3, 114);
  }
  for (let i=0; i<20; i++) {
    g.fillStyle = ['#dfc697','#932725','#a7a692'][i%3];
    g.fillRect(233 + (i*13)%62, 14 + (i*27)%98, 8+i%6, 7);
  }
  g.fillStyle = '#ffc56f'; g.fillRect(298, 126, 6, 45);
  return texOf(c);
}

function swingKrustDoors(door) {
  const positions = [], uv = [], indices = [];
  // Origin at the threshold. Positive depth runs into the building.
  function quad(a,b,c,d, x,y,w,h) {
    const i=positions.length/3;
    for(const [u,v,z] of [a,b,c,d]) positions.push(u,v-1.4,-z);
    for(const [u,v] of [[x,y+h],[x+w,y+h],[x+w,y],[x,y]]) uv.push(u/512,1-v/512);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  const wall=(x,z,u,v,b,t,...tile)=>quad([x,b,z],[u,b,v],[u,t,v],[x,t,z],...tile);
  const plane=(x,z,u,v,h,...tile)=>quad([x,h,z],[u,h,z],[u,h,v],[x,h,v],...tile);
  wall(-1.1,0,-1.39,-1.02,0,2.8,386,0,125,512);
  wall(1.39,-1.02,1.1,0,0,2.8,511,0,-125,512);
  wall(-2.4,7,2.4,7,0,3.5,2,258,188,124);
  wall(-2.4,0,-2.4,7,0,3.5,2,2,380,124);
  wall(2.4,7,2.4,0,0,3.5,2,130,380,124);
  plane(-2.4,0,2.4,7,0,2,386,380,124);
  plane(-2.4,0,2.4,7,3.5,194,322,142,60);
  wall(.95,1.55,.95,6.5,0,1.12,194,258,188,60);
  wall(.95,1.55,1.95,1.55,0,1.12,194,258,45,60);
  plane(.91,1.51,2,6.54,1.12,200,325,38,52);
  // Stool seats, stems and draught taps on the near edge of the counter.
  for (const z of [2.24,4.68,5.75]) {
    wall(.46,z,.56,z,0,.7,200,325,8,8);
    wall(.28,z-.22,.74,z-.22,.7,.8,356,369,12,9);
    wall(.28,z-.22,.28,z+.22,.7,.8,356,369,12,9);
    plane(.28,z-.22,.74,z+.22,.8,356,369,12,9);
    plane(.3,z-.21,.72,z+.21,.01,200,325,8,8);
  }
  for (const z of [3.26,3.53,3.8]) {
    wall(1.09,z,1.09,z+.09,1.12,1.55,324,370,10,6);
    wall(.94,z,1.14,z,1.46,1.53,324,370,10,6);
    wall(1.02,z-.05,1.02,z+.15,1.5,1.7,356,369,10,8);
  }
  for (const x of [-1.28,1.28]) for (const z of [1.6,3.9,6.2]) {
    wall(x-.025,z,x+.025,z,2.64,3.5,200,325,10,8);
    wall(x-.2,z,x+.2,z,2.52,2.7,200,325,10,8);
    wall(x-.11,z,x+.11,z,2.36,2.52,357,343,14,14);
    plane(x-.13,z-.13,x+.13,z+.13,2.36,357,343,14,14);
  }
  const g = door.geometry;
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  door.material.side = THREE.DoubleSide;
  // The streamed building still has a wall behind the threshold. Keep true
  // perspective (including w for UV interpolation), but compress depth into
  // the 7 cm reveal in front of that wall. Clip at the actual door jambs.
  door.material.customProgramCacheKey = () => 'krust-portal-v1';
  door.material.onBeforeCompile = shader => {
    const varying = 'varying vec3 vAperture;\n';
    shader.vertexShader = varying + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
      vAperture = vec3(0., 0., 1.);
      if (uv.x < .75) {
        vec3 eye = inverse(modelViewMatrix)[3].xyz;
        float distanceToPlane = max(.01, eye.z);
        vAperture = vec3(eye.z * position.xy - position.z * eye.xy, eye.z - position.z);
        // w at the threshold = clip.w * eye.z / (eye.z - position.z).
        float ratio = (distanceToPlane - position.z) / (distanceToPlane - .006 * position.z);
        gl_Position.z = -projectionMatrix[2].z * gl_Position.w + projectionMatrix[3].z * ratio;
        if (eye.z <= .01) vAperture.z = -1.;
      }
    `);
    shader.fragmentShader = varying + shader.fragmentShader.replace('#include <map_fragment>', `
      if (any(greaterThan(abs(vAperture.xy), vec2(1.1,1.4)*vAperture.z))) discard;
      #include <map_fragment>
    `);
  };
}

function* buildKrust() {
  const F = new Front();
  const wall = yield* krustWall();
  F.quad(wall, 0, 0, 0.03, 6.6, 5.7, { offset: 2, glow: 0.22 });
  // the dusty pink frame (3D, 8 cm proud) round the doorway and the little lip under the sign
  const PK = '#bc9374', fw = 0.3;
  F.box(-1.45, 0, 0.07, fw, 5.1, 0.1, PK); F.box(1.45, 0, 0.07, fw, 5.1, 0.1, PK); F.box(0, 4.85, 0.07, 3.2, fw, 0.1, PK);   // the frame is tall: the sign is 1.9 m, readable from across the street
  F.box(0, 2.82, 0.06, 2.35, 0.1, 0.08, '#b98a90');                              // lintel of the shutter box
  // shutter and, at night, the doorway behind it
  const door = F.quad(yield* P(krustDoorway), 0, 0, 0.1, 2.2, 2.8, { basic: true, name: 'doorway' }), shut = F.quad(yield* P(krustShutter), 0, 0, 0.13, 2.2, 2.8, { offset: 1, name: 'shutter' });
  swingKrustDoors(door);
  F.box(-1.12, 0, 0.14, 0.06, 2.8, 0.1, '#243a2c'); F.box(1.12, 0, 0.14, 0.06, 2.8, 0.1, '#243a2c');
  // Keep the frame visible on all sides of the plate.
  F.box(0, 3.18, 0.1, 1.48, 1.48, 0.05, '#c9c9c9');
  F.quad(yield* P(krustSign), 0, 3.27, 0.14, 1.3, 1.3, { glow: 0.28, offset: 1 });
  // lanterns
  for (const sx of [-1, 1]) {
    const lx = sx * 2.05;
    F.box(lx,2.22,.16,.1,.54,.16,'#171717');
    F.box(lx,2.28,.29,.3,.38,.27,'#ffedb1');
    for(const dx of [-.15,.15])F.box(lx+dx,2.28,.42,.042,.4,.042,'#171116');
    for(const [y,w] of [[2.23,.34],[2.64,.46],[2.70,.30],[2.76,.12]])
      F.box(lx,y,.29,w,.065,w,'#181216');
    F.light(lx, 2.45, 0.42, 1.9, '#ffb15a', 0.9);
  }
  // A fan grille is flush with the street-facing side of each condenser.
  for (const sx of [-1, 1]) {
    const ax = sx * 2.55;
    F.box(ax, 3.55, .2, .95, .55, .3, '#e8e8e4');
    F.push(new THREE.CircleGeometry(.2, 10).translate(ax - sx*.1, 3.82, .355), '#34363a');
    F.push(new THREE.PlaneGeometry(.21, .05).translate(ax + sx*.3, 3.93, .355), '#707372');
  }
  // Backless wooden panche. Both trestles and the stretcher move with the seat.
  for (const x of [-2.32, 2.32]) {
    const first = F.parts.length;
    for (const dx of [-.64, .64]) F.box(x+dx,0,.55,.118,.41,.39,'#854522');
    F.box(x,.125,.55,1.43,.118,.08,'#93491f');
    for (const dz of [-.113,.113])
      F.box(x,.41,.55+dz,1.85,.076,.213,dz<0?'#ad602a':'#bf7138');
    F.fixture(first,'chair',x,.55,.89,.486);
  }
  F.pool(0, 1.5, 3.4, '#ff9a42', 0.55);
  F.hooks.push((night, open) => { door.visible = open; shut.visible = !open; });
  yield;
  return F.finish();
}


// ---------------------------------------------------------------------------------------------------------------------------------- shared paint
// a stucco wall with courses (rustication) and a stone plinth; returns the canvas context in a frame of metres (y up from the pavement)
function* wallPaint(W, H, o) {
  const PX = o.px || 100, [c, g] = canvas(W * PX, H * PX), y = m => (H - m) * PX, x = m => (m + W / 2) * PX;
  g.fillStyle = o.base; g.fillRect(0, 0, W * PX, H * PX); yield* speckIter(g, W * PX, H * PX, o.speck || 5000, 0.12, o.dark || '#6a5a40', o.light || '#fff4dc');
  if (o.courses) for (let m = o.plinth || 0.6; m < (o.top || 3.6); m += o.courses) { g.fillStyle = 'rgba(90,70,40,.28)'; g.fillRect(0, y(m) - 1, W * PX, 3); g.fillStyle = 'rgba(255,248,230,.22)'; g.fillRect(0, y(m) + 2, W * PX, 2); }
  if (o.plinth) {
    g.fillStyle = o.plinthColor || '#8c877f'; g.fillRect(0, y(o.plinth), W * PX, o.plinth * PX);
    for (let m = 0, row = 0; m < o.plinth; m += 0.4, row++) for (let u = -W / 2 - (row & 1 ? 0.45 : 0); u < W / 2; u += 0.9) { g.strokeStyle = 'rgba(40,36,30,.5)'; g.lineWidth = 2; g.strokeRect(x(u) + 1, y(m + 0.4) + 1, 0.9 * PX - 2, 0.4 * PX - 2); }
    for (let i = 0; i < 700; i++) { g.fillStyle = i & 1 ? 'rgba(50,46,40,.3)' : 'rgba(210,206,198,.28)'; g.fillRect(rnd() * W * PX, y(rnd() * o.plinth), 2, 2); }
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y(o.plinth), W * PX, 3);
  }
  return { c, g, PX, W, H, x, y };
}
const rectM = (P, a, b, w, h, fill) => { P.g.fillStyle = fill; P.g.fillRect(P.x(a), P.y(b + h), w * P.PX, h * P.PX); };   // x left edge, y bottom, in metres

// ---------------------------------------------------------------------------------------------------------------------------------- Whisky & Drink, Via Carducci 38
// A 4 to 5 storey ochre palazzo with a rusticated ground floor on a grey plinth: a window with a pink neon board and a hot dog poster on the left, the entrance
// on the right with a half-round sunburst fanlight in red and white, a white lightbox with the logo, one amber lantern each side, purple uplights on the
// balconies, a terrace of cream parasols with black bistro chairs on the pavement. Photos: refs/whisky_drink_new (night, blurred).
function wdNeon() {
  const [c, g] = canvas(300, 240);
  g.fillStyle = '#160a10'; g.fillRect(0, 0, 300, 240);
  g.strokeStyle = '#2a2a2a'; g.lineWidth = 6; g.strokeRect(3, 3, 294, 234);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff5f8f'; g.shadowColor = '#ff2a6a'; g.shadowBlur = 14;
  g.font = 'italic 700 38px "Brush Script MT", "Segoe Script", cursive'; g.fillText('Whisky and Drink', 150, 52);
  g.font = 'italic 700 64px "Brush Script MT", "Segoe Script", cursive'; g.fillText('Food', 150, 125);
  g.font = 'italic 700 32px "Brush Script MT", "Segoe Script", cursive'; g.fillText('Eatery', 150, 195);
  return texOf(c, 4);
}
function wdLightbox() {
  const [c, g] = canvas(320, 140);
  g.fillStyle = '#f4f2ea'; g.fillRect(0, 0, 320, 140); g.strokeStyle = '#b8b4a8'; g.lineWidth = 6; g.strokeRect(3, 3, 314, 134);
  g.fillStyle = '#16120e'; g.fillRect(20, 20, 280, 100);
  g.fillStyle = '#f4f2ea'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 30px Georgia, "Times New Roman", serif'; g.fillText('WHISKY AND DRINK', 160, 56, 264);
  g.font = '600 14px Arial, sans-serif'; g.fillText('B I R R E R I A  /  D R I N K E R I A', 160, 92);
  return texOf(c, 4);
}
function* wdWall() {
  const P = yield* wallPaint(7.0, 4.8, { base: '#d9b25f', courses: 0.5, plinth: 0.95, top: 3.7, dark: '#6e5428' }), { g } = P;
  // window opening, left: dark, a TV and a hot dog poster; entrance, right: a red-lit bar
  rectM(P, -2.4, 1.15, 1.5, 2.0, '#1d1410'); rectM(P, -2.4, 1.15, 1.5, 0.08, '#8c877f');
  rectM(P, -1.9, 2.35, 0.55, 0.38, '#2a3a58'); rectM(P, -1.84, 2.4, 0.43, 0.28, '#a9c4ea');                                  // the TV
  rectM(P, -2.35, 1.2, 0.7, 0.95, '#efece0'); g.fillStyle = '#c0703a'; g.beginPath(); g.ellipse(P.x(-2.0), P.y(1.95), 0.26 * P.PX, 0.09 * P.PX, 0, 0, TAU); g.fill();   // the hot dog
  rectM(P, 0.1, 0, 1.7, 3.0, '#3a1612'); rectM(P, 0.3, 0.1, 1.3, 2.4, '#7a2a24'); rectM(P, 0.35, 0.9, 1.2, 0.5, '#d89a52');
  shelves(g,P.x(.35),P.y(2.38),1.2*P.PX,.94*P.PX,3,9);
  // the half-round fanlight in red and white sectors
  g.save(); g.beginPath(); g.arc(P.x(0.95), P.y(3.0), 0.85 * P.PX, Math.PI, TAU); g.closePath(); g.clip();
  for (let k = 0; k < 10; k++) { g.fillStyle = k & 1 ? '#f2eee4' : '#c5262c'; g.beginPath(); g.moveTo(P.x(0.95), P.y(3.0)); g.arc(P.x(0.95), P.y(3.0), 0.9 * P.PX, Math.PI + k * Math.PI / 10, Math.PI + (k + 1) * Math.PI / 10); g.closePath(); g.fill(); }
  g.restore(); g.strokeStyle = '#5a4a38'; g.lineWidth = 6; g.beginPath(); g.arc(P.x(0.95), P.y(3.0), 0.88 * P.PX, Math.PI, TAU); g.stroke();
  g.strokeStyle = '#5a4a38'; g.lineWidth = 6; g.strokeRect(P.x(0.1), P.y(3.0), 1.7 * P.PX, 3.0 * P.PX);
  return texOf(P.c);
}
function* buildWhisky() {
  const F = new Front(), wall = yield* wdWall();
  F.quad(wall, 0, 0, 0.03, 7.0, 4.8, { offset: 2, glow: 0.08 });
  F.box(-1.65, 0.95, 0.07, 1.7, 0.06, 0.12, '#8c877f');                                      // window sill
  F.box(0.95, 3.0, 0.12, 1.9, 0.06, 0.2, '#2a2420');                                         // a short dark canopy over the entrance
  F.quad(yield* P(wdNeon), -2.2, 2.3, 0.1, 1.05, 0.84, { glow: 0.9, offset: 1 });
  F.quad(yield* P(wdLightbox), 0.4, 3.08, 0.12, 2.3, 1.01, { glow: 0.9, offset: 1 });
  for (const lx of [-0.3, 2.2]) { F.box(lx, 2.1, 0.12, 0.08, 0.4, 0.08, '#151515'); F.box(lx, 2.2, 0.2, 0.18, 0.28, 0.18, '#151515'); F.box(lx, 2.24, 0.3, 0.12, 0.2, 0.02, '#ffcf7a'); F.light(lx, 2.35, 0.4, 1.7, '#ffb15a', 0.85); }
  // balconies above, purple uplight under each
  for (const bx of [-1.6, 1.9]) { F.box(bx, 3.9, 0.4, 1.7, 0.08, 0.8, '#1a1a1c'); F.box(bx, 3.98, 0.78, 1.7, 0.5, 0.03, '#1a1a1c'); F.light(bx, 3.8, 0.5, 2.2, '#a64cf0', 0.8); }
  // terrace on the pavement: cream parasols, round tables, black chairs
  F.parasol(-2.2, 2.1, '#ece4cc'); F.parasol(2.6, 2.4, '#ece4cc');
  for (const [tx, tz] of [[-2.2, 2.1], [-3.0, 3.4], [2.6, 2.4], [3.3, 3.6]]) { F.table(tx, tz); F.chair(tx - 0.55, tz, Math.PI / 2); F.chair(tx + 0.55, tz, -Math.PI / 2); F.chair(tx, tz + 0.55, Math.PI); yield; }
  F.pool(0.6, 1.6, 3.4, '#ffa050', 0.45);
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Taverna Azzurra
// Vucciria, Discesa dei Maccheronai 9: a pale grey-beige stone front with a long raised band of carved capitals "MAGGIORE" (the old family sign), under it in
// blue-grey "TAVERNA  TA  AZZURRA"; two bays in bright turquoise paint, a glass window of lit bottles on the left and an open doorway down two steps on the
// right; a ribbed blue awning on a dark pergola above; a cream pull-down shutter at the edge; a bench on the lane. Photos: refs/taverna_azzurra ddg_7, 8, 16, 18, 23.
function* tavWall() {
  const P = yield* wallPaint(6.6, 5.6, { base: '#b8ae9a', courses: 0, plinth: 0, speck: 7000, dark: '#5a5244', light: '#e8e0cc' }), { g } = P;
  // stone slabs
  for (let r = 0; r < 12; r++) for (let u = -3.3 - (r & 1 ? 0.5 : 0); u < 3.3; u += 1.0) { g.strokeStyle = 'rgba(70,62,50,.28)'; g.lineWidth = 2; g.strokeRect(P.x(u), P.y(0.5 * (r + 1)), 1.0 * P.PX, 0.5 * P.PX); }
  // the sign band: cream plate, MAGGIORE in big carved serif capitals, TAVERNA TA AZZURRA in blue-grey under it
  rectM(P, -3.3, 4.3, 6.6, 1.15, '#cdc4ae'); rectM(P, -3.3, 4.3, 6.6, 0.05, '#7a7260'); rectM(P, -3.3, 5.4, 6.6, 0.05, '#7a7260');
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = '700 ' + 0.52 * P.PX + 'px Georgia, "Times New Roman", serif'; g.fillStyle = 'rgba(60,56,48,.85)'; g.fillText('M A G G I O R E', P.x(0), P.y(4.95));
  g.fillStyle = '#4c6a86'; g.font = '700 ' + 0.5 * P.PX + 'px Georgia, serif'; g.fillText('TAVERNA', P.x(-1.85), P.y(4.4)); g.fillText('AZZURRA', P.x(1.85), P.y(4.4));
  g.strokeStyle = '#4c6a86'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(P.x(-0.28), P.y(4.38)); g.lineTo(P.x(0), P.y(4.62)); g.lineTo(P.x(0.28), P.y(4.38)); g.lineTo(P.x(0), P.y(4.46)); g.closePath(); g.stroke();   // TA monogram in a diamond
  g.font = '700 ' + 0.2 * P.PX + 'px Georgia, serif'; g.fillStyle = '#4c6a86'; g.fillText('TA', P.x(0), P.y(4.45));
  // left bay: the shop window, shelves of bottles lit blue
  rectM(P, -3.0, 0.7, 2.5, 3.2, '#10304a');
  for (let r = 0; r < 5; r++) { rectM(P, -2.95, 1.0 + r * 0.6, 2.4, 0.05, '#c9a064'); for (let u = 0; u < 12; u++) rectM(P, -2.9 + u * 0.2 + rnd() * 0.04, 1.05 + r * 0.6, 0.09, 0.3 + rnd() * 0.12, ['#4aa8d8', '#e0b060', '#9ad0b8', '#c0452a', '#7ab8e8'][(r + u) % 5]); }
  // the pilaster between the bays with stickers and posters
  rectM(P, -0.4, 0, 0.6, 3.9, '#c2b8a2'); for (let i = 0; i < 26; i++) rectM(P, -0.38 + rnd() * 0.5, 0.3 + rnd() * 3.4, 0.1 + rnd() * 0.12, 0.08 + rnd() * 0.18, ['#e8c840', '#d84a3a', '#f4f0e0', '#3a78c8', '#2a2a2a'][i % 5]);
  // right bay: the open doorway into the barrel room, wood and warm light
  rectM(P, 0.3, 0.0, 2.35, 3.5, '#2a160c'); rectM(P, 0.45, 0.3, 2.05, 2.7, '#5c3418');
  for (let u = 0; u < 3; u++) { rectM(P, 0.55 + u * 0.65, 0.6, 0.55, 0.75, '#7a4a22'); rectM(P, 0.55 + u * 0.65, 1.5, 0.55, 0.75, '#6a3e1c'); }
  rectM(P, 0.45, 2.7, 2.05, 0.1, '#ffe6a8'); g.fillStyle = 'rgba(255,220,150,.25)'; g.fillRect(P.x(0.5), P.y(2.7), 2.0 * P.PX, 2.4 * P.PX);
  // turquoise frames round both bays
  g.strokeStyle = '#1fa0c8'; g.lineWidth = 0.15 * P.PX; g.strokeRect(P.x(-3.0), P.y(3.9), 2.5 * P.PX, 3.2 * P.PX); g.strokeRect(P.x(0.3), P.y(3.5), 2.35 * P.PX, 3.5 * P.PX);
  // cream pull-down shutter at the right edge, door number plate
  rectM(P, 2.85, 0, 0.4, 3.2, '#ddd2b4'); for (let m = 0; m < 3.2; m += 0.08) rectM(P, 2.85, m, 0.4, 0.015, 'rgba(0,0,0,.2)');
  rectM(P, 2.7, 3.0, 0.22, 0.28, '#f0ece0'); g.fillStyle = '#3a3a3a'; g.font = '700 22px Arial'; g.textAlign = 'center'; g.fillText('9', P.x(2.81), P.y(3.08));
  return texOf(P.c);
}
function* buildTaverna() {
  const F = new Front();
  F.quad(yield* tavWall(), 0, 0, 0.03, 6.6, 5.6, { offset: 2, glow: 0.12 });
  // blue canvas awning on a dark pergola over the band
  F.box(0, 5.45, 0.02, 6.6, 0.1, 0.1, '#2c2622');
  for (let i = 0; i < 9; i++) { const ux = -3.0 + i * 0.75; F.box(ux, 5.35, 0.7, 0.07, 0.07, 1.4, '#2c2622'); }
  F.push(new THREE.BoxGeometry(6.6, 0.05, 1.5).rotateX(-0.12).translate(0, 5.3, 0.75), '#2e6fb7');
  for (let i = 0; i < 12; i++) F.box(-3.1 + i * 0.56, 5.34, 0.75, 0.03, 0.04, 1.5, '#cfe4f4');
  // steps down into the doorway, a bench against the pilaster side
  F.box(1.45, 0, 0.2, 2.2, 0.12, 0.35, '#9a9284'); F.box(-1.7, 0, 0.9, 1.6, 0.06, 0.4, '#6a4a2a'); F.box(-1.7, 0.4, 0.9, 1.6, 0.05, 0.4, '#8a6238');
  for (const bx of [-2.4, -1.0]) F.box(bx, 0, 0.9, 0.06, 0.4, 0.34, '#2a2420');
  // blue light spilling out of the window, warm from the door
  F.light(-1.75, 2.0, 0.3, 3.2, '#4aa8ff', 0.55); F.light(1.45, 1.8, 0.3, 3.0, '#ffb060', 0.7);
  for (const lx of [-3.2, 3.2]) F.light(lx, 3.6, 0.5, 2.0, '#ffd090', 0.5);
  F.pool(0, 1.7, 3.2, '#ffa860', 0.4);
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- PunkFunk
// Via Napoli 10: a pale beige rusticated front, a black box sign "PUNKFUNK / RECORD SHOP MUSIC BAR" over a double glass door in a black steel frame
// covered in gig posters, white and black bunting inside, a black banner "RECORD STORE DAY" on the left, the number 10, black spheres on the pavement,
// and a grey-railed wooden deck with dark slat tables and pink bougainvillea. Photos: refs/punkfunk ddg_10 and ddg_12.
function pfSign() {
  const [c, g] = canvas(420, 130);
  g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, 420, 130); g.strokeStyle = '#2a2a2a'; g.lineWidth = 6; g.strokeRect(3, 3, 414, 124);
  g.fillStyle = '#f2f2f0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 78px Impact, "Arial Narrow", sans-serif'; g.save(); g.scale(0.9, 1); g.fillText('PUNKFUNK', 210 / 0.9, 56); g.restore();
  g.font = '700 17px Arial, sans-serif'; g.fillText('RECORD SHOP MUSIC BAR', 210, 108);
  return texOf(c, 4);
}
function pfBanner() {
  const [c, g] = canvas(80, 360);
  g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, 80, 360); g.fillStyle = '#f2f2f0'; g.textAlign = 'center';
  g.font = '800 17px Impact, sans-serif'; g.fillText('PUNK', 40, 26); g.fillText('FUNK', 40, 44);
  g.save(); g.translate(40, 345); g.rotate(-Math.PI / 2); g.font = '900 38px Impact, sans-serif'; g.textAlign = 'left'; g.fillText('RECORD STORE DAY', 0, 12); g.restore();
  g.strokeStyle = '#f2f2f0'; g.lineWidth = 4; g.beginPath(); g.arc(40, 80, 15, 0, TAU); g.stroke(); g.beginPath(); g.arc(40, 80, 4, 0, TAU); g.stroke();
  return texOf(c, 4);
}
function pfDoor() {
  const [c, g] = canvas(256, 300), gr = g.createLinearGradient(0, 0, 0, 300);
  gr.addColorStop(0, '#0e0a0e'); gr.addColorStop(0.7, '#1c0e18'); gr.addColorStop(1, '#3a2418'); g.fillStyle = gr; g.fillRect(0, 0, 256, 300);
  for (let i = 0; i < 14; i++) { g.fillStyle = ['#d94abf', '#ffb050', '#ffe0a0'][i % 3]; g.globalAlpha = 0.7; g.beginPath(); g.arc(30 + rnd() * 196, 70 + rnd() * 120, 3 + rnd() * 3, 0, TAU); g.fill(); } g.globalAlpha = 1;
  g.fillStyle = '#c8c8c0'; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(10 + i * 28, 8); g.lineTo(34 + i * 28, 8); g.lineTo(22 + i * 28, 36); g.closePath(); g.globalAlpha = i & 1 ? 0.85 : 0.35; g.fill(); } g.globalAlpha = 1;   // bunting
  // gig posters on the glass of both leaves
  for (const [px, py] of [[8, 70], [8, 150], [196, 90], [196, 170]]) { g.fillStyle = ['#f2f0e4', '#e8d85a', '#d94abf'][(px + py) % 3]; g.fillRect(px, py, 50, 66); g.fillStyle = '#151515'; for (let r = 0; r < 5; r++) g.fillRect(px + 5, py + 8 + r * 11, 30 + rnd() * 12, 4); }
  return texOf(c);
}
function* pfWall() {
  const P = yield* wallPaint(6.4, 4.8, { base: '#d8c8a8', courses: 0.5, plinth: 0.6, top: 4.3, dark: '#7a6840', plinthColor: '#9a948a' }), { g } = P;
  rectM(P, -1.25, 0, 2.5, 3.0, '#0c0c0c');                                                   // the opening (the door quad covers it)
  g.fillStyle = '#4a60c0'; g.font = '700 30px "Brush Script MT", cursive'; g.save(); g.translate(P.x(3.0), P.y(2.6)); g.rotate(-0.4); g.fillText('~ ~', 0, 0); g.restore();   // a bit of graffiti on the right
  rectM(P, 2.3, 3.1, 0.3, 0.38, '#f0ece0'); g.fillStyle = '#222'; g.font = '700 24px Arial'; g.textAlign = 'center'; g.fillText('10', P.x(2.45), P.y(3.2));
  return texOf(P.c);
}
function* buildPunkfunk() {
  const F = new Front();
  F.quad(yield* pfWall(), 0, 0, 0.03, 6.4, 4.8, { offset: 2, glow: 0.08 });
  F.quad(yield* P(pfDoor), 0, 0, 0.1, 2.5, 3.0, { basic: true });
  // black steel frame of the doorway and the two door leaves' mullions
  F.box(-1.3, 0, 0.1, 0.12, 3.1, 0.14, '#0c0c0c'); F.box(1.3, 0, 0.1, 0.12, 3.1, 0.14, '#0c0c0c'); F.box(0, 3.0, 0.1, 2.72, 0.12, 0.14, '#0c0c0c'); F.box(0, 0, 0.1, 0.06, 3.0, 0.1, '#0c0c0c');
  // the black box sign with the white text, and the banner on the left
  F.box(0, 3.2, 0.1, 3.4, 1.18, 0.1, '#0a0a0a'); F.quad(yield* P(pfSign), 0, 3.29, 0.16, 3.2, 0.99, { glow: 0.3, offset: 1 });
  F.quad(yield* P(pfBanner), -2.05, 0.85, 0.07, 0.5, 2.3, { glow: 0.2, offset: 1 });
  // two black spheres on the pavement
  F.sphere(2.6, 0, 1.1, 0.46, '#202226'); F.sphere(-1.5, 0, 0.55, 0.2, '#202226');
  // the deck: a low wooden platform on the left with a grey rail, dark slat tables, folding chairs, a planter of bougainvillea
  F.box(-3.7, 0, 1.55, 3.4, 0.16, 2.2, '#6b4a30');
  F.box(-3.7, 0.86, 2.6, 3.4, 0.04, 0.04, '#7a7e82'); F.box(-5.4, 0.86, 1.55, 0.04, 0.04, 2.2, '#7a7e82');
  for (const [px, pz] of [[-5.4, 2.6], [-4.55, 2.6], [-3.7, 2.6], [-2.85, 2.6], [-2.0, 2.6], [-5.4, 1.5]]) F.box(px, 0.16, pz, 0.04, 0.7, 0.04, '#7a7e82');
  for (const [tx, tz] of [[-4.5, 1.2], [-3.1, 1.6], [-3.8, 2.1]]) { F.table(tx, tz, 0.34, 0.74, '#1c1c1e', '#2a2624'); F.chair(tx - 0.5, tz, Math.PI / 2, '#2c2c30'); F.chair(tx + 0.5, tz, -Math.PI / 2, '#2c2c30'); yield; }
  F.box(-2.2, 0.16, 2.3, 0.7, 0.45, 0.4, '#3a3a3a'); F.box(-2.2, 0.6, 2.3, 0.6, 0.35, 0.34, '#d94aa0');
  F.light(0, 2.7, 0.4, 3.4, '#d94abf', 0.55); F.light(0, 1.6, 0.4, 3.0, '#ffb050', 0.45);
  F.pool(0, 1.7, 3.4, '#ff8ad8', 0.3);
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Whisky and Drink Magione
// On Piazza Magione: a yellow ochre front with two openings, a narrow doorway with a brown door on the left and a wider arched entrance on the right under a
// black arched sign "WHISKY AND DRINK / Magione" in white and gold serif, brown double doors folded open, pendant lanterns, a round window, two balconies with
// purple light under them, plastic chairs and high tables out on the piazza. Photos: refs/whisky_drink ddg_12 and ddg_15, refs/whisky_drink_new (Maps, Jun 2022).
function wdmSign() {
  const [c, g] = canvas(400, 170);
  g.fillStyle = '#111'; g.beginPath(); g.moveTo(0, 170); g.lineTo(0, 110); g.quadraticCurveTo(200, -30, 400, 110); g.lineTo(400, 170); g.closePath(); g.fill();
  g.strokeStyle = '#c8a84a'; g.lineWidth = 4; g.beginPath(); g.moveTo(8, 165); g.lineTo(8, 112); g.quadraticCurveTo(200, -18, 392, 112); g.lineTo(392, 165); g.stroke();
  g.textAlign = 'center'; g.fillStyle = '#f2ead2'; g.font = '700 46px Georgia, serif'; g.fillText('WHISKY', 200, 96); g.font = '600 20px Georgia, serif'; g.fillStyle = '#d8b858'; g.fillText('AND DRINK', 200, 124);
  g.font = 'italic 600 22px Georgia, serif'; g.fillStyle = '#f2ead2'; g.fillText('Magione', 250, 152);
  return texOf(c, 4);
}
function* wdmWall() {
  const P = yield* wallPaint(6.0, 5.6, { base: '#e8b33a', courses: 0, plinth: 0.5, top: 3.5, speck: 7000, dark: '#9a6a14', plinthColor: '#8c8478' }), { g } = P;
  // narrow doorway with a brown door, wide arched entrance with the red-lit bar
  rectM(P, -2.35, 0, 0.95, 2.3, '#4a2e1c'); rectM(P, -2.25, 0.1, 0.75, 2.1, '#6a3e22'); for (let i = 0; i < 4; i++) rectM(P, -2.25, 0.4 + i * 0.5, 0.75, 0.04, 'rgba(0,0,0,.35)');
  g.fillStyle = '#e8b33a'; g.beginPath(); g.moveTo(P.x(-0.4), P.y(0)); g.lineTo(P.x(-0.4), P.y(2.4)); g.arc(P.x(0.55), P.y(2.4), 0.95 * P.PX, Math.PI, TAU); g.lineTo(P.x(1.5), P.y(0)); g.closePath();
  const gr = g.createLinearGradient(0, P.y(2.4), 0, P.y(0)); gr.addColorStop(0, '#d8483c'); gr.addColorStop(1, '#6a1e18'); g.fillStyle = gr; g.fill();
  shelves(g,P.x(-.18),P.y(2.52),1.42*P.PX,.62*P.PX,2,10);
  rectM(P, -0.4, 0.95, 1.9, 0.9, '#7a3a1c'); rectM(P, -0.4, 1.85, 1.9, 0.05, '#c89a4a');   // the bar
  // the round window on the right
  g.fillStyle = '#6a4a22'; g.beginPath(); g.arc(P.x(2.4), P.y(3.0), 0.3 * P.PX, 0, TAU); g.fill(); g.fillStyle = '#2a1a10'; g.beginPath(); g.arc(P.x(2.4), P.y(3.0), 0.22 * P.PX, 0, TAU); g.fill();
  // balcony doors and shutters above
  for (const bx of [-1.7, 1.9]) { rectM(P, bx - 0.45, 3.9, 0.9, 1.5, '#1d1a18'); rectM(P, bx - 0.45, 3.9, 0.9, 0.05, '#8a8478'); }
  return texOf(P.c);
}
function* buildWdMagione() {
  const F = new Front();
  F.quad(yield* wdmWall(), 0, 0, 0.03, 6.0, 5.6, { offset: 2, glow: 0.12 });
  F.quad(yield* P(wdmSign), 0.55, 2.55, 0.12, 2.8, 1.2, { glow: 0.5, offset: 1 });
  // brown double doors folded back against the wall on both sides of the arch
  F.box(-0.52, 0, 0.08, 0.1, 2.5, 0.8, '#5a3820'); F.box(1.62, 0, 0.08, 0.1, 2.5, 0.8, '#5a3820');
  for (const lx of [-0.75, 1.85]) { F.box(lx, 2.55, 0.1, 0.03, 0.4, 0.03, '#161616'); F.box(lx, 2.2, 0.16, 0.18, 0.34, 0.18, '#141414'); F.box(lx, 2.24, 0.26, 0.12, 0.24, 0.02, '#ffcf7a'); F.light(lx, 2.35, 0.36, 1.6, '#ffb15a', 0.85); }
  for (const bx of [-1.7, 1.9]) { F.box(bx, 3.75, 0.4, 1.4, 0.07, 0.8, '#161616'); F.box(bx, 3.82, 0.78, 1.4, 0.55, 0.03, '#161616'); F.light(bx, 3.6, 0.5, 2.6, '#a64cf0', 0.9); }
  F.light(0.55, 1.8, 0.3, 3.0, '#ff6a50', 0.55);
  // plastic chairs and high tables on the piazza
  for (const [tx, tz] of [[-1.8, 2.4], [0.4, 3.3], [2.6, 2.6], [-0.7, 4.3]]) { F.table(tx, tz, 0.36, 1.05, '#2a2420', '#d8d2c0'); F.chair(tx - 0.55, tz, Math.PI / 2, '#d8d4c8'); F.chair(tx + 0.55, tz, -Math.PI / 2, '#d8d4c8'); yield; }
  F.pool(0.5, 2.4, 3.6, '#c27aff', 0.3);
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Lizard
// Via Grande Lattarini 22 (Restaurant Guru night photo, June 2023): a grey-beige stucco ground floor, one opening about two people wide, a grey roller-shutter box
// over it and, under that, a black fascia with LIZARD in rough, chalky, hand-drawn off-white capitals; a floodlight on top; a glass door in a dark frame with a
// "Free WiFi Zone" sticker, a pale blue and a deep red curtain inside; the number 22 on the right pilaster; cream FORST parasols, round tables and red and blue
// folding chairs on the lane.
function lizSign() {
  const [c, g] = canvas(420, 100);
  g.fillStyle = '#15110e'; g.fillRect(0, 0, 420, 100); g.strokeStyle = '#2a2420'; g.lineWidth = 6; g.strokeRect(3, 3, 414, 94);
  g.fillStyle = '#e9e4d2'; g.textAlign = 'center'; g.textBaseline = 'middle';
  // chalky, a little crooked: each letter on its own, with a ragged second stroke
  const L = 'LIZARD', x0 = 70, dx = 56;
  for (let i = 0; i < L.length; i++) {
    g.save(); g.translate(x0 + i * dx, 52 + (rnd() - 0.5) * 4); g.rotate((rnd() - 0.5) * 0.12); g.font = '700 74px "Marker Felt", "Chalkduster", "Comic Sans MS", Impact, sans-serif'; g.scale(0.82, 1);
    g.fillText(L[i], 0, 0); g.globalAlpha = 0.5; g.strokeStyle = '#e9e4d2'; g.lineWidth = 1.6; g.strokeText(L[i], 1.5, 1); g.restore();
  }
  speck(g, 420, 100, 700, 0.5, '#15110e', '#9a948a');
  return texOf(c, 4);
}
function* lizWall() {
  const P = yield* wallPaint(5.6, 5.4, { base: '#8e8573', courses: 0, plinth: 0, speck: 8000, dark: '#40382c', light: '#c8bfa8' }), { g } = P;
  for (let i = 0; i < 400; i++) rectM(P, -2.8 + rnd() * 5.6, rnd() * 5.4, 0.06 + rnd() * 0.2, 0.04 + rnd() * 0.1, rnd() < 0.5 ? 'rgba(60,52,40,.12)' : 'rgba(200,190,170,.1)');
  rectM(P, -1.1, 0, 2.2, 2.65, '#1a1410');                                                 // the opening, the door quad covers it
  rectM(P, -1.55, 3.3, 3.1, 0.6, '#7d7566'); for (let m = 0; m < 0.6; m += 0.08) rectM(P, -1.55, 3.3 + m, 3.1, 0.015, 'rgba(0,0,0,.25)');   // roller-shutter box
  rectM(P, 1.45, 0, 0.5, 3.6, '#a09784'); rectM(P, 1.5, 3.0, 0.22, 0.28, '#d8d2c0'); g.fillStyle = '#2a2a2a'; g.font = '700 20px Arial'; g.textAlign = 'center'; g.fillText('22', P.x(1.61), P.y(3.08));   // pilaster and the number
  return texOf(P.c);
}
function lizDoor() {
  const [c, g] = canvas(220, 265);
  g.fillStyle = '#d8d4c8'; g.fillRect(0, 0, 220, 265);                                         // the back wall
  shelves(g,8,40,74,150,4,5);
  g.fillStyle = '#7ab8d8'; g.fillRect(84, 20, 40, 190); for (let u = 0; u < 40; u += 6) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(84 + u, 20, 2, 190); }   // the pale blue curtain
  g.fillStyle = '#8a1620'; g.fillRect(150, 10, 52, 215); for (let u = 0; u < 52; u += 7) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(150 + u, 10, 3, 215); }   // the deep red curtain
  g.fillStyle = '#e8e4d8'; g.fillRect(8, 190, 74, 60);                                         // the white bar counter
  g.fillStyle = 'rgba(255,230,170,.18)'; g.fillRect(0, 0, 220, 265);
  g.fillStyle = '#0e0e0e'; g.fillRect(100, 0, 6, 265); g.fillRect(0, 0, 220, 8);                // door frame
  g.fillStyle = '#f2f2ee'; g.fillRect(166, 70, 40, 56); g.fillStyle = '#2a60b0'; g.beginPath(); g.arc(186, 92, 11, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.font = '700 9px Arial'; g.textAlign = 'center'; g.fillText('WiFi', 186, 96); g.fillStyle = '#222'; g.fillText('FREE ZONE', 186, 116);   // the sticker
  return texOf(c);
}
function* buildLizard() {
  const F = new Front();
  F.quad(yield* lizWall(), 0, 0, 0.03, 5.6, 5.4, { offset: 2, glow: 0.08 });
  F.quad(yield* P(lizDoor), 0, 0, 0.1, 2.2, 2.65, { basic: true });
  F.box(-1.15, 0, 0.1, 0.1, 2.7, 0.12, '#0e0e0e'); F.box(1.15, 0, 0.1, 0.1, 2.7, 0.12, '#0e0e0e'); F.box(0, 2.62, 0.1, 2.4, 0.1, 0.12, '#0e0e0e');
  F.box(0, 2.68, 0.08, 4.35, 0.92, 0.1, '#0c0a08'); F.quad(yield* P(lizSign), 0, 2.71, 0.14, 4.2, 0.85, { glow: 0.5, offset: 1 });
  // the floodlight over the door and the warm spill from the opening
  F.box(0, 4.2, 0.12, 0.3, 0.22, 0.3, '#2a2a2a'); F.light(0, 4.0, 0.4, 2.6, '#fff2d0', 0.95); F.light(0, 1.3, 0.4, 3.2, '#ffd8a0', 0.55);
  // cream square parasols with the beer brand on the valance, round tables, red and blue folding chairs on the lane
  F.parasol(-1.9, 2.2, '#efe8d2', 1.35); F.parasol(2.0, 2.8, '#efe8d2', 1.35);
  for (const [tx, tz, a, b] of [[-1.9, 2.2, '#b82a2a', '#2a52b8'], [2.0, 2.8, '#2a52b8', '#b82a2a'], [-2.8, 3.6, '#b82a2a', '#b82a2a']]) { F.table(tx, tz, 0.4, 0.74, '#2a2420', '#d6d0c2'); F.chair(tx - 0.58, tz, Math.PI / 2, a); F.chair(tx + 0.58, tz, -Math.PI / 2, b); yield; }
  F.pool(0, 1.7, 3.2, '#ffb870', 0.4);
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Monkey
// Piazza Sant'Anna 19 (refs/monkey ddg_2, ddg_0): a small narrow doorway in a faded ochre-yellow plaster front with peeling patches that show grey stone and a dark
// grey stone base course, a dark wooden door covered in posters, a small green-framed sign above, a big white window panel on the left, half-barrel tables on
// pallet-plank benches against the wall, pots of plants on the stone paving.
function monkeySign() {
  const [c, g] = canvas(300, 120);
  g.fillStyle = '#e8dcb4'; g.fillRect(0, 0, 300, 120); g.strokeStyle = '#2a5a3a'; g.lineWidth = 14; g.strokeRect(7, 7, 286, 106);
  g.fillStyle = '#1e1a14'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 56px Impact, "Arial Black", sans-serif'; g.fillText('MONKEY', 150, 62);
  g.fillStyle = '#2a5a3a'; g.fillRect(40, 96, 220, 4);
  speck(g, 300, 120, 400, 0.3, '#5a4a30', '#fff');
  return texOf(c, 4);
}
function* monkeyWall() {
  const P = yield* wallPaint(4.8, 4.8, { base: '#d8b25a', courses: 0, plinth: 0.9, plinthColor: '#5c5a56', speck: 6000, dark: '#8a6a24', light: '#f4dc98' }), { g } = P;
  // peeling patches: grey stone showing through the plaster
  for (let k = 0; k < 14; k++) { const cx = -2.3 + rnd() * 4.6, cy = 1.0 + rnd() * 3.4, r = 0.12 + rnd() * 0.38; g.fillStyle = rnd() < 0.7 ? 'rgba(150,146,134,.85)' : 'rgba(110,104,92,.8)'; g.beginPath(); for (let a = 0; a < 7; a++) { const rr = r * (0.6 + rnd() * 0.6), ang = a / 7 * TAU; g.lineTo(P.x(cx + Math.cos(ang) * rr), P.y(cy + Math.sin(ang) * rr)); } g.closePath(); g.fill(); }
  rectM(P, -0.7, 0, 1.4, 2.55, '#241a12');                                             // the doorway
  rectM(P, -0.6, 0.1, 1.2, 2.35, '#3a2818'); for (let i = 0; i < 4; i++) rectM(P, -0.55 + i * 0.28, 0.9 + (i % 2) * 0.5, 0.22, 0.34, ['#e8e8e0', '#f0d85a', '#4a90d0', '#e8e8e0'][i]);   // posters
  rectM(P, -2.35, 0.9, 1.3, 2.2, '#efefea'); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(P.x(-2.35), P.y(3.1), 1.3 * P.PX, 2); g.fillRect(P.x(-1.05) - 2, P.y(3.1), 2, 2.2 * P.PX);   // the white window panel
  rectM(P, 1.0, 0.9, 1.3, 2.4, '#4a4a46'); for (let m = 0; m < 2.4; m += 0.09) rectM(P, 1.0, 0.9 + m, 1.3, 0.015, 'rgba(0,0,0,.35)');   // a pull-down shutter on the right
  return texOf(P.c);
}
function* buildMonkey() {
  const F = new Front();
  F.quad(yield* monkeyWall(), 0, 0, 0.03, 4.8, 4.8, { offset: 2, glow: 0.06 });
  F.box(0, 2.6, 0.09, 1.5, 0.08, 0.14, '#6a5a44');
  F.quad(yield* P(monkeySign), 0, 2.7, 0.11, 2.3, 0.92, { glow: 0.45, offset: 1 });
  F.box(-0.78, 0, 0.1, 0.08, 2.6, 0.14, '#2a2a2a'); F.box(0.78, 0, 0.1, 0.08, 2.6, 0.14, '#2a2a2a');
  F.box(-1.1, 0.9, 0.12, 1.5, 0.05, 0.3, '#8a8478');                                      // a stone sill under the white panel
  // a wall lantern, and the warm light of the doorway
  F.box(1.55, 3.0, 0.1, 0.08, 0.3, 0.08, '#202020'); F.box(1.55, 2.75, 0.17, 0.16, 0.26, 0.16, '#202020'); F.box(1.55, 2.78, 0.26, 0.1, 0.2, 0.02, '#ffcf7a'); F.light(1.55, 2.9, 0.4, 1.8, '#ffb15a', 0.9);
  F.light(0, 1.3, 0.4, 2.6, '#ff9050', 0.55);
  // half-barrel tables on pallet benches along the wall, a closed parasol, potted plants
  for (const [bx, bz] of [[-1.5, 1.0], [1.7, 1.2], [0.2, 2.6]]) {
    F.cyl(bx, 0, bz, 0.42, 0.78, '#8a5e30', 14, 0.47); F.cyl(bx, 0.78, bz, 0.48, 0.05, '#b88a50', 14); F.cyl(bx, 0.3, bz, 0.5, 0.04, '#3a3a3e', 14); F.cyl(bx, 0.62, bz, 0.5, 0.04, '#3a3a3e', 14);
    F.box(bx, 0, bz + 0.8, 1.3, 0.38, 0.32, '#b08a56'); yield;
  }
  F.cyl(2.5, 0, 2.4, 0.03, 2.5, '#d8d4c8', 6); F.push(new THREE.ConeGeometry(0.2, 2.0, 6).translate(2.5, 2.3, 2.4), '#e8e2d0');
  for (const [px, pz, h] of [[-2.4, 0.5, 0.9], [2.4, 0.6, 0.7], [-1.0, 3.2, 0.8]]) { F.cyl(px, 0, pz, 0.26, 0.42, '#a8643c', 10, 0.2); F.push(new THREE.SphereGeometry(0.36, 8, 6).scale(1, h, 1).translate(px, 0.42 + 0.3, pz), '#3f7a3a'); }
  F.pool(0, 1.8, 3.2, '#ffa060', 0.45);
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Sanlorenzo Mercato
// Via San Lorenzo 288 (refs/sanlorenzo ddg_4, site photos): a converted warehouse, beige stone slabs round a long dark glazed front, thin white serif capitals
// "SANLORENZO" over "MERCATO" on a dark plate, warm light and hanging lamps behind the glass, a red awning inside, blue and yellow bunting and string lights on
// the front, picnic tables and plastic chairs on the covered terrace, a ribbed grey roof edge.
function slSign() {
  const [c, g] = canvas(640, 150);
  g.fillStyle = '#141416'; g.fillRect(0, 0, 640, 150); g.strokeStyle = '#2a2a2e'; g.lineWidth = 6; g.strokeRect(3, 3, 634, 144);
  g.fillStyle = '#f2f0e8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 70px Georgia, "Times New Roman", serif'; g.fillText('S A N L O R E N Z O', 320, 62);
  g.strokeStyle = '#f2f0e8'; g.lineWidth = 2; g.beginPath(); g.moveTo(190, 112); g.lineTo(255, 112); g.moveTo(385, 112); g.lineTo(450, 112); g.stroke();
  g.font = '400 26px Georgia, serif'; g.fillText('M E R C A T O', 320, 112);
  return texOf(c, 4);
}
function slGlass() {
  const [c, g] = canvas(840, 320), gr = g.createLinearGradient(0, 0, 0, 320);
  gr.addColorStop(0, '#3a2a1a'); gr.addColorStop(0.5, '#a8743a'); gr.addColorStop(1, '#d8a460'); g.fillStyle = gr; g.fillRect(0, 0, 840, 320);
  g.fillStyle = '#7a3a22'; g.fillRect(0, 60, 840, 12);                                          // roof beam inside
  // Exposed rafters and industrial pendants.
  for(let u=0;u<7;u++){
    const x=70+u*117;
    g.fillStyle='#38261c'; g.fillRect(x-46,0,7,132); g.fillRect(x-1,47,2,50);
    g.beginPath(); g.moveTo(x-20,99); g.lineTo(x-6,86); g.lineTo(x+6,86); g.lineTo(x+20,99); g.fill();
    const halo=g.createRadialGradient(x,102,2,x,102,47);
    halo.addColorStop(0,'#ffeab9'); halo.addColorStop(1,'rgba(248,174,85,0)');
    g.fillStyle=halo; g.fillRect(x-47,55,94,94);
    g.fillStyle='#ffe6a8'; g.fillRect(x-18,99,36,3);
  }
  shelves(g,14,136,452,68,2,34);
  g.fillStyle = '#b02a22'; g.beginPath(); g.moveTo(520, 120); g.lineTo(760, 120); g.lineTo(790, 170); g.lineTo(490, 170); g.closePath(); g.fill();   // the red awning of the butcher
  g.fillStyle = '#f2e8d0'; g.font = '700 14px Georgia, serif'; g.textAlign = 'center'; g.fillText('CARNEZZERIA', 640, 156);
  g.fillStyle = '#e0c898'; g.fillRect(0, 230, 840, 90); for (let u = 0; u < 20; u++) { g.fillStyle = u & 1 ? '#2a2420' : '#e8e0cc'; g.fillRect(u * 42, 290, 42, 30); }   // counters and a checkerboard floor
  // Sloping glass cases, then clusters of shoppers at the counter.
  for(let i=0;i<7;i++){
    const x=i*120;
    g.fillStyle='#492d20'; g.fillRect(x,198,120,89);
    g.fillStyle='#b4693c'; g.fillRect(x+3,204,114,28);
    for(let j=0;j<5;j++){
      g.fillStyle=['#df943e','#a9452a','#747337'][(j+i)%3]; g.fillRect(x+6+j*22,215,19,11);
    }
    g.fillStyle='rgba(198,225,224,.32)'; g.fillRect(x+3,201,114,32);
    g.fillStyle='#ebc690'; g.fillRect(x,200,120,3); g.fillRect(x,232,120,4);
    g.fillStyle='#79442c'; g.fillRect(x+5,241,110,40);
  }
  // Ten samples per shopper keep the shared paint stream aligned (formerly 40 dots × 3).
  for(const centre of [28,62,177,205,244,360,396,538,567,596,762,802]){
    const x=centre+rnd()*10, y=178+rnd()*25, lean=rnd()*8-4, radius=8+rnd()*4;
    const width=15+rnd()*5, hem=y+53+rnd()*12, foot=290+rnd()*17;
    g.fillStyle=rnd()<.5?'#34282a':'#483834';
    g.fillRect(x-12,hem-12,10,foot-hem+12); g.fillRect(x+2,hem-12,10,foot-hem+12);
    g.fillStyle=rnd()<.5?'#36241f':'#674132';
    g.beginPath(); g.arc(x+lean,y,radius,0,TAU); g.fill();
    g.fillStyle=['#31201c','#5c473f','#79392d','#352b26'][Math.floor(rnd()*4)];
    g.beginPath(); g.ellipse(x,y+25,width,18,0,0,TAU); g.fill();
    g.fillRect(x-width,y+25,2*width,hem-y-25);
  }
  return texOf(c);
}
function slBunting() {
  const [c, g] = canvas(800, 70); g.strokeStyle = '#3a3a3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 6); g.quadraticCurveTo(400, 30, 800, 6); g.stroke();
  for (let i = 0; i < 24; i++) { const x = 16 + i * 33, y = 6 + Math.sin(i / 24 * Math.PI) * 17; g.fillStyle = i % 2 ? '#f0c830' : '#2a62c8'; g.beginPath(); g.moveTo(x - 11, y); g.lineTo(x + 11, y); g.lineTo(x, y + 28); g.closePath(); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function* slWall() {
  const P = yield* wallPaint(10, 5.6, { base: '#c9b79c', courses: 0, plinth: 0, speck: 9000, dark: '#6a5a40', light: '#f0e6cc' }), { g } = P;
  for (let r = 0; r < 12; r++) for (let u = -5 - (r & 1 ? 0.6 : 0); u < 5; u += 1.2) { g.strokeStyle = 'rgba(80,66,44,.25)'; g.lineWidth = 2; g.strokeRect(P.x(u), P.y(0.5 * (r + 1)), 1.2 * P.PX, 0.5 * P.PX); }
  rectM(P, -4.3, 0.35, 8.6, 3.35, '#0e0e10');                                                 // the glazed front (the quad covers it)
  rectM(P, -4.5, 3.7, 9.0, 0.2, '#8a8070'); rectM(P, -4.5, 0.2, 9.0, 0.18, '#8a8070');       // sill and lintel
  // the ribbed grey roof edge
  rectM(P, -5, 5.0, 10, 0.6, '#7d8286'); for (let u = -5; u < 5; u += 0.25) rectM(P, u, 5.0, 0.04, 0.6, 'rgba(0,0,0,.28)');
  return texOf(P.c);
}
function* buildSanlorenzo() {
  const F = new Front();
  F.quad(yield* slWall(), 0, 0, 0.03, 10, 5.6, { offset: 2, glow: 0.08 });
  F.quad(yield* P(slGlass), 0, 0.4, 0.07, 8.4, 3.2, { basic: true });
  for (let i = -3; i <= 3; i++) F.box(i * 1.2, 0.35, 0.1, 0.07, 3.35, 0.1, '#1a1a1c');            // mullions
  F.box(0, 3.65, 0.1, 8.6, 0.08, 0.1, '#1a1a1c'); F.box(0, 0.32, 0.1, 8.6, 0.08, 0.1, '#1a1a1c');
  F.box(0, 3.78, 0.08, 6.2, 1.38, 0.1, '#0c0c0e'); F.quad(yield* P(slSign), 0, 3.83, 0.14, 6.0, 1.29, { glow: 0.45, offset: 1 });
  F.quad(yield* P(slBunting), 0, 3.1, 1.0, 8.4, 0.74, { alpha: true, rough: 1 });
  // string lights along the front, a warm halo for the glass
  for (let i = -4; i <= 4; i++) F.light(i * 1.0, 3.35 - Math.abs(i) * 0.02, 0.9, 0.7, '#ffd890', 0.75);
  F.light(-2.6, 1.8, 0.4, 4.4, '#ffb060', 0.5); F.light(2.6, 1.8, 0.4, 4.4, '#ffb060', 0.5);
  // picnic tables and plastic chairs on the covered terrace, a rack of bikes
  for (const [tx, tz] of [[-3.0, 2.2], [0.0, 2.4], [3.0, 2.2]]) {
    for(let i=0;i<4;i++) F.box(tx,.72,tz-.3+i*.2,1.8,.05,.193,i%2?'#bc925e':'#ae8051');
    for(const dz of [-.62,.62]) F.box(tx,.42,tz+dz,1.8,.05,.28,'#b08a56');
    for(const dx of [-.68,.68]){
      F.box(tx+dx,.345,tz,.09,.075,1.45,'#92693e');
      for(const dir of [-1,1]){
        const leg=new THREE.BoxGeometry(.09,.83,.087).rotateX(dir*.53);
        F.push(leg.translate(tx+dx,.36,tz-dir*.35),'#795737');
      }
    }
    yield;
  }
  for (const [cx, cz, ry] of [[-1.6, 3.6, 0.2], [-0.8, 3.7, -0.2], [1.5, 3.7, 0.3], [2.2, 3.5, -0.3]]) { F.chair(cx, cz, ry, '#d8d4c8'); yield; }
  F.pool(0, 2.2, 5.2, '#ffa860', 0.4);
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Dal polacco
// Via Corrado Lancia 40 (Olivuzza), invented on the owner's request (a friend's in-joke, src/streetlife/pub-places.js): no photos, so it is drawn as the ground floor of the
// 1960s palazzine of the street, grey stone slabs to 1 m and pale render above, kept under the first-floor balconies of the tile building (about 3.8 m). The pub has one shop opening under a roller-shutter box,
// a white board with DAL POLACCO in deep red over a red band (the Polish colours, the only nod), a glazed door and window on a warm room; on its left the portone of the
// palazzo with the number 40 and the intercom (the friend lives upstairs), on its right a neighbour's grey garage shutter. White plastic tables, a chalkboard, crates.
// By day, before 17:00, the shop shutter is down.
function polSign() {
  const [c, g] = canvas(640, 140);
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 640, 140);
  g.fillStyle = '#c8202e'; g.fillRect(0, 100, 640, 40);                                       // the red band: white over red
  g.strokeStyle = '#8a8478'; g.lineWidth = 6; g.strokeRect(3, 3, 634, 134);
  g.fillStyle = '#b01826'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 74px Georgia, "Times New Roman", serif'; g.fillText('DAL POLACCO', 320, 54);
  g.fillStyle = '#f4f1ea'; g.font = '700 22px Arial, sans-serif'; g.fillText('P U B', 320, 121);
  return texOf(c, 4);
}
function* polWall() {
  const P = yield* wallPaint(7.0, 3.8, { base: '#dccdb0', courses: 0, plinth: 0, speck: 6000, dark: '#6a6458', light: '#f4efe2' }), { g } = P;
  for (let u = -3.5; u < 3.5; u += 0.6) { rectM(P, u, 0, 0.6, 1.0, rnd() < 0.5 ? '#a8a49a' : '#b4b0a6'); g.strokeStyle = 'rgba(50,48,44,.45)'; g.lineWidth = 2; g.strokeRect(P.x(u), P.y(1.0), 0.6 * P.PX, 1.0 * P.PX); }   // stone slabs to a metre
  rectM(P, -3.5, 1.0, 7.0, 0.04, 'rgba(0,0,0,.25)');
  for (let i = 0; i < 120; i++) rectM(P, -3.5 + rnd() * 7, 1 + rnd() * 2.8, 0.05 + rnd() * 0.25, 0.02 + rnd() * 0.06, 'rgba(70,64,54,.1)');   // stains in the render
  rectM(P, -1.35, 0, 2.7, 2.45, '#1a1612');                                                   // the shop opening (the door quads cover it)
  rectM(P, -1.45, 2.45, 2.9, 0.32, '#8e8b84'); for (let m = 0; m < 0.32; m += 0.07) rectM(P, -1.45, 2.45 + m, 2.9, 0.012, 'rgba(0,0,0,.25)');   // roller-shutter box
  // the portone of the palazzo on the left: bronze aluminium in a travertine frame, the number 40 over it, the intercom beside it
  rectM(P, -3.15, 0, 1.3, 2.6, '#cfc6b0'); rectM(P, -3.0, 0, 1.0, 2.3, '#5a4630');
  for (const a of [-2.95, -2.5]) { rectM(P, a, 0.25, 0.4, 1.95, '#6e5a40'); rectM(P, a + 0.05, 1.05, 0.3, 1.0, '#2a3036'); }
  rectM(P, -2.75, 2.36, 0.5, 0.2, '#eae6da'); g.fillStyle = '#1e3a6a'; g.font = '700 17px Arial'; g.textAlign = 'center'; g.fillText('40', P.x(-2.5), P.y(2.41));
  rectM(P, -1.78, 1.25, 0.16, 0.34, '#b8b4aa'); for (let k = 0; k < 6; k++) rectM(P, -1.75, 1.3 + k * 0.045, 0.1, 0.025, '#4a4a48');
  // a neighbour's grey garage shutter on the right
  rectM(P, 1.85, 0, 1.4, 2.3, '#7e8084'); for (let m = 0; m < 2.3; m += 0.08) rectM(P, 1.85, m, 1.4, 0.015, 'rgba(0,0,0,.3)'); rectM(P, 1.8, 2.3, 1.5, 0.08, '#5e6064');
  return texOf(P.c);
}
function polInside() {   // the shutter up: a glass door on the left, a window on the right, a warm room with a bar, bottles, a red and white scarf on the wall
  const [c, g] = canvas(270, 275), gr = g.createLinearGradient(0, 0, 0, 275);
  gr.addColorStop(0, '#3a2414'); gr.addColorStop(0.6, '#8a5a2a'); gr.addColorStop(1, '#c8904a'); g.fillStyle = gr; g.fillRect(0, 0, 270, 275);
  shelves(g,120,40,140,90,3,12);
  g.fillStyle = '#f0ece2'; g.fillRect(130, 20, 60, 9); g.fillStyle = '#c8202e'; g.fillRect(190, 20, 60, 9);                 // a white and red scarf over the shelves
  g.fillStyle = '#6a3e1c'; g.fillRect(110, 175, 160, 60); g.fillStyle = '#9a6430'; g.fillRect(110, 170, 160, 8);       // the bar counter
  for (let i = 0; i < 3; i++) { g.fillStyle = '#e8b030'; g.fillRect(140 + i * 40, 150, 12, 20); g.fillStyle = '#fbf6e6'; g.fillRect(140 + i * 40, 146, 12, 5); }   // three beers on the counter
  // Sloping glass cases, then clusters of shoppers at the counter.
  for(let i=0;i<7;i++){
    const x=i*120;
    g.fillStyle='#492d20'; g.fillRect(x,198,120,89);
    g.fillStyle='#b4693c'; g.fillRect(x+3,204,114,28);
    for(let j=0;j<5;j++){
      g.fillStyle=['#df943e','#a9452a','#747337'][(j+i)%3]; g.fillRect(x+6+j*22,215,19,11);
    }
    g.fillStyle='rgba(198,225,224,.32)'; g.fillRect(x+3,201,114,32);
    g.fillStyle='#ebc690'; g.fillRect(x,200,120,3); g.fillRect(x,232,120,4);
    g.fillStyle='#79442c'; g.fillRect(x+5,241,110,40);
  }
  for(let i=0;i<16;i++){
    const x=26+49*i+16*Math.sin(i*5), y=182+(i*13)%28;
    g.fillStyle=['#251b19','#51413a','#583227','#352b26'][i%4];
    g.beginPath(); g.arc(x,y,10,0,TAU); g.fill();
    g.beginPath(); g.ellipse(x,y+33,18,26,0,0,TAU); g.fill();
    g.fillRect(x-14,y+39,11,262-y); g.fillRect(x+2,y+39,11,262-y);
  }
  g.fillStyle = 'rgba(255,240,210,.12)'; g.fillRect(0, 0, 270, 275);
  g.fillStyle = '#2c2c2e'; g.fillRect(0, 0, 270, 6); g.fillRect(0, 0, 6, 275); g.fillRect(264, 0, 6, 275); g.fillRect(100, 0, 7, 275); g.fillRect(100, 190, 170, 6);   // aluminium frames
  g.fillStyle = 'rgba(200,220,235,.12)'; g.beginPath(); g.moveTo(10, 10); g.lineTo(60, 10); g.lineTo(10, 90); g.fill(); g.beginPath(); g.moveTo(115, 10); g.lineTo(190, 10); g.lineTo(115, 110); g.fill();   // reflections
  g.fillStyle = '#c8a050'; g.fillRect(84, 120, 6, 30);                                         // door handle
  return texOf(c);
}
function polShutter() {
  const [c, g] = canvas(270, 275);
  g.fillStyle = '#9a9c9e'; g.fillRect(0, 0, 270, 275);
  for (let m = 0; m < 275; m += 7) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, m + 4, 270, 3); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(0, m, 270, 1.5); }
  g.fillStyle = '#6a6c70'; g.fillRect(0, 264, 270, 11); g.fillStyle = '#4a4a4c'; g.fillRect(125, 248, 20, 6);
  g.fillStyle = '#f2eee4'; g.fillRect(150, 60, 64, 22); g.fillStyle = '#c8202e'; g.fillRect(150, 82, 64, 22);               // a white and red sticker
  speck(g, 270, 275, 700, 0.25, '#000', '#d8dadc');
  return texOf(c);
}
function polBoard() {   // the chalkboard by the door. DRAFT lines: "NA ZDROWIE!" (cheers, in Polish) and "birra fridda" (cold beer)
  const [c, g] = canvas(160, 220);
  g.fillStyle = '#7a5430'; g.fillRect(0, 0, 160, 220); g.fillStyle = '#1e2420'; g.fillRect(10, 10, 140, 200);
  g.fillStyle = '#f2efe4'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 20px "Marker Felt", "Chalkduster", "Comic Sans MS", sans-serif'; g.fillText('NA ZDROWIE!', 80, 50);
  g.font = '400 22px "Marker Felt", "Chalkduster", "Comic Sans MS", sans-serif'; g.fillText('birra', 80, 105); g.fillText('fridda', 80, 133);
  g.fillStyle = '#c8202e'; g.fillRect(40, 168, 80, 8); g.fillStyle = '#f2efe4'; g.fillRect(40, 160, 80, 8);
  speck(g, 160, 220, 300, 0.2, '#000', '#cfd8d0');
  return texOf(c);
}
function* buildPolacco() {
  const F = new Front();
  F.quad(yield* polWall(), 0, 0, 0.03, 7.0, 3.8, { offset: 2, glow: 0.08 });
  const room = F.quad(yield* P(polInside), 0, 0, 0.08, 2.7, 2.45, { basic: true }), shut = F.quad(yield* P(polShutter), 0, 0, 0.11, 2.7, 2.45, { offset: 1 });
  F.box(-1.4, 0, 0.09, 0.1, 2.5, 0.12, '#3a3a3c'); F.box(1.4, 0, 0.09, 0.1, 2.5, 0.12, '#3a3a3c');
  F.box(0, 2.67, 0.08, 4.4, 0.97, 0.08, '#6a665e'); F.quad(yield* P(polSign), 0, 2.7, 0.13, 4.3, 0.89, { glow: 0.55, offset: 1 });   // under the tile's first-floor balconies
  F.box(-2.5, 2.58, 0.08, 1.4, 0.05, 0.12, '#bfb6a0');                                       // travertine lintel over the portone
  // a wall lamp beside the door and the warm spill of the room
  F.box(1.65, 2.35, 0.1, 0.06, 0.2, 0.06, '#202020'); F.box(1.65, 2.2, 0.18, 0.2, 0.17, 0.18, '#202020'); F.box(1.65, 2.22, 0.28, 0.14, 0.11, 0.02, '#ffd890'); F.light(1.65, 2.3, 0.38, 1.6, '#ffbf6a', 0.9);
  F.light(0, 1.4, 0.4, 3.0, '#ffc070', 0.55);
  // the chalkboard and a stack of white and red crates by the door
  F.quad(yield* P(polBoard), 1.75, 0.08, 0.75, 0.56, 0.78, { rough: 1 }); F.box(1.75, 0, 0.71, 0.6, 0.08, 0.06, '#5a3a20');
  for (let k = 0; k < 3; k++) { F.box(-1.75, k * 0.3, 0.45, 0.5, 0.26, 0.36, '#ece8e0'); F.box(-1.75, k * 0.3 + 0.26, 0.45, 0.52, 0.04, 0.38, '#c8202e'); }
  // white plastic tables and chairs on the pavement, the way every bar of the quarter has them
  for (const [tx, tz] of [[-2.4, 1.9], [2.6, 2.0]]) { F.table(tx, tz, 0.4, 0.72, '#e8e6e0', '#f2f0ea'); F.chair(tx - 0.58, tz, Math.PI / 2, '#eceae4'); F.chair(tx + 0.58, tz, -Math.PI / 2, '#eceae4'); F.chair(tx, tz + 0.58, Math.PI, '#eceae4'); yield; }
  F.cyl(-3.25, 0, 0.45, 0.24, 0.45, '#8a5a3a', 10, 0.2); F.push(new THREE.SphereGeometry(0.42, 8, 6).scale(1, 1.4, 1).translate(-3.25, 1.0, 0.45), '#3f6e38');   // a ficus in a pot by the portone
  F.pool(0, 1.6, 3.2, '#ffb060', 0.45);
  F.hooks.push((night, open) => { room.visible = open; shut.visible = !open; });
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Drunks
// Piazza Sant'Anna 11 (docs/pubs.md section 9, refs/drunks ddg_11, a night photo): an ochre-orange plaster front, a first-floor iron balcony, a cream scalloped
// canvas awning along the ground floor, a black board with "drunks" hand-lettered in lower case with a yellow outline, glass windbreak screens at the entry and
// high bar stools on the cobbles. By day, before 18:00, the shutter is down.
function drunksSign() {
  const [c, g] = canvas(420, 140);
  g.fillStyle = '#121212'; g.fillRect(0, 0, 420, 140);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 92px "Marker Felt", "Comic Sans MS", "Arial Rounded MT Bold", sans-serif';
  g.lineJoin = 'round'; g.lineWidth = 10; g.strokeStyle = '#f2c81e'; g.strokeText('drunks', 210, 70); g.fillStyle = '#121212'; g.fillText('drunks', 210, 70);
  g.lineWidth = 2; g.strokeStyle = '#fff3a8'; g.strokeText('drunks', 210, 70);
  speck(g, 420, 140, 300, 0.2, '#000', '#555');
  return texOf(c, 4);
}
function drunksAwning() {   // cream canvas with a scalloped edge (alpha cut-out below the band)
  const [c, g] = canvas(600, 80);
  g.fillStyle = '#ece0c2'; g.fillRect(0, 0, 600, 48);
  for (let u = 0; u < 600; u += 40) { g.beginPath(); g.arc(u + 20, 48, 20, 0, Math.PI); g.fill(); }
  g.fillStyle = 'rgba(120,96,60,.18)'; for (let u = 0; u < 600; u += 40) g.fillRect(u, 0, 2, 48);
  return texOf(c, 4);
}
function* drunksWall() {
  const P = yield* wallPaint(6.0, 5.2, { base: '#c98b4a', courses: 0, plinth: 0.6, plinthColor: '#6a645c', speck: 7000, dark: '#7a4a1c', light: '#f0c890' }), { g } = P;
  for (let i = 0; i < 90; i++) rectM(P, -3 + rnd() * 6, 0.8 + rnd() * 4.2, 0.05 + rnd() * 0.3, 0.02 + rnd() * 0.08, 'rgba(90,50,20,.12)');   // stains
  rectM(P, -1.6, 0, 3.2, 2.4, '#1a120c');                                                    // the shop opening (the room and shutter quads cover it)
  rectM(P, 1.9, 0.9, 0.9, 1.6, '#3a2c20'); rectM(P, 1.95, 0.95, 0.8, 1.5, '#5a4632');           // a shuttered window on the right
  rectM(P, -2.8, 0, 0.9, 2.4, '#4a3a2c');                                                    // the palazzo's portone on the left
  rectM(P, -2.2, 3.4, 1.0, 1.5, '#3a2c20'); rectM(P, 1.2, 3.4, 1.0, 1.5, '#3a2c20');            // first-floor French windows behind the balcony
  for (let i = 0; i < 6; i++) rectM(P, -1.4 + rnd() * 2.6, 2.75 + rnd() * 0.4, 0.2, 0.26, ['#e8e2d0', '#f2c81e', '#d84a3a', '#4a8ad0'][i % 4]);   // stickers above the door
  return texOf(P.c);
}
function drunksInside() {   // the shutter up: a long bar with shelves of bottles in warm light, people at the counter
  const [c, g] = canvas(320, 270), gr = g.createLinearGradient(0, 0, 0, 270);
  gr.addColorStop(0, '#2a1608'); gr.addColorStop(0.6, '#8a4a1a'); gr.addColorStop(1, '#d08a3a'); g.fillStyle = gr; g.fillRect(0, 0, 320, 270);
  shelves(g,16,24,288,92,3,16);
  g.fillStyle = '#4a2a12'; g.fillRect(0, 170, 320, 60); g.fillStyle = '#8a5428'; g.fillRect(0, 164, 320, 8);   // the counter
  for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(16,10,6,.7)'; g.beginPath(); g.arc(30 + i * 62 + rnd() * 10, 140 + rnd() * 16, 14, 0, TAU); g.fill(); g.fillRect(17 + i * 62, 150, 28, 80); }
  g.fillStyle = 'rgba(200,220,235,.1)'; g.beginPath(); g.moveTo(10, 10); g.lineTo(90, 10); g.lineTo(10, 120); g.fill();
  g.fillStyle = '#1e1e20'; g.fillRect(0, 0, 320, 6); g.fillRect(0, 0, 6, 270); g.fillRect(314, 0, 6, 270);
  return texOf(c);
}
function drunksShutter() {
  const [c, g] = canvas(320, 270);
  g.fillStyle = '#5e6064'; g.fillRect(0, 0, 320, 270);
  for (let m = 0; m < 270; m += 7) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, m + 4, 320, 3); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, m, 320, 1.5); }
  g.fillStyle = '#f2c81e'; g.font = '900 46px "Marker Felt", "Comic Sans MS", sans-serif'; g.textAlign = 'center'; g.fillText('drunks', 160, 130);   // the name sprayed on the shutter
  for (let i = 0; i < 14; i++) { g.fillStyle = ['#e8e2d0', '#d84a3a', '#4a8ad0', '#f2c81e'][i % 4]; g.fillRect(rnd() * 290, 170 + rnd() * 80, 18 + rnd() * 20, 12 + rnd() * 14); }   // stickers and tags
  speck(g, 320, 270, 800, 0.25, '#000', '#c8cacc');
  return texOf(c);
}
function* buildDrunks() {
  const F = new Front();
  F.quad(yield* drunksWall(), 0, 0, 0.03, 6.0, 5.2, { offset: 2, glow: 0.06 });
  const room = F.quad(yield* P(drunksInside), 0, 0, 0.08, 3.2, 2.4, { basic: true }), shut = F.quad(yield* P(drunksShutter), 0, 0, 0.11, 3.2, 2.4, { offset: 1 });
  F.box(-1.65, 0, 0.09, 0.1, 2.45, 0.12, '#2a2a2a'); F.box(1.65, 0, 0.09, 0.1, 2.45, 0.12, '#2a2a2a');
  F.quad(yield* P(drunksSign), 0, 2.58, 0.12, 2.55, 0.85, { glow: 0.6, offset: 1 }); F.box(0, 2.54, 0.08, 2.65, 0.93, 0.06, '#0e0e0e');   // the board between the awning and the balcony
  // the cream scalloped awning, tilted out over the pavement
  const aw = F.quad(yield* P(drunksAwning), 0, 1.95, 0.6, 6.0, 0.7, { alpha: true, offset: 1 }); aw.rotation.x = -0.5; aw.position.z = 0.7;
  // the first-floor balcony: a stone slab and an iron railing
  F.box(0, 3.45, 0.45, 5.4, 0.12, 0.9, '#b8ab94'); F.box(0, 3.57, 0.88, 5.4, 0.04, 0.03, '#1a1a1a'); F.box(0, 4.35, 0.88, 5.4, 0.04, 0.04, '#1a1a1a');
  for (let u = -2.65, k = 0; u <= 2.65; u += 0.15, k++) { F.box(u, 3.57, 0.88, 0.02, 0.8, 0.02, '#1a1a1a'); if (k % 12 === 11) yield; }
  // glass windbreak screens either side of the entry, high stools and two tall tables on the cobbles
  for (const sx of [-2.3, 2.3]) { F.box(sx, 0, 1.4, 0.06, 1.3, 1.6, '#c8d8e0'); F.box(sx, 1.3, 1.4, 0.08, 0.05, 1.62, '#2a2a2a'); }
  for (const [tx, tz] of [[-1.0, 1.9], [1.1, 2.1]]) {
    F.cyl(tx, 0, tz, 0.03, 1.08, '#1a1a1a', 6); F.cyl(tx, 1.08, tz, 0.32, 0.04, '#2a1a10', 12); F.cyl(tx, 0, tz, 0.22, 0.03, '#1a1a1a', 8);
    for (const a of [0, 2.1, 4.2]) { const sx = tx + Math.cos(a) * 0.55, sz = tz + Math.sin(a) * 0.55; F.cyl(sx, 0, sz, 0.025, 0.74, '#1a1a1a', 5); F.cyl(sx, 0.74, sz, 0.17, 0.05, '#3a2418', 10); }
    yield;
  }
  F.light(0, 2.4, 0.5, 3.2, '#ffb050', 0.8); F.light(0, 1.4, 0.4, 3.0, '#ffa040', 0.55);
  F.pool(0, 1.8, 3.4, '#ffa050', 0.5);
  F.hooks.push((night, open) => { room.visible = open; shut.visible = !open; });
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Mind House
// Via San Lorenzo 273: the Mind music factory's live club, studios and rehearsal rooms, "dal design industrial" (LiveSicilia, BlogSicilia). No photo of the front
// was found, so it is drawn as an industrial unit of the street: grey render over a concrete plinth, a wide ribbed steel shutter that rolls up on the club at night,
// a black board with MIND HOUSE in white over a magenta strip, gig posters in steel frames, flight cases and a stack of amps by the door, a cable reel.
function mindSign() {
  const [c, g] = canvas(640, 150);
  g.fillStyle = '#0c0c0e'; g.fillRect(0, 0, 640, 150); g.fillStyle = '#e0358a'; g.fillRect(0, 128, 640, 22);
  g.fillStyle = '#f4f4f2'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 86px "Arial Black", Impact, sans-serif'; g.fillText('MIND', 230, 66);
  g.font = '300 58px "Helvetica Neue", Arial, sans-serif'; g.fillText('HOUSE', 480, 70);
  return texOf(c, 4);
}
function* mindWall() {
  const P = yield* wallPaint(8.0, 4.6, { base: '#8e9092', courses: 0, plinth: 0.5, plinthColor: '#6a6a68', speck: 9000, dark: '#4a4c4e', light: '#c8cacc' }), { g } = P;
  for (let u = -4; u < 4; u += 1.0) rectM(P, u, 0.5, 0.02, 4.1, 'rgba(0,0,0,.18)');   // panel joints
  rectM(P, -2.0, 0, 4.0, 3.0, '#121214');                                              // the club's opening (room and shutter cover it)
  for (const px of [-3.6, 2.7]) { rectM(P, px, 0.9, 0.9, 1.3, '#2a2a2c'); rectM(P, px + 0.05, 0.95, 0.8, 1.2, ['#e0358a', '#f2c81e'][px < 0 ? 0 : 1]); rectM(P, px + 0.12, 1.5, 0.66, 0.5, '#111'); }   // poster frames
  for (let i = 0; i < 40; i++) rectM(P, -4 + rnd() * 8, 0.6 + rnd() * 3.8, 0.04 + rnd() * 0.2, 0.02 + rnd() * 0.05, 'rgba(30,30,32,.18)');
  return texOf(P.c);
}
function mindInside() {   // the shutter up: a dark club, a stage with a drum kit under magenta and blue light, a crowd in silhouette
  const [c, g] = canvas(400, 300), gr = g.createLinearGradient(0, 0, 0, 300);
  gr.addColorStop(0, '#0a0610'); gr.addColorStop(0.55, '#2a0e2a'); gr.addColorStop(1, '#4a1a3a'); g.fillStyle = gr; g.fillRect(0, 0, 400, 300);
  for (const [x, col] of [[90, 'rgba(224,53,138,.45)'], [310, 'rgba(60,120,255,.4)']]) { g.fillStyle = col; g.beginPath(); g.moveTo(x - 10, 0); g.lineTo(x + 10, 0); g.lineTo(x + 90, 190); g.lineTo(x - 90, 190); g.fill(); }
  g.fillStyle = '#1a1214'; g.fillRect(60, 150, 280, 40);                                // the stage
  g.fillStyle = '#d8d8d0'; g.beginPath(); g.arc(200, 140, 16, 0, TAU); g.fill(); g.fillStyle = '#c03030'; g.fillRect(170, 130, 60, 20);   // drum kit
  for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(6,4,8,.85)'; g.beginPath(); g.arc(25 + i * 50 + rnd() * 10, 220 + rnd() * 14, 15, 0, TAU); g.fill(); g.fillRect(11 + i * 50, 230, 30, 70); }
  g.fillStyle = '#1a1a1c'; g.fillRect(0, 0, 400, 6); g.fillRect(0, 0, 6, 300); g.fillRect(394, 0, 6, 300);
  return texOf(c);
}
function mindShutter() {
  const [c, g] = canvas(400, 300);
  g.fillStyle = '#7a7e82'; g.fillRect(0, 0, 400, 300);
  for (let m = 0; m < 300; m += 9) { g.fillStyle = 'rgba(0,0,0,.32)'; g.fillRect(0, m + 5, 400, 4); g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, m, 400, 2); }
  g.fillStyle = '#e0358a'; g.fillRect(150, 110, 100, 26); g.fillStyle = '#fff'; g.font = '700 18px Arial'; g.textAlign = 'center'; g.fillText('MIND', 200, 129);   // a sticker
  for (let i = 0; i < 10; i++) { g.fillStyle = ['#e8e2d0', '#e0358a', '#4a8ad0', '#f2c81e'][i % 4]; g.fillRect(rnd() * 370, 180 + rnd() * 100, 16 + rnd() * 20, 10 + rnd() * 14); }
  speck(g, 400, 300, 900, 0.25, '#000', '#d0d2d4');
  return texOf(c);
}
function* buildMindhouse() {
  const F = new Front();
  F.quad(yield* mindWall(), 0, 0, 0.03, 8.0, 4.6, { offset: 2, glow: 0.05 });
  const room = F.quad(yield* P(mindInside), 0, 0, 0.08, 4.0, 3.0, { basic: true }), shut = F.quad(yield* P(mindShutter), 0, 0, 0.11, 4.0, 3.0, { offset: 1 });
  F.box(-2.05, 0, 0.09, 0.1, 3.05, 0.14, '#3a3c3e'); F.box(2.05, 0, 0.09, 0.1, 3.05, 0.14, '#3a3c3e'); F.box(0, 3.0, 0.1, 4.2, 0.3, 0.2, '#4a4c4e');   // steel frame and shutter box
  F.box(0, 3.33, 0.08, 5.8, 1.3, 0.08, '#0c0c0e'); F.quad(yield* P(mindSign), 0, 3.35, 0.13, 5.6, 1.27, { glow: 0.6, offset: 1 });
  F.box(0, 3.3, 0.2, 4.6, 0.04, 0.06, '#e0358a'); F.light(-1.5, 3.3, 0.3, 1.6, '#ff4aa0', 0.7); F.light(1.5, 3.3, 0.3, 1.6, '#ff4aa0', 0.7);   // the magenta strip
  // flight cases, a stack of amps and a cable reel by the door
  F.box(-3.0, 0, 0.7, 1.0, 0.6, 0.6, '#1a1a1c'); F.box(-3.0, 0.6, 0.7, 0.8, 0.5, 0.55, '#202022'); for (const y of [0.05, 0.5]) F.box(-3.0, y, 1.01, 1.02, 0.04, 0.02, '#a8aaac');
  F.box(3.0, 0, 0.6, 0.8, 0.7, 0.45, '#141414'); F.box(3.0, 0.7, 0.6, 0.8, 0.7, 0.45, '#181818'); F.box(3.0, 0.15, 0.84, 0.66, 0.5, 0.02, '#3a3a3a'); F.box(3.0, 0.85, 0.84, 0.66, 0.5, 0.02, '#3a3a3a');
  F.push(new THREE.CylinderGeometry(0.35, 0.35, 0.3, 14).rotateX(Math.PI / 2).translate(2.0, 0.35, 1.6), '#c83030');
  F.light(0, 1.5, 0.4, 3.6, '#c060ff', 0.45); F.pool(0, 1.8, 3.6, '#d070ff', 0.35);
  F.hooks.push((night, open) => { room.visible = open; shut.visible = !open; });
  yield;
  return F.finish();
}

// ---------------------------------------------------------------------------------------------------------------------------------- Castigamatti
// Piazza Aragona 5-6 (docs/pubs.md section 14; photos of the Restaurant Guru and Vinyl World listings, looking only): a faded salmon-pink plaster wall with grey patches, one wide dark
// square-headed doorway with an iron trellis gate, a ceiling of stacked wooden crates inside under red and purple light, a round badge sign ("DOWNTOWN PALERMO, CASTIGAMATTI, 2015", the logo of the
// listings; no photo shows it on the wall, so its place over the door is a guess), a mustard cantilever parasol, vintage armchairs and café tables on the cobbles, a lemon tree in a pot, string lights.
function cgBadge() {
  const [c, g] = canvas(256, 256), cx = 128, cy = 128;
  g.fillStyle = '#f2efe6'; g.beginPath(); g.arc(cx, cy, 124, 0, TAU); g.fill(); g.strokeStyle = '#2b2b2b'; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, 120, 0, TAU); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, 100, 0, TAU); g.stroke();
  g.fillStyle = '#2b2b2b'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 20px "Helvetica Neue", Arial, sans-serif'; g.fillText('DOWNTOWN', cx, 62); g.fillText('PALERMO', cx, 84); g.fillText('2015', cx, 204);
  g.fillStyle = '#7fb89a'; g.fillRect(14, 104, 228, 48); g.fillStyle = '#5e9a7c'; g.fillRect(14, 104, 228, 5); g.fillRect(14, 147, 228, 5);
  g.fillStyle = '#1f2a24'; g.font = '700 31px "Helvetica Neue", Arial, sans-serif'; g.fillText('CASTIGAMATTI', cx, 130);
  return texOf(c, 4);
}
function* cgWall() {
  const P = yield* wallPaint(7.0, 5.2, { base: '#d3a083', courses: 0, plinth: 0.45, plinthColor: '#6c665e', speck: 8000, dark: '#8a5a44', light: '#f2d2bc' }), { g } = P;
  for (let k = 0; k < 16; k++) { const cx = -3.3 + rnd() * 6.6, cy = 0.8 + rnd() * 3.8, r = 0.15 + rnd() * 0.4; g.fillStyle = rnd() < 0.6 ? 'rgba(150,140,126,.8)' : 'rgba(176,118,92,.7)'; g.beginPath(); for (let a = 0; a < 7; a++) { const rr = r * (0.6 + rnd() * 0.6), ang = a / 7 * TAU; g.lineTo(P.x(cx + Math.cos(ang) * rr), P.y(cy + Math.sin(ang) * rr)); } g.closePath(); g.fill(); }
  rectM(P, -1.5, 0, 3.0, 3.1, '#171011');                                                 // the doorway (room and gate cover it)
  for (const u of [-3.2, 2.5]) { rectM(P, u, 0.7, 0.7, 1.0, '#3a2c2a'); rectM(P, u + 0.05, 0.75, 0.6, 0.9, ['#e8d8b0', '#c8dcd0'][u < 0 ? 0 : 1]); }   // two posters
  return texOf(P.c);
}
function cgInside() {   // the doorway open: crate ceiling, patchy dark wall, a wooden bar with the decks, red and purple light
  const [c, g] = canvas(400, 300), gr = g.createLinearGradient(0, 0, 0, 300);
  gr.addColorStop(0, '#2a1410'); gr.addColorStop(0.5, '#3a1626'); gr.addColorStop(1, '#4a2030'); g.fillStyle = gr; g.fillRect(0, 0, 400, 300);
  for (let y = 0; y < 70; y += 14) for (let x = (y / 14 & 1) * 20; x < 400; x += 40) { g.fillStyle = ['#8a6a42', '#a27c4c', '#74583a'][((x + y) / 7 | 0) % 3]; g.fillRect(x, y, 36, 11); }   // stacked crates
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(210,200,190,.3)'; g.beginPath(); g.arc(rnd() * 400, 90 + rnd() * 120, 6 + rnd() * 18, 0, TAU); g.fill(); }   // the peeling patches
  g.fillStyle = 'rgba(255,60,50,.25)'; g.fillRect(0, 70, 400, 150);
  g.fillStyle = '#b88a52'; g.fillRect(60, 190, 280, 50); g.fillStyle = '#d8a868'; g.fillRect(60, 186, 280, 6);   // the wooden bar
  g.fillStyle = '#1a1a1c'; g.fillRect(150, 172, 44, 14); g.fillRect(206, 172, 44, 14);   // two decks
  g.fillStyle = '#e8e8dc'; g.beginPath(); g.arc(300, 40, 12, 0, TAU); g.fill();   // the mirror ball
  g.strokeStyle = '#0c0c0e'; g.lineWidth = 3; for (let x = 6; x < 400; x += 22) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 300); g.stroke(); }   // the trellis
  return texOf(c);
}
function cgGate() {   // closed: a dark steel shutter with stickers and a sprayed tag
  const [c, g] = canvas(400, 300);
  g.fillStyle = '#4e4a48'; g.fillRect(0, 0, 400, 300);
  for (let m = 0; m < 300; m += 9) { g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, m + 5, 400, 4); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, m, 400, 2); }
  g.fillStyle = '#7fb89a'; g.beginPath(); g.arc(200, 130, 36, 0, TAU); g.fill(); g.fillStyle = '#1f2a24'; g.font = '700 14px Arial'; g.textAlign = 'center'; g.fillText('CASTIGAMATTI', 200, 135);
  for (let i = 0; i < 9; i++) { g.fillStyle = ['#e8e2d0', '#e0a050', '#8a5ad0', '#d86a6a'][i % 4]; g.fillRect(rnd() * 370, 190 + rnd() * 90, 14 + rnd() * 20, 10 + rnd() * 14); }
  speck(g, 400, 300, 800, 0.25, '#000', '#c8c4c0');
  return texOf(c);
}
function* buildCastigamatti() {
  const F = new Front();
  F.quad(yield* cgWall(), 0, 0, 0.03, 7.0, 5.2, { offset: 2, glow: 0.06 });
  const room = F.quad(yield* P(cgInside), 0, 0, 0.08, 3.0, 3.1, { basic: true }), shut = F.quad(yield* P(cgGate), 0, 0, 0.11, 3.0, 3.1, { offset: 1 });
  F.box(-1.55, 0, 0.09, 0.1, 3.15, 0.14, '#3a2e2a'); F.box(1.55, 0, 0.09, 0.1, 3.15, 0.14, '#3a2e2a'); F.box(0, 3.1, 0.09, 3.2, 0.12, 0.14, '#3a2e2a');   // the frame
  F.quad(yield* P(cgBadge), 0, 3.3, 0.16, 1.85, 1.85, { alpha: true, glow: 0.5, offset: 1 });   // the round badge over the door
  F.light(-1.1, 2.9, 0.4, 1.6, '#ff6a50', 0.6); F.light(1.1, 2.9, 0.4, 1.6, '#c070ff', 0.5); F.light(0, 1.5, 0.4, 3.0, '#ff7a60', 0.45);
  // a mustard cantilever parasol on the left, vintage armchairs and round café tables, a lemon tree in a pot
  F.cyl(-3.3, 0, 1.6, 0.04, 2.6, '#3a3a3a', 6); F.push(new THREE.ConeGeometry(1.7, 0.4, 4).rotateY(Math.PI / 4).translate(-3.3, 2.75, 1.6), '#d9a92a');
  for (const [tx, tz] of [[-2.6, 2.4], [1.8, 2.0], [3.0, 3.0]]) { F.table(tx, tz, 0.4, 0.72, '#4a3a2c', '#9a7448'); F.chair(tx - 0.7, tz + 0.1, Math.PI / 2, '#6a4a30'); F.chair(tx + 0.7, tz + 0.1, -Math.PI / 2, '#6a4a30'); yield; }
  for (const [ax, az, ry] of [[-0.9, 3.0, 0.3], [0.5, 3.4, -0.4]]) { F.box(ax, 0.25, az, 0.8, 0.5, 0.75, '#ece3d0'); F.box(ax, 0.75, az - 0.3, 0.8, 0.55, 0.14, '#ece3d0'); F.box(ax - 0.45, 0.4, az, 0.1, 0.25, 0.75, '#5a3c24'); F.box(ax + 0.45, 0.4, az, 0.1, 0.25, 0.75, '#5a3c24'); }
  F.cyl(3.6, 0, 0.9, 0.3, 0.45, '#a8643c', 10, 0.22); F.cyl(3.6, 0.4, 0.9, 0.04, 1.2, '#5a4026', 5); F.push(new THREE.SphereGeometry(0.62, 9, 7).translate(3.6, 1.9, 0.9), '#4f8a3a'); F.push(new THREE.SphereGeometry(0.07, 5, 4).translate(3.4, 1.75, 1.15), '#f0d040');
  F.pool(0, 2.0, 3.6, '#ff8060', 0.45);
  F.hooks.push((night, open) => { room.visible = open; shut.visible = !open; });
  yield;
  return F.finish();
}

// Beta, Via Malta. Trace the linked letterforms from the owner's mark.
function betaMark(g,x,y,w) {
  g.save();
  g.translate(x-w/2,y); g.scale(w/550,w/550);
  g.strokeStyle=g.fillStyle='#fff2d6'; g.lineWidth=30;
  g.beginPath();
  g.moveTo(15,0); g.lineTo(15,204);
  g.arc(102,204,87,Math.PI,-Math.PI/2,true);
  g.moveTo(275,291); g.arc(275,204,87,Math.PI/2,Math.PI*2);
  g.lineTo(275,204);
  g.moveTo(362,0); g.lineTo(362,204);
  g.arc(449,204,87,Math.PI,Math.PI/2,true);
  g.moveTo(362,204); g.arc(449,204,87,Math.PI,2*Math.PI);
  g.lineTo(536,305); g.moveTo(362,48); g.lineTo(448,48); g.stroke();
  g.font='28px Arial'; g.textAlign='center';
  g.fillText('C O C K T A I L S   —   L A B O R A T O R Y',275,385,550);
  g.restore();
}

// One strip for all four panes. Each bay has its own view into the bar.
function* betaGlass(open) {
  const [c,g]=open?canvas(1024,448):canvas(512,224);
  if(!open)g.scale(.5,.5);
  const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  function neon(x,y,w,h,color) {
    g.shadowColor=color; g.shadowBlur=18; rect(x-2,y-2,w+4,h+4,color);
    g.shadowBlur=7; rect(x,y,w,h,'#fffaff'); g.shadowBlur=0;
  }
  for(let i=0;i<4;i++){
    g.save(); g.translate(i*256,0);
    g.beginPath(); g.rect(0,0,256,448); g.clip();
    const sky=g.createLinearGradient(0,0,60,448);
    sky.addColorStop(0,'#10101e'); sky.addColorStop(.45,open?'#43304c':'#485161'); sky.addColorStop(1,'#171421');
    rect(0,0,256,448,sky);
    if(open){
      if(i===2){
        rect(30,96,226,270,'#24172b');
        neon(54,216,2,96,'#ec294e'); neon(120,216,2,96,'#465cff'); neon(183,216,2,96,'#ff3050');
        rect(0,369,256,7,'#a18a9d'); rect(21,376,7,67,'#110f17');rect(221,376,7,67,'#110f17');
      }else{
        const end=i===3?128:256;
        shelves(g,2,135,end,135,3,i===3?8:15);
        rect(0,292,end,117,'#161521');rect(0,286,end,6,'#d8c8af');
        if(i===3){
          rect(128,60,128,350,'#160e1d');
          const glow=g.createRadialGradient(185,65,4,185,70,120);
          glow.addColorStop(0,'#78eaff');glow.addColorStop(1,'#442663');
          rect(128,60,128,84,glow);neon(169,218,42,2,'#ffd495');
          for(let j=0;j<4;j++){
            const y=166+j*14;
            rect(182,y,7,2,'#9cd4fc');
          }
          neon(169,219,2,40,'#ff918a');neon(210,219,2,40,'#ff918a');
          rect(169,259,44,2,'#ffd495');
          rect(130,324,126,120,'#716070');rect(153,397,74,18,'#312332');
        }
        for(let j=i===0?6:0;j<(i===3?5:12);j++){
          const x=j*22, tube=g.createLinearGradient(x,0,x+22,0);
          tube.addColorStop(0,'#321d44');tube.addColorStop(.45,i===1?'#c2deff':'#ff385c');tube.addColorStop(1,'#514489');
          rect(x,70,21,66+(j%4)*12,tube);
        }
        if(i===1){
          // A dark flag above the posted hours, and a clear path past the bar.
          rect(149,90,87,64,'#202449');
          g.textAlign='center'; g.fillStyle='#cfddfa'; g.font='46px sans-serif';
          g.fillText('☠︎',193,140); g.textAlign='start';
          rect(7,175,116,113,'#251a2e');
          rect(7,287,116,117,'#111020');
          rect(7,404,116,44,'#93828e');rect(34,420,80,19,'#493c3c');
          rect(174,211,65,39,'#cf9345');g.font='bold 11px Arial';g.fillStyle='#20192a';g.fillText('ORARIO',183,225);
          for(let j=0;j<3;j++)rect(180,230+5*j,52,1,'#784730');
        }
        if(i===0){
          for(let j=0;j<3;j++)rect(121+j*37,218+j*3,32,56-j*4,['#bfc4ce','#ac9184','#e8dcc0'][j]);
          for(let j=0;j<3;j++){
            const y=225+j*3;
            rect(125+j*37,y,24,3,'#493044');
            for(let k=0;k<4;k++)rect(125+j*37,y+8+4*k,21-2*k,1,'#534951');
            rect(132+j*37,y+25,10,9,'#a4574c');
          }
          rect(81,245,26,41,'#bb5265');
          rect(86,252,16,6,'#ede4da');
          rect(27,355,192,6,'#775259');
          rect(116,361,8,79,'#0b0a0c');
          rect(115,333,10,22,'#98b1a8');
        }
        if(i<2){
          g.shadowBlur=12;g.shadowColor=i?'#00ffb6':'#587aff';
          g.font='italic 31px cursive';g.fillStyle='#caffff';g.fillText(i?'♫':'Stoli',31,266);g.shadowBlur=0;
        }
      }
      if(i<3){
        neon(62,62,132,2,'#4155ff');
        const haze=g.createRadialGradient(121,65,1,121,65,110);
        haze.addColorStop(0,'#576eff66');haze.addColorStop(1,'#586aff00');
        rect(8,60,240,124,haze);
      }
    }else{
      for(let j=68;j<448;j+=8)rect(0,j,256,2,'#212536');
    }
    const reflection=g.createLinearGradient(0,0,243,53);
    reflection.addColorStop(0,'#b9ddff03');reflection.addColorStop(.33,open?'#c5ddff28':'#bfdafc55');reflection.addColorStop(.34,'#ffffff06');reflection.addColorStop(1,'#fff4de18');
    rect(0,60,256,388,reflection);
    rect(0,0,256,52,'#17141d');rect(0,52,256,8,'#070812');
    for(const x of [0,248])rect(x,0,8,448,'#100f17');
    if(i===1||i===3){rect(125,60,7,388,'#100e15');rect(119,251,3,53,'#bdad94');}
    if(i===3){
      g.font='bold 13px Arial';g.textAlign='center';g.fillStyle='#ffe5b6';
      g.fillText('LASCIATE OGNI PREGIUDIZIO',128,24);
      g.fillText("VOI CH’ENTRATE",128,41);
    }
    betaMark(g,i===3?69:i===1?72:128,i===3?183:134,i===3?77:i===1?111:126);
    g.restore(); yield;
  }
  return texOf(c);
}

// w279883051. The middle of the three Via Malta bays is the origin.
// The single entrance on Piazza Borsa faces left around the corner.
const BETA_CORNER = -5.05, BETA_SIDE = -2.3;
function betaPanels(F,map,panels,basic=false) {
  const mesh=F.quad(map,0,0,0,1,1,{basic});
  const pos=[],uv=[],idx=[];
  for(const [side,x,y,z,w,h,u,v] of panels){
    const n=pos.length/3;
    for(const dx of [-w/2,w/2]){
      for(const dy of [0,h]){
        if(side)pos.push(BETA_CORNER-z,y+dy,x+dx);
        else pos.push(x+dx,y+dy,z);
        uv.push(dx<0?u:v,dy?1:0);
      }
    }
    idx.push(n,n+2,n+1,n+1,n+2,n+3);
  }
  mesh.position.set(0,0,0);
  const geo=mesh.geometry;
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.deleteAttribute('normal');geo.setIndex(idx);geo.computeVertexNormals();
  return mesh;
}

// Share corners on the small metal fittings and foliage for softer
// lighting. The solid batch has no UV seams to preserve.
function softenBetaPart(g) {
  const p=g.attributes.position, vertices=[], ids=[], corners=new Map();
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const key=x+','+y+','+z;
    if(!corners.has(key)){
      corners.set(key,vertices.length/3);
      vertices.push(x,y,z);
    }
    ids.push(corners.get(key));
  }
  const result=new THREE.BufferGeometry();
  result.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  result.setIndex(g.index?Array.from(g.index.array,i=>ids[i]):ids);
  result.computeVertexNormals();
  return result;
}

function* buildBeta(){
  const F=new Front(), wall=yield* wallPaint(14.4,4.5,{px:60,base:'#efd29b',plinth:.84,plinthColor:'#aa9785',speck:9500});
  const ink='#201e27', bone='#ceaf84';
  for(const y of [4.13,4.18,4.21])rectM(wall,-7.2,y,14.4,.018,'#534439');
  for(const x of [-5.55,-2.25,1.05,5.1]){
    rectM(wall,x-1.17,0,2.34,3.76,'#986e48');
    rectM(wall,x-1.13,0,2.26,3.72,ink);
    rectM(wall,x-1.27,3.72,2.54,.15,'#aa885a');
  }
  betaPanels(F,texOf(wall.c),[[false,-.06,0,.08,10.14,4.5,0,10/14.4],[true,-2.16,0,.08,4.48,4.5,10/14.4,1]]);
  const bays=[-3.3,0,3.3];
  const panes=[...bays,BETA_SIDE].map((x,i)=>[i===3,x,.07,.12,2.15,3.58,(256*i+1)/1024,(256*i+255)/1024]);
  const lit=betaPanels(F,yield* betaGlass(true),panes,true);
  const shut=betaPanels(F,yield* betaGlass(false),panes);
  const sideStart=F.parts.length;
  F.box(0,0,.21,2.28,.09,.4,'#998779');
  F.box(1.57,3.29,.28,.78,.64,.39,'#c9bfaa');
  F.push(new THREE.CircleGeometry(.25,12).translate(1.51,3.62,.482),'#504c49');
  for(let i=-2;i<=2;i++) F.box(1.51,3.61+i*.076,.49,.46,.012,.02,'#afa38e');
  for(const {g} of F.parts.slice(sideStart))g.rotateY(-Math.PI/2).translate(BETA_CORNER,0,BETA_SIDE);
  for(const x of bays){
    F.box(x,3.77,.21,2.55,.11,.25,bone);
    F.box(x,0,.18,2.3,.075,.28,'#948376');
    for(const s of [-1,1])F.box(x+1.1*s,0,.14,.075,3.72,.13,ink);
  }
  for(const x of [-1.65,1.65]){
    F.box(x,0,.54,.88,.38,.64,'#493c36');
    F.cyl(x,.37,.54,.037,1.14,'#694331',5);
    for(let j=0;j<3;j++)F.push(new THREE.IcosahedronGeometry(.39).translate(x+.15*Math.sin(j*3.8),1.22+.24*j,.54),['#293729','#3e5036','#586942'][j]);
  }
  for(const x of [-3.35,3.27]){
    const first = F.parts.length;
    F.box(x,.74,1.04,.72,.04,.72,'#423848');
    F.box(x,0,1.04,.06,.74,.06,ink);
    F.box(x,0,1.04,.44,.035,.44,ink);
    F.cyl(x,.78,1.04,.05,.14,'#9db2a5',5);
    F.push(new THREE.IcosahedronGeometry(.067).translate(x,.95,1.04),'#6e853c');
    F.fixture(first,'table',x,1.04,.36,1);
    for(const s of [-1,1])F.chair(x+s*.61,1.04,-s*1.45);
    yield;
  }
  for(const part of F.parts){
    if(part.g.type==='BoxGeometry'||part.g.type==='IcosahedronGeometry')part.g=softenBetaPart(part.g);
  }
  const pool=F.pool(0,.84,2.2,'#6e5aff',.55);
  pool.scale.x=2;
  F.hooks.push((night,open)=>{lit.visible=open;shut.visible=!open;pool.visible=open&&night>0;});
  return F.finish();
}

const BUILDERS = { beta: buildBeta, castigamatti: buildCastigamatti, krust: buildKrust, whisky: buildWhisky, taverna: buildTaverna, punkfunk: buildPunkfunk, wdmagione: buildWdMagione, lizard: buildLizard, monkey: buildMonkey, sanlorenzo: buildSanlorenzo, polacco: buildPolacco, drunks: buildDrunks, mindhouse: buildMindhouse };

function trimCanvas(texture) {
  texture.image.width = texture.image.height = 1;
}

// A restore can arrive halfway through painting another front. Replay
// one step at a time without advancing that front's random stream.
function* replay(builder, seed) {
  const it = builder();
  for (;;) {
    const saved = paintSeed;
    let step;
    try {
      paintSeed = seed;
      step = it.next();
      seed = paintSeed;
    } finally { paintSeed = saved; }
    if (step.done) return step.value;
    yield;
  }
}

export function* buildFrontIter(kind, restoreSeed) {
  const b = BUILDERS[kind]; if (!b) return null;
  const seed = restoreSeed ?? paintSeed;
  const F = yield* (restoreSeed === undefined ? b() : replay(b, seed));
  return {
    group: F.group, update: (n, o, t) => F.update(n, o, t), dispose: () => F.dispose(),
    trimAfterUpload: () => F.trimAfterUpload(),
    showFurniture: (grid,visible) => F.showFurniture(grid,visible),
    rebuild: () => buildFrontIter(kind, seed)
  };
}
export function buildFront(kind) { for (const it = buildFrontIter(kind); ;) { const r = it.next(); if (r.done) return r.value; } }   // all at once
