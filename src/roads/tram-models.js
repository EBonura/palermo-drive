// Static model builders. Shared material sheets only, no individual signs
// or cutout/transparent passes per station.
import * as THREE from 'three';
import { label, rect } from './tram-atlas.js';

class Panels {
  constructor() { this.xyz = []; this.uv = []; this.index = []; }
  face([x, y, w, h], a, b, c, d) {
    const i = this.xyz.length / 3;
    this.xyz.push(...a, ...b, ...c, ...d);
    const u = x * 128, v = (512 - y - h) * 128, r = (x + w) * 128, t = (512 - y) * 128;
    this.uv.push(u, v, r, v, r, t, u, t);
    this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('uv', new THREE.Uint16BufferAttribute(this.uv, 2, true));
    g.setIndex(this.index); g.computeVertexNormals();
    return g;
  }
}

// Palermo Flexity (Wikimedia Commons, Bombardier Flexity Outlook Palermo 11).
// Local +Z faces outwards at both ends. The centre carries the two flexible
// skirts spanning the gap, so a bend never exposes another driving cab.
export function tramBody(length, centre = false) {
  const p = new Panels(), l = length / 2;
  const dark = [325, 198, 1, 1], white = [259, 3, 1, 90];
  // Each slice is a closed ring in winding order viewed from above.
  // Inset the skirt, rake just the screen and roll the cap into the roof.
  const sections = [[.135, .95, .055, 1], [.28, 1, 0, .94], [.95, 1, 0, .7],
    [2.79, .988, .19, .105], [3.01, .97, .26, .035], [3.1, .925, .39, 0]];
  function ring([y, scale, rake]) {
    const at = (x,z) => [x*scale, y, z];
    if (centre) {
      const d = l-.27;
      return [at(-1.2,d), at(1.2,d), at(1.2,-d), at(-1.2,-d)];
    }
    const z = l-rake;
    const side = s => [at(.94*s,z-.08), at(1.09*s,z-.14), at(1.18*s,z-.26),
      at(1.2*s,z-.43), at(1.2*s,l-1.62), at(1.2*s,.12-l), at(1.06*s,-l)];
    return [at(0,z), ...side(1), ...side(-1).reverse()];
  }
  const [x,y,w,h] = rect.cab, [u,v,a,b] = rect.driver;
  const paint = centre ? [rect.joint, rect.side, rect.joint, rect.side] : [
    [x+w/2,y,w/2,h], white, white, white, rect.driver, rect.side, white,
    rect.joint, white, rect.side, [u+a,v,-a,b], white, white, white, [x,y,w/2,h],
  ];
  const rows = sections.map(ring);
  for (let k = 1; k < rows.length; k++) {
    const lower = rows[k-1], upper = rows[k], t = sections[k][3], dt = sections[k-1][3]-t;
    for (let i = 0; i < lower.length; i++) {
      const j = (i+1)%lower.length, [u,v,w,h] = paint[i];
      p.face([u,v+t*h,w,dt*h], lower[i], lower[j], upper[j], upper[i]);
    }
  }
  // Fan from an interior point, including the underside seen from ramps.
  for (const top of [false,true]) {
    const row = rows[top ? rows.length-1 : 0], n = row.length, start = p.xyz.length/3;
    const [u,v,w,h] = top ? rect.roof : dark;
    for (const [x,y,z] of [...row, [0,row[0][1],0]]) {
      p.xyz.push(x,y,z);
      p.uv.push((u+w*(.5+z/length))*128, (512-v-h*(.5-x/2.4))*128);
    }
    for (let i = 0; i < n; i++) {
      const j = (i+1)%n;
      p.index.push(start+n, start+(top ? i : j), start+(top ? j : i));
    }
  }
  // Closed rectangular sections. Slope along Z for the collector arms.
  function box(width, depth, z, base, height, side, lid = side, rise = 0) {
    const point = (s,t) => [s*width/2, base + t*rise/2, z + t*depth/2];
    const lo = [point(-1,1), point(1,1), point(1,-1), point(-1,-1)];
    const hi = lo.map(([x,y,z]) => [x,y+height,z]);
    for (let i = 0; i < 4; i++) {
      const j = (i+1)%4;
      p.face(side, lo[i], lo[j], hi[j], hi[i]);
    }
    p.face(lid, ...hi); p.face(dark, ...lo.reverse());
  }
  box(1.77, length-1.28, 0, .092, .19, dark);
  // Only the lower portions of the steel wheelsets show below the skirt.
  for (const z of [-1.05, 1.05]) {
    const wheel = new THREE.CylinderGeometry(.29,.29,1.56,8).rotateZ(Math.PI/2).translate(0,.29,z);
    const offset = p.xyz.length/3;
    p.xyz.push(...wheel.attributes.position.array);
    for (const idx of wheel.index.array) p.index.push(offset+idx);
    for (let i = 0; i < wheel.attributes.position.count; i++) p.uv.push(325*128,314*128);
  }
  if (centre) {
    for (const s of [-1,1]) {
      box(1.94, 1.15, s*(l+.24), .23, 2.77, rect.boot);
      box(1.56, 1.34, s*2.37, 3.07, .21, rect.duct, rect.roof);
    }
    box(1.34, 1.43, -.42, 3.07, .17, rect.duct);
    box(.17, 1.58, .21, 3.74, .14, dark, dark, 1.18);
    box(.11, 1.36, .32, 4.93, .1, dark, dark, -1.32);
    box(1.64, .18, -.36, 5.61, .09, dark);
  } else {
    box(1.74, 3.18, -.58, 3.07, .24, rect.duct, rect.roof);
  }
  const g = p.geo();
  // Adjacent panels own separate UVs. Blend only the rolled front corners,
  // leaving the door edges and the skirt/roof breaks sharp.
  if (!centre) {
    const normal = g.attributes.normal, n = new THREE.Vector3(), other = new THREE.Vector3();
    for (let k = 0; k < rows.length-1; k++) {
      for (let i = 0; i < paint.length; i++) {
        if (i > 4 && i < paint.length-4) continue;
        const start = k*paint.length, prev = 4*(start + (i+paint.length-1)%paint.length);
        const next = 4*(start+i);
        for (const [a,b] of [[prev+1,next],[prev+2,next+3]]) {
          n.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize();
          normal.setXYZ(a,n.x,n.y,n.z); normal.setXYZ(b,n.x,n.y,n.z);
        }
      }
    }
  }
  return g;
}

