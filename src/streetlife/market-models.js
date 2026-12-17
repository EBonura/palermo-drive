import * as THREE from 'three';
import { marketTiles as T, marketUV } from '../props/furniture.js';

const C = h => new THREE.Color(h), WHITE = C('#ffffff');

// ------------------------------------------------------------------ geometry builder (convex solids wind away from their centre)
class G {
  constructor(textured = true) { this.index = []; this.gindex = []; this.textured = textured; this.p = []; this.c = []; this.gp = []; this.gc = []; this.uv = []; this.guv = []; this.on = false; this.tile = T.WOOD; this.produce = null; }   // gp, gc: the goods (crates, heaps, trays), apart from the frame, so a smashed stall can spill them
  v(a, col, k) { const p = this.on ? this.gp : this.p, c = this.on ? this.gc : this.c; p.push(a[0], a[1], a[2]); c.push(col.r * k, col.g * k, col.b * k); }
  face(col, vs, k = 1, ctr = null, coords = null) {
    const original = vs;
    if (ctr) {
      const [a, b, c] = vs, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const mx = (a[0] + b[0] + c[0]) / 3 - ctr[0], my = (a[1] + b[1] + c[1]) / 3 - ctr[1], mz = (a[2] + b[2] + c[2]) / 3 - ctr[2];
      if (nx * mx + ny * my + nz * mz < 0) vs = vs.slice().reverse();
    }
    // Only share vertices inside a face. Preserve hard edges and UV seams,
    // including when the market splits a table into two independent meshes.
    const start = (this.on ? this.gp : this.p).length/3;
    const indices = this.on ? this.gindex : this.index;
    for (let i=1;i<vs.length-1;i++) indices.push(start,start+i,start+i+1);
    if (!this.textured) {
      for (const a of vs) this.v(a,col,k);
      return;
    }
    const uv = this.on ? this.guv : this.uv;
    const tile = this.tile;
    const gain = tile === T.LEAF ? 1.9 : 255/185;
    // Corners follow the original face winding, even if the normal was reversed.
    for (const a of vs) {
      this.v(a, col, k * gain);
      const ix = original.indexOf(a);
      if (coords) { marketUV(uv,tile,...coords[ix]); continue; }
      const u = ix === 1 || ix === 2 ? 1 : 0;
      const v = ix < 2 ? 0 : 1;
      const t = ctr && original[0][1] < original[2][1] ? 1-v : v;
      // Around six pieces across one tray. Crop the side faces to the
      // height of the heap instead of crushing eight rows into its edge.
      if (tile === T.FRUIT || tile === T.LEAF) {
        const side = original[0][1] !== original[2][1];
        const row = side ? .23 : .6;
        const offset = (.5 + .48*Math.sin(ctr[0]*37+ctr[2]*13)) * (1-row);
        marketUV(uv, tile, u, offset+row*t);
      } else marketUV(uv, tile, u, tile === T.WOOD ? .25+.75*t : t);
    }
  }
  // box x0..x1, y0..y1, z0..z1 (no bottom unless bot)
  box(x0, y0, z0, x1, y1, z1, col, bot = false) {
    const saved = this.tile;
    const crate = saved === T.CRATE || (this.on && (col === WOOD || col === WOODD));
    this.tile = crate ? T.BASKET : col === POLE ? T.PAINT : col === CLOTH ? T.CANVAS : saved;
    const ctr = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    this.face(col, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], 1, ctr);
    if (crate) this.tile = T.CRATE;
    this.face(col, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 0.84, ctr);
    this.face(col, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], 0.7, ctr);
    this.face(col, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], 0.78, ctr);
    this.face(col, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], 0.74, ctr);
    if (bot) this.face(col, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], 0.5, ctr);
    this.tile = saved;
    return this;
  }
  // a heap: box-like frustum from the bottom rectangle to a smaller top rectangle
  heap(x0, z0, x1, z1, y0, y1, col, top = 0.55) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2 * top, hz = (z1 - z0) / 2 * top, ctr = [cx, (y0 + y1) / 2, cz];
    const b = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], t = [[cx - hx, y1, cz - hz], [cx + hx, y1, cz - hz], [cx + hx, y1, cz + hz], [cx - hx, y1, cz + hz]];
    const saved = this.tile;
    this.tile = this.produce ?? T.STONE;
    this.face(col, t, 1.05, ctr);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face(col, [b[i], b[j], t[j], t[i]], i % 2 ? 0.8 : 0.9, ctr); }
    this.tile = saved;
    return this;
  }
  // a bulb: small octahedron
  bulb(x, y, z, r, col) {
    const p = [[x + r, y, z], [x - r, y, z], [x, y + r, z], [x, y - r, z], [x, y, z + r], [x, y, z - r]];
    for (const [a, b, c] of [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [4, 3, 0], [1, 3, 4], [5, 3, 1], [0, 3, 5]]) this.face(col, [p[a], p[b], p[c]], 1, [x, y, z]);
    return this;
  }
  geo(part) {   // the whole model, or only its 'frame' or its 'goods'
    const g = new THREE.BufferGeometry(), p = part === 'frame' ? this.p : part === 'goods' ? this.gp : this.p.concat(this.gp), c = part === 'frame' ? this.c : part === 'goods' ? this.gc : this.c.concat(this.gc);
    g.setIndex(part === 'frame' ? this.index : part === 'goods' ? this.gindex :
      this.index.concat(this.gindex.map(i => i+this.p.length/3)));
    if (this.textured) g.setAttribute('uv',new THREE.Float32BufferAttribute(part === 'frame' ? this.uv : part === 'goods' ? this.guv : this.uv.concat(this.guv), 2));
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals();
    return g;
  }
}

