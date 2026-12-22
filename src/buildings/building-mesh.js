import { compactIds, compactUnit16 } from '../render/compact.js';

// Plaster and shop tints can exceed white. Store half their linear value
// and use the atlas material's diffuse multiplier to restore it. This also
// works when a mesh falls back to float for negative or extra-bright tints.
export const FACADE_TINT_SCALE = 2;

// Pack before the worker transfer. Leave positions and tiled UVs exact
// so adjoining walls meet and shops keep the same floor(uv) selection.
export function packBuildingBuffers({P,N,C,U,I,L}) {
  return {P, N:compactUnit16(N,true), C:compactUnit16(C,false), U, L:compactIds(L), I};
}

const freeGeometry = [];
const PAGE_VERTICES = 2048;
function takeGeometry() {
  const cap = PAGE_VERTICES;
  // Triangles write three indices per three vertices, quads six per four.
  return freeGeometry.pop() || {
    first: 0, count: 0, ni: 0,
    P: new Float32Array(cap * 3), N: new Float32Array(cap * 3), C: new Float32Array(cap * 3),
    U: new Float32Array(cap * 2), L: new Float32Array(cap), I: new Uint32Array(cap * 3 / 2),
  };
}
// These corners live only for a synchronous q() call. Keep the source
// precision for the winding test, then round once in the vertex buffer.
const corners = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0, 0]);
function corner(i, x, y, z, u, v, k) {
  const p = corners[i];
  p[0] = x; p[1] = y; p[2] = z; p[3] = u; p[4] = v; p[5] = k;
  return p;
}
const boxX = new Float64Array(4), boxZ = new Float64Array(4);
export class FaceWriter {
  recycle(page) { if (freeGeometry.length < 30) freeGeometry.push(page); }
  constructor() {
    this.n = 0; this.cap = 0; this.buf = null; this.pages = [];
    this.closedIndices = 0;
  }
  get ni() { return this.closedIndices + (this.buf ? this.buf.ni : 0); }
  grow() {
    if (this.buf) this.closedIndices += this.buf.ni;
    const page = takeGeometry();
    page.first = this.n; page.count = 0; page.ni = 0;
    this.pages.push(page);
    this.buf = page; this.cap = this.n + PAGE_VERTICES;
  }
  v(p, nx, ny, nz, col, layerIdx) {
    const { P, N, C, U, L } = this.buf;
    const i = this.buf.count++, k = p[5] / FACADE_TINT_SCALE;
    P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2];
    N[i * 3] = nx; N[i * 3 + 1] = ny; N[i * 3 + 2] = nz;
    C[i * 3] = col.r * k; C[i * 3 + 1] = col.g * k; C[i * 3 + 2] = col.b * k;
    U[i * 2] = p[3]; U[i * 2 + 1] = p[4]; L[i] = layerIdx;
    return this.n++; // indices address the assembled mesh
  }
  // A wall strip can follow sloping ground and shade its corners independently.
  strip(x0, z0, x1, z1, yb0, yb1, yt0, yt1, u0, u1, v0, v1, k0, k1, k2, k3, nx, nz, layer, col) {
    this.q(corner(0, x0, yb0, z0, u0, v0, k0), corner(1, x1, yb1, z1, u1, v0, k1),
      corner(2, x1, yt1, z1, u1, v1, k2), corner(3, x0, yt0, z0, u0, v1, k3), nx, 0, nz, layer, col);
  }
  panel(x0, z0, x1, z1, yb, yt, u, v, kb, kt, nx, nz, layer, col) {
    this.strip(x0, z0, x1, z1, yb, yb, yt, yt, 0, u, 0, v, kb, kb, kt, kt, nx, nz, layer, col);
  }
  slab(px0, pz0, px1, pz1, qx1, qz1, qx0, qz0, y, k, ny, layer, col) {
    this.q(corner(0, px0, y, pz0, 0, 0, k), corner(1, px1, y, pz1, 1, 0, k),
      corner(2, qx1, y, qz1, 1, .3, k), corner(3, qx0, y, qz0, 0, .3, k), 0, ny, 0, layer, col);
  }
  // Four side panels and an optional roof. Both local and worker writers
  // consume corners synchronously before the next box can reuse them.
  box(cx, cz, w, d, ang, y0, y1, col, k, top, layer) {
    const c = Math.cos(ang), s = Math.sin(ang), hw = w / 2, hd = d / 2;
    for (let i = 0; i < 4; i++) {
      const a = i === 1 || i === 2 ? hw : -hw, b = i < 2 ? -hd : hd;
      boxX[i] = cx + a * c - b * s;
      boxZ[i] = cz + a * s + b * c;
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3, dx = boxX[j] - boxX[i], dz = boxZ[j] - boxZ[i], l = Math.hypot(dx, dz);
      this.panel(boxX[i], boxZ[i], boxX[j], boxZ[j], y0, y1, l / 2, (y1 - y0) / 2,
        k * .85, k, dz / l, -dx / l, layer, col);
    }
    if (top) this.q(corner(0, boxX[0], y1, boxZ[0], 0, 0, k), corner(1, boxX[1], y1, boxZ[1], 1, 0, k),
      corner(2, boxX[2], y1, boxZ[2], 1, 1, k), corner(3, boxX[3], y1, boxZ[3], 0, 1, k), 0, 1, 0, layer, col);
  }
  // quad bl, br, tr, tl with outward normal n
  q(p0, p1, p2, p3, nx, ny, nz, layerIdx, col) {
    if (this.n + 4 > this.cap) this.grow();
    const ux = p2[0] - p0[0], uy = p2[1] - p0[1], uz = p2[2] - p0[2], vx = p1[0] - p0[0], vy = p1[1] - p0[1], vz = p1[2] - p0[2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx), d = this.v(p3, nx, ny, nz, col, layerIdx);
    const I = this.buf.I; let j = this.buf.ni;
    if (gx * nx + gy * ny + gz * nz >= 0) { I[j++] = a; I[j++] = c; I[j++] = b; I[j++] = a; I[j++] = d; I[j++] = c; }
    else { I[j++] = a; I[j++] = b; I[j++] = c; I[j++] = a; I[j++] = c; I[j++] = d; }
    this.buf.ni = j;
  }
  t(p0, p1, p2, nx, ny, nz, layerIdx, col, shade) {   // optional lighting normal independent of winding
    if (this.n + 3 > this.cap) this.grow();
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    const front = (uy * vz - uz * vy) * nx + (uz * vx - ux * vz) * ny + (ux * vy - uy * vx) * nz >= 0;
    if (shade) { nx = shade[0]; ny = shade[1]; nz = shade[2]; }
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx), I = this.buf.I;
    if (front) { I[this.buf.ni++] = a; I[this.buf.ni++] = b; I[this.buf.ni++] = c; } else { I[this.buf.ni++] = a; I[this.buf.ni++] = c; I[this.buf.ni++] = b; }
  }
  // triangle facing upwards
  tDown(p0, p1, p2, layerIdx, col) {   // like tUp, facing down (the underside of an archway volume)
    if (this.n + 3 > this.cap) this.grow();
    let nx = (p1[1] - p0[1]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[1] - p0[1]);
    let ny = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
    let nz = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny > 0) { [p1, p2] = [p2, p1]; nx = -nx; ny = -ny; nz = -nz; }
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx);
    this.buf.I[this.buf.ni++] = a; this.buf.I[this.buf.ni++] = b; this.buf.I[this.buf.ni++] = c;
  }
  tUp(p0, p1, p2, layerIdx, col) {
    if (this.n + 3 > this.cap) this.grow();
    let nx = (p1[1] - p0[1]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[1] - p0[1]);
    let ny = (p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2]);
    let nz = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < 0) { [p1, p2] = [p2, p1]; nx = -nx; ny = -ny; nz = -nz; }
    const a = this.v(p0, nx, ny, nz, col, layerIdx), b = this.v(p1, nx, ny, nz, col, layerIdx), c = this.v(p2, nx, ny, nz, col, layerIdx);
    this.buf.I[this.buf.ni++] = a; this.buf.I[this.buf.ni++] = b; this.buf.I[this.buf.ni++] = c;
  }
}