export function poleModel() {
  // Pair of hangers on a transverse arm. Single-face fins are visible on
  // both sides, as is the underside of the bracket.
  const p = new Panels();
  for (const [x0, y0, z0, x1, y1, z1, paint] of [
    [-.12, 0, -.12, .12, 7.2, .12, rect.shaft], [-3.37, 6.3, -.075, 3.37, 6.46, .075, rect.red],
  ]) {
    p.face(paint, [x0,y0,z1], [x1,y0,z1], [x1,y1,z1], [x0,y1,z1]);
    p.face(paint, [x1,y0,z0], [x0,y0,z0], [x0,y1,z0], [x1,y1,z0]);
    p.face(paint, [x1,y0,z1], [x1,y0,z0], [x1,y1,z0], [x1,y1,z1]);
    p.face(paint, [x0,y0,z0], [x0,y0,z1], [x0,y1,z1], [x0,y1,z0]);
    p.face(rect.red, [x0,y1,z1], [x1,y1,z1], [x1,y1,z0], [x0,y1,z0]);
  }
  p.face(rect.red, [-3.37,6.3,-.075], [3.37,6.3,-.075], [3.37,6.3,.075], [-3.37,6.3,.075]);
  for (const s of [-1, 1]) {
    const x = s * 2.16;
    p.face(rect.joint, [x-.075,5.7,0], [x+.075,5.7,0], [x+.075,6.3,0], [x-.075,6.3,0]);
    p.face(rect.red, [0,5.5,0], [s*1.48,6.3,0], [s*1.3,6.3,0], [0,5.6,0]);
  }
  return p.geo();
}

