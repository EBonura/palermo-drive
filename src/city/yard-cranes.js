// Cantieri Navali and ro-ro quay. Truss legs and jibs use uncapped prism
// sections where they meet, sharing the single freight surface sheet.
import { Freight, NEUTRAL } from '../props/freight-geometry.js';
import { Color, Vector3 } from 'three';

const rgb = hex => new Color(hex).toArray();
const STEEL = rgb('#626773'), LINE = rgb('#494842'), PALE = rgb('#efe8d9');

export function craneGeometry({ Ht, G, Lj, ang, body, accent, rust = '#9a7a63' }) {
  const m = new Freight();
  m.at(0, 0, 0);
  const B = rgb(body), A = rgb(accent), R = rgb(rust);
  const top = G * .36, k = G / 7;
  function strut(a, b, width, color, square = false) {
    const axis = new Vector3().subVectors(b, a).normalize();
    const u = new Vector3(Math.abs(axis.y) < .9 ? 0 : 1, Math.abs(axis.y) < .9 ? 1 : 0, 0).cross(axis).normalize();
    const v = new Vector3().crossVectors(axis, u);
    const points = square ? [[-1,-1], [1,-1], [1,1], [-1,1]] : [[0,1], [-1,-.7], [1,-.7]];
    const cross = p => points.map(([x, y]) => p.clone().addScaledVector(u, x * width / 2).addScaledVector(v, y * width / 2).toArray());
    const r = cross(a), t = cross(b);
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length;
      m.face('plain', color, [r[i], r[j], t[j], t[i]]);
    }
  }
  function box(x, y, z, w, h, d, color, finish = 'plain') {
    const l = x - w / 2, r = x + w / 2, b = z - d / 2, f = z + d / 2;
    m.shell(l, y, b, r, y + h, f, color, finish);
    m.face('plain', color, [[l,y,b], [r,y,b], [r,y,f], [l,y,f]]);
  }
  // Trestle, shoe blocks, horizontal belts and open diagonal bracing.
  const leg = (x, z, t) => {
    const r = G + (top - G) * t;
    return new Vector3(x * r, t * Ht, z * r);
  };
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    box(x * G, 0, z * G, 2.3 * k, 1.1, 3 * k, STEEL, 'beam');
    strut(leg(x,z,0), leg(x,z,1), 1.35 * k, B, true);
  }
  let previous = 0;
  for (const t of [.25, .56, .8]) {
    for (const s of [-1, 1]) {
      strut(leg(-1,s,t), leg(1,s,t), .82 * k, B);
      strut(leg(s,-1,t), leg(s,1,t), .82 * k, B);
      for (const x of [-1, 1]) strut(leg(x,s,previous), leg(-x,s,t), .52 * k, B);
    }
    previous = t;
  }

  // Machinery room, glazing beside the boom foot, counterweight and service ledge.
  box(0, Ht, 0, top * 2 + 5, 1.45, top * 2 + 5, STEEL, 'beam');
  box(0, Ht + 1.45, -top * .9, top * 2 + 4, 6.5, top * 2 + 9, B, 'house');
  box(0, Ht + 7.95, -top * .9, top * 2 + 4.4, .52, top * 2 + 9.4, R);
  box(0, Ht + 1.45, -top * 3.6, top * 2 + 2, 5, 5, R, 'end');
  box(0, Ht + 1.45, top * 2, top * 2 + 7.4, .6, 5.5, A, 'beam');
  box(top + 1.82, Ht + 2, top * 2.5, 3.4, 4.2, 3.5, NEUTRAL, 'cabin');
  box(top + 1.82, Ht + 6.2, top * 2.5, 3.8, .38, 4.1, A);

  // Orient the truss cross-section perpendicular to the elevation of the
  // jib. Alternating diagonals taper towards the pulley at the free end.
  const start = new Vector3(0, Ht + 5, top * 1.8);
  box(0, Ht + 2, start.z, 4.8, 4.8, 4.2, A, 'beam');
  const tip = new Vector3(0, start.y + Math.sin(ang) * Lj, start.z + Math.cos(ang) * Lj);
  const at = (x, y, t) => {
    const span = 2.1 - .85 * t;
    const p = start.clone().lerp(tip, t);
    p.x += x * span; p.y += y * span * Math.cos(ang); p.z -= y * span * Math.sin(ang);
    return p;
  };
  for (const side of [-1, 1]) {
    for (const y of [-1, 1]) strut(at(side,y,0), at(side,y,1), .46 * k + .15, A, true);
    for (let i = 0; i < 10; i++) {
      const y = i % 2 ? -1 : 1;
      strut(at(side,y,i / 10), at(side,-y,(i + 1) / 10), .38, A);
      if (!(i % 2)) strut(at(-1,side,i / 10), at(1,side,i / 10), .38, A);
    }
  }
  const mast = new Vector3(0, Ht + 20, -top * 1.5);
  for (const side of [-1, 1]) {
    strut(new Vector3(side * top, Ht + 6, mast.z), mast, .96 * k, B, true);
    strut(mast, at(side,1,1), .22, LINE);
    strut(mast, new Vector3(side * top, Ht + 6, -top * 3.8), .26, STEEL);
  }
  box(0, tip.y - 1, tip.z, 2.85, 2.1, 2.7, A, 'beam');
  const y = tip.y - Ht * .5;
  for (const x of [-.47,.47]) strut(new Vector3(x,tip.y,tip.z), new Vector3(x,y,tip.z), .11, LINE);
  box(0, y - .6, tip.z, 1.52, 1.36, 1, PALE, 'skip');
  box(0, y - 1.2, tip.z, .64, .7, .64, STEEL);
  return m.geo();
}