// One compact face record carries unrounded corners and a single colour,
// normal and layer. The fourth corner of a triangle can hold a shade normal.
const spare = [], STRIDE = 32, SPARE = 96;   // at most 6 MB kept: with 24 pages, and given back only when the mesh was wrapped, a load made some 170 MB of them
export class FaceRecords extends FaceWriter {
  constructor() { super(); this.faces = 0; this.page = null; }
  beginFace(op,x,y,z,l,c) {
    let a = this.page;
    if (!a || this.at === a.length) {
      a = this.page = spare.pop() || new Float64Array(256*STRIDE);
      this.pages.push(a);
      this.at = 0;
    }
    const i = this.at;
    a[i]=op; a[i+1]=x; a[i+2]=y; a[i+3]=z; a[i+4]=l;
    a[i+5]=c.r; a[i+6]=c.g; a[i+7]=c.b;
    this.at += STRIDE;
    this.faces++;
    this.n += op===0 ? 4 : 3;
    this.closedIndices += op===0 ? 6 : 3;
    return i;
  }
  // Walls already supply scalar coordinates. Write the four corners in
  // winding order directly, skipping the temporary corner arrays.
  strip(x0, z0, x1, z1, yb0, yb1, yt0, yt1, u0, u1, v0, v1, k0, k1, k2, k3, nx, nz, layer, col) {
    const i=this.beginFace(0,nx,0,nz,layer,col), a=this.page;
    a[i+8]=x0;  a[i+9]=yb0;  a[i+10]=z0; a[i+11]=u0; a[i+12]=v0; a[i+13]=k0;
    a[i+14]=x1; a[i+15]=yb1; a[i+16]=z1; a[i+17]=u1; a[i+18]=v0; a[i+19]=k1;
    a[i+20]=x1; a[i+21]=yt1; a[i+22]=z1; a[i+23]=u1; a[i+24]=v1; a[i+25]=k2;
    a[i+26]=x0; a[i+27]=yt0; a[i+28]=z0; a[i+29]=u0; a[i+30]=v1; a[i+31]=k3;
  }
  record(op,p,q,r,s,x,y,z,l,c) {
    const i=this.beginFace(op,x,y,z,l,c), a=this.page;
    for (let j=0;j<6;j++) {
      a[i+8+j]=p[j]; a[i+14+j]=q[j]; a[i+20+j]=r[j];
      if (s) a[i+26+j]=s[j];
    }
  }
  q(p,q,r,s,x,y,z,l,c) { this.record(0,p,q,r,s,x,y,z,l,c); }
  t(p,q,r,x,y,z,l,c,shade) { this.record(shade ? 2 : 1,p,q,r,shade,x,y,z,l,c); }
  tUp(p,q,r,l,c) { this.record(3,p,q,r,null,0,0,0,l,c); }
  tDown(p,q,r,l,c) { this.record(4,p,q,r,null,0,0,0,l,c); }
  payload() { return { pages:this.pages, faces:this.faces, n:this.n, ni:this.ni }; }
  release() {
    for (const a of this.pages) if (spare.length < SPARE) spare.push(a);
    this.pages.length=0;
    this.page=null;
  }
}