export function platforms(stops, ground) {
  const p = new Panels();
  for (const st of stops || []) {
    if (!st.a) continue; // shared platforms are present on one stop only
    const [ax, az, bx, bz] = st.a, l = Math.hypot(bx - ax, bz - az);
    if (l < 3) continue;
    const cx = (ax + bx) / 2, cz = (az + bz) / 2, y = ground(cx, cz);
    // Local +Z faces the mapped stop on the track, independent of OSM way direction.
    const dir = (st.z - cz) * (bx - ax) < (st.x - cx) * (bz - az) ? -1 : 1;
    const tx = (bx - ax) * dir / l, tz = (bz - az) * dir / l;
    const at = (x, h, z) => [cx + x * tx - z * tz, y + h, cz + x * tz + z * tx];
    const w = st.w || 1.3, d = l / 2, back = .25 - w;
    const panel = (paint, a, b, h0, h1, z) => p.face(paint, at(a,h0,z), at(b,h0,z), at(b,h1,z), at(a,h1,z));
    const top = (paint, a, b, h, z, z1) => p.face(paint, at(a,h,z), at(b,h,z), at(b,h,z1), at(a,h,z1));
    const steps = Math.ceil(l / 10);
    for (let i = 0; i < steps; i++) top(rect.paving, i*l/steps-d, (i+1)*l/steps-d, .3, w, -w);
    panel(rect.kerb, -d, d, 0, .3, w); panel(rect.kerb, d, -d, 0, .3, -w);
    for (const x of [-d, d]) p.face(rect.kerb, at(x,0,-w), at(x,0,w), at(x,.3,w), at(x,.3,-w));

    const board = (h, z) => {
      // Separate outward-looking sides so the name reads correctly from the street too.
      panel(label(st.n), -1.49, 1.49, h, h + .41, z + .02);
      panel(label(st.n), 1.49, -1.49, h, h + .41, z - .02);
    };
    if (st.sh) {
      // The line 1 shelters have a concave back and oxblood steel ribs,
      // with a slim metal canopy cantilevered over a silver slatted bench.
      // Use both sides of one skin, splitting the atlas vertically with it.
      const span = Math.min(2.45, 2*w-.25);
      const profile = [[.3, .09, 1], [1.23, -.12, .58], [2.12, .02, .18], [2.52, .34, 0]];
      for (let i = 1; i < profile.length; i++) {
        const [y0, z0, v0] = profile[i-1], [y1, z1, v1] = profile[i];
        for (const x of [-2.2, 0, 2.2]) {
          const [u,v,width,height] = x ? rect.rib : rect.glass;
          const paint = [u, v + height*v1, width, height*(v0-v1)];
          const edge = (y,z,d) => at(x || d*2.2, y, back + z + (x ? d*.105 : 0));
          p.face(paint, edge(y0,z0,-1), edge(y0,z0,1), edge(y1,z1,1), edge(y1,z1,-1));
        }
      }
      top(rect.awning, -2.36, 2.36, 2.52, back + span - .1, back + .22);
      for (const x of [-2.36, 1.49]) panel(rect.trim, x, x+.87, 2.39, 2.52, back + span - .1);
      board(2.13, back + span - .1);
    } else {
      // Freestanding board on the non-boarding edge.
      for (const x of [-1.38, 1.38]) panel(rect.arm, x-.05, x+.05, .3, 2.24, back);
      board(2.23, back);
    }
    if (st.b) {
      const front = back + .62;
      top(rect.seat, -.96, .96, .77, front, back+.13);
      panel(rect.arm, -.96, .96, .68, .77, front);
      for (const x of [-.74, .74]) p.face(rect.slats, at(x,.3,back+.18), at(x,.3,front-.08), at(x,.77,front-.08), at(x,.77,back+.18));
    }
  }
  return p.index.length ? p.geo() : null;
}