export { G as MarketGeometry };

// ------------------------------------------------------------------ the models (front of the table is +z, y up, 2.2 m wide)
const WOOD = C('#a98a5a'), WOODD = C('#6b5238'), POLE = C('#5d5a55'), CLOTH = C('#efe9d8');
function base(g, top = WOOD) {   // trestle table and the four poles of the frame (the canopy is a separate model)
  g.box(-1.05, 0.74, -0.42, 1.05, 0.8, 0.42, top);
  g.box(-0.98, 0, -0.34, -0.9, 0.74, 0.34, WOODD); g.box(0.9, 0, -0.34, 0.98, 0.74, 0.34, WOODD);
  for (const [x, z, h] of [[-1.12, 0.55, 2.1], [1.12, 0.55, 2.1], [-1.12, -1.0, 2.55], [1.12, -1.0, 2.55]]) g.box(x - 0.025, 0, z - 0.025, x + 0.025, h, z + 0.025, POLE);
}
const crate = (g, x, z, y = 0.8, w = 0.3, d = 0.22, h = 0.12) => g.box(x - w, y, z - d, x + w, y + h, z + d, WOOD);
// what each kind of table sells, in the colours of its heaps (the lumps that spill when it is smashed use them too)
const FRUIT = ['#e8841a', '#e8d02a', '#c8301c', '#6e9a3a', '#e8a060', '#d8561c'], VEG = ['#4f8a2c', '#8ab030', '#b82a1c', '#4a2060', '#e07818', '#6a8a4a', '#9a3a18', '#3e7a3c'];
const FISH = ['#b8c4cc', '#6c8ca8', '#d8604a', '#e8a8a0', '#8aa0b0', '#c8d4da'], MEAT = ['#8a3a2c', '#c46a58', '#7a2c24', '#b85a48', '#9a4a38', '#d8b0a0', '#e6c866'], MISC = ['#c8601c', '#e8c030', '#8a3820', '#5a6a2c', '#2a2220', '#c8b078'];
export const LOOT = [FRUIT, VEG, FISH, MEAT, MISC].map(l => l.map(C)), LUMP = [0.4, 0.45, 0.55, 0.6, 0.5];   // lump colours and sizes (times a bag of rubbish) per kind
// each model is a G: the frame (table and poles, what holds the awning) and the goods (g.on) are kept apart, drawn together until the stall is smashed
function fruit() {
  const g = new G(); base(g); g.on = true; g.produce = T.FRUIT;
  let i = 0; for (const z of [-0.16, 0.2]) for (const x of [-0.7, 0, 0.7]) { crate(g, x, z); g.heap(x - 0.27, z - 0.19, x + 0.27, z + 0.19, 0.92, 1.06, C(FRUIT[i++ % 6]), 0.85); }
  g.box(-0.9, 0, -0.95, -0.45, 0.28, -0.6, WOOD); g.box(-0.9, 0.28, -0.95, -0.45, 0.56, -0.6, WOODD);   // empty crates stacked behind
  return g;
}
function veg() {
  const g = new G(); base(g); g.on = true; g.produce = T.LEAF;
  let i = 0; for (const z of [-0.16, 0.2]) for (const x of [-0.7, 0, 0.7]) { crate(g, x, z); g.heap(x - 0.27, z - 0.19, x + 0.27, z + 0.19, 0.92, 1.08, C(VEG[(i++ * 3) % 8]), 0.9); }
  g.box(0.5, 0, -0.95, 0.95, 0.3, -0.55, WOOD); g.heap(0.52, -0.93, 0.93, -0.57, 0.3, 0.46, C('#6a8a4a'), 0.8);
  return g;
}
// Sloping trays of fish on ice and a raised swordfish head. Use the same
// front orientation as the booth, so the painted lettering reads from the lane.
function fish() {
  const g = new G(); base(g, C('#c8ccd0')); g.on = true;
  g.tile = T.PAINT;
  g.box(-.98,.8,-.4,.98,.92,.4,C('#cedce0'));
  for (let j=0;j<3;j++) {
    const x=-.94+j*.64;
    g.tile = T.PAINT;
    g.box(x,.92,-.37,x+.6,.97,.37,C('#c9d9e1'));
    for (let row=0;row<2;row++) {
      const z=-.36+.36*row, h=1.09-.06*row;
      g.tile = (j+row)%3 ? T.SILVER : T.RED;
      g.face(WHITE,[[x,h,z],[x+.6,h,z],[x+.6,h-.06,z+.36],[x,h-.06,z+.36]],1,[x,.9,z]);
      g.tile = T.PAINT;
      for (const a of [x,x+.6]) {
        const side=[[a,h,z],[a,h-.06,z+.36]];
        if (!row) side.push([a,.97,z+.36]);
        side.push([a,.97,z]);
        g.face(C('#d8e6ec'),side,.9,[x+.3,1,z]);
      }
    }
  }
  // Cut end, dark back, pale jaw and the bill, pointing to the right.
  const a=[-.42,1.07,.04], b=[.25,1.07,-.035], c=[.25,1.19,-.035], d=[-.42,1.4,.04];
  const e=[-.42,1.07,-.34], f=[.25,1.07,-.22], h=[.25,1.19,-.22], i=[-.42,1.4,-.34];
  g.tile = T.SWORDFISH;
  g.face(WHITE,[d,c,b,a],1,[0,1.15,-.1]);
  g.face(WHITE,[i,h,f,e],.85,[0,1.15,-.1]);
  g.tile = T.PAINT;
  g.face(C('#355473'),[i,h,c,d],1,[0,1.1,-.1]);
  g.face(C('#df927e'),[e,i,d,a],1,[0,1.1,-.1]);
  g.face(C('#8699ab'),[b,c,h,f],1,[0,1.1,-.1]);
  const tip=[.98,1.32,-.13], jaw=[.25,1.11,-.13], middle=[.36,1.16,-.13];
  for (const side of [[c,h],[h,jaw],[jaw,c]]) g.face(C('#46647c'),[...side,tip],1,middle);
  g.on=false; g.box(-1,.8,.4,1,.91,.44,C('#abb9c1'));
  g.tile = T.BOARD;
  g.face(WHITE,[[-.93,1.12,.42],[-.43,1.12,.42],[-.43,.9,.45],[-.93,.9,.45]],1,[-.65,1,0]);
  return g;
}
function meat() {
  const g = new G(); base(g,CLOTH);
  g.box(-1.12,1.98,.5,1.12,2.02,.56,POLE); g.on=true;
  // Salami in string netting. Keep the bottom and top visibly tied.
  g.tile=T.SALAMI;
  for (let j=0;j<6;j++) {
    const x=-.95+j*.38, y=1.56-j%3*.11, col=C(j%2?'#ffd6ad':'#f4e3cc');
    const ring=(r,h)=>[[x-r,h,.46],[x+r,h,.46],[x+r,h,.6],[x-r,h,.6]];
    const lo=ring(.088,y+.065), hi=ring(.069,1.88);
    // A shared point at each tied end avoids an extra ring and closing cap.
    const bottom=[x,y,.53], top=[x,2,.53], centre=[x,1.83,.53];
    for(let l=0;l<4;l++){
      const m=(l+1)%4;
      g.face(col,[bottom,lo[l],lo[m]],.68,centre);
      g.face(col,[lo[l],lo[m],hi[m],hi[l]],1,centre,[[0,0],[0,1],[1,1],[1,0]]);
      g.face(col,[hi[l],hi[m],top],.68,centre);
    }
  }
  g.tile=T.PAINT; g.box(-.92,.8,-.3,-.08,.91,.31,C('#ebdbcd'));
  for(const x of [-.9,-.1]) g.face(C('#c45c49'),[[x,.91,-.28],[x,1.03,-.28],[x,.91,.29]],.8,[-.5,.9,0]);
  g.tile=T.CUTS;
  g.face(WHITE,[[-.9,1.03,-.28],[-.1,1.03,-.28],[-.1,.91,.29],[-.9,.91,.29]],1,[-.5,.8,0]);
  for(let j=0;j<3;j++){
    const x=.17+j*.325,z=j===1?-.065:.06,y=.93+(j%2)*.08;
    const coords=Array.from({length:8},(_,k)=>[.5+.5*Math.cos(k*Math.PI/4),.5+.5*Math.sin(k*Math.PI/4)]);
    const rim=coords.map(([u,v])=>[x+(u-.5)*.31,y,z+(v-.5)*.31]);
    g.tile=T.CHEESE; g.face(WHITE,rim,1,[x,.8,z],coords);
    g.tile=T.RIND;
    for(let k=0;k<8;k++){
      const a=rim[k],b=rim[(k+1)%8];
      g.face(WHITE,[a,b,[b[0],.8,b[2]],[a[0],.8,a[2]]],.95,[x,.85,z]);
    }
  }
  return g;
}
function misc() {
  const g = new G(); base(g, C('#8b7455')); g.on = true; g.produce = T.FRUIT;
  const heaps = MISC;
  let i = 0; for (const x of [-0.75, -0.25, 0.25, 0.75]) { g.box(x - 0.2, 0.8, -0.3, x + 0.2, 0.9, 0.3, C('#e8e4d8')); g.heap(x - 0.19, -0.29, x + 0.19, 0.29, 0.9, 1.04, C(heaps[i++ % 6]), 0.9); }
  g.produce = T.CANVAS;
  for (const [x, c] of [[-0.55, '#c8b078'], [0, '#b8a068'], [0.55, '#d0bc84']]) { g.heap(x - 0.25, -0.95, x + 0.25, -0.55, 0, 0.55, C(c), 0.7); }   // sacks standing behind
  g.produce = T.FRUIT;
  g.box(-1.05, 0, 0.5, -0.62, 0.35, 0.8, WOOD); g.heap(-1.03, 0.52, -0.64, 0.78, 0.35, 0.5, C('#5a6a2c'), 0.85);                    // a tub of olives on the ground
  return g;
}
const AW = [['#c4281f', '#f4f0e6'], ['#2b7a45', '#f4f0e6'], ['#2a5aa0', '#f4f0e6'], ['#e0a820', '#f4f0e6']];
function awning(pair, hem = null) {   // striped canopy, sloping from the back (high) to the front (low), a valance on the front edge
  const g = new G(), n = 10, W = 2.6, zb = -1.1, yb = 2.6, zf = 0.8, yf = 2.08, ca = C(AW[pair][0]), cb = C(AW[pair][1]);
  g.tile = T.CANVAS;
  for (let i = 0; i < n; i++) {
    const x0 = -W / 2 + W * i / n, x1 = -W / 2 + W * (i + 1) / n, c = i % 2 ? cb : ca;
    g.face(c, [[x0, yb, zb], [x1, yb, zb], [x1, yf, zf], [x0, yf, zf]], 1);
    if (hem === null) g.face(c, [[x0, yf, zf], [x1, yf, zf], [x1, yf - 0.22, zf + 0.02], [x0, yf - 0.22, zf + 0.02]], 0.82);
  }
  if (hem !== null) {
    // One continuous printed strip in place of ten slats. The lamps sit in front.
    g.tile = T.HEM + hem;
    g.face(WHITE, [[-1.3,yf,zf],[1.3,yf,zf],[1.3,yf-.24,zf-.02],[-1.3,yf-.24,zf-.02]]);
    // A plain inner fold stops the lettering reading backwards from
    // underneath the stall. Both sides still share one instanced draw.
    g.tile = T.CANVAS;
    g.face(ca, [[-1.3,yf,zf-.012],[1.3,yf,zf-.012],[1.3,yf-.24,zf-.032],[-1.3,yf-.24,zf-.032]], .82);
  }
  g.face(ca, [[-W / 2, yb, zb], [-W / 2, yf, zf], [-W / 2, yb - 0.3, zb]], 0.6); g.face(ca, [[W / 2, yb, zb], [W / 2, yb - 0.3, zb], [W / 2, yf, zf]], 0.6);
  return g.geo();
}
function tarp() {   // one plain sheet, tinted per instance, slack in the middle
  const g = new G(), W = 2.7, zb = -1.15, yb = 2.62, zf = 0.85, yf = 2.0, c = WHITE;
  g.tile = T.CANVAS;
  g.face(c, [[-W / 2, yb, zb], [0, yb - 0.05, zb], [0, yf - 0.1, zf], [-W / 2, yf, zf]], 1);
  g.face(c, [[0, yb - 0.05, zb], [W / 2, yb + 0.04, zb], [W / 2, yf + 0.06, zf], [0, yf - 0.1, zf]], 0.92);
  g.face(c, [[-W / 2, yf, zf], [0, yf - 0.1, zf], [0, yf - 0.34, zf], [-W / 2, yf - 0.24, zf]], 0.78); g.face(c, [[0, yf - 0.1, zf], [W / 2, yf + 0.06, zf], [W / 2, yf - 0.16, zf], [0, yf - 0.34, zf]], 0.74);
  return g.geo();
}
function bulbs() {
  const g = new G(false), c = C('#fff0bc');
  for (const x of [-0.9, -0.3, 0.3, 0.9]) g.bulb(x, 1.92, 0.82, 0.05, c);
  g.box(-1.0, 2.0, 0.8, 1.0, 2.01, 0.82, C('#222222'));   // the wire
  return g.geo();
}
function crates() {   // a pile of empty and full crates on the ground beside the stall
  const g = new G(); g.tile = T.CRATE; g.produce = T.FRUIT; const c1 = WOOD, c2 = C('#8f7448');
  for (const [x, z, n] of [[0, 0, 3], [0.62, 0.05, 2]]) for (let k = 0; k < n; k++) { g.box(x - 0.28, k * 0.2, z - 0.2, x + 0.28, k * 0.2 + 0.19, z + 0.2, k % 2 ? c2 : c1); }
  g.heap(0.34, -0.15, 0.9, 0.25, 0.4, 0.5, C('#e8841a'), 0.85);
  return g.geo();
}

// A minority of awnings carry the market name. Use each market's existing
// striped instance batch so the sign comes away with the stall on impact.
export function marketCloth(id, aw) {
  const hem = { ballaro:0, vucciria:1, capo:2 }[id];
  if (hem == null) return aw;
  const local = aw.slice();
  local[1] = awning([0,2,1][hem], hem);
  return local;
}

export function marketModels() {
  return {
    bodies: [fruit(), veg(), fish(), meat(), misc()],
    parts: { tarp: tarp(), bulbs: bulbs(), crates: crates(), aw: AW.map((_,i)=>awning(i)) }
  };
}