// The worker knows the final size and writes directly into transferable
// geometry. Both paths share the original winding and vertex writer.
export function* writeFaces({pages,faces,n,ni}, sliceOver) {
  const g = new FaceWriter();
  const P=new Float32Array(n*3), N=new Float32Array(n*3), C=new Float32Array(n*3);
  const U=new Float32Array(n*2), L=new Float32Array(n);
  const I=n<=65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  g.buf={P,N,C,U,L,I,count:0,ni:0};
  g.cap=n;
  const [p,q,r,s]=Array.from({length:4},()=>new Float64Array(6));
  const c={r:0,g:0,b:0};
  for (const a of pages) {
    for (let i=0; i<a.length && faces>0; i+=STRIDE,faces--) {
      const op=a[i], x=a[i+1], y=a[i+2], z=a[i+3], l=a[i+4];
      c.r=a[i+5]; c.g=a[i+6]; c.b=a[i+7];
      for (let j=0;j<6;j++) {
        p[j]=a[i+8+j]; q[j]=a[i+14+j]; r[j]=a[i+20+j];
        if (op===0 || op===2) s[j]=a[i+26+j];
      }
      if (op===0) g.q(p,q,r,s,x,y,z,l,c);
      else if (op===3) g.tUp(p,q,r,l,c);
      else if (op===4) g.tDown(p,q,r,l,c);
      else g.t(p,q,r,x,y,z,l,c,op===2 ? s : null);
    }
    if (faces && sliceOver()) yield;
  }
  return packBuildingBuffers({P,N,C,U,I,L});
}
export function buildingMeshTask(payload) {
  const value=writeFaces(payload,()=>false).next().value;
  return {value,transfer:Object.values(value).map(a=>a.buffer)};
}
