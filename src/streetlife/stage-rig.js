import { RAMP_F, RAMP_W, RAMP_L, STAGE_D } from './stage-floor.js';
// Piazza Magione. One opaque, locally lit mesh. No new scene lights, shadow
// passes or texture uploads. Local +z faces the crowd, origin under the DJ.
import * as THREE from 'three';

export function stageRig(width, depth, height, top, span, strings) {
  const positions = [], colours = [], indices = [], col = new THREE.Color();
  function quad(a, b, c, d, tint, bottom = 1, upper = 1) {
    const n = positions.length / 3;
    positions.push(...a, ...b, ...c, ...d);
    col.setHex(tint);
    for (const k of [bottom, bottom, upper, upper]) colours.push(col.r * k, col.g * k, col.b * k);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  function box(x, y, z, w, h, d, c, lid = true) {
    const l = x - w / 2, r = x + w / 2, a = z + d / 2, b = z - d / 2, t = y + h;
    quad([l, y, a], [r, y, a], [r, t, a], [l, t, a], c, .4, .88);
    quad([r, y, b], [l, y, b], [l, t, b], [r, t, b], c, .22, .42);
    quad([l, y, b], [l, y, a], [l, t, a], [l, t, b], c, .25, .55);
    quad([r, y, a], [r, y, b], [r, t, b], [r, t, a], c, .25, .55);
    if (lid) quad([l, t, a], [r, t, a], [r, t, b], [l, t, b], c);
  }
  const front = depth / 2, rail = front - .2;
  box(0, 0, 0, width, height, depth, 0x473739, false);
  // A worn deck split into road case-sized sheets. Bake the red and green
  // wash on the outside corners plus contact shade below the booth.
  function deck(x, z, k) {
    const edge = Math.pow(Math.abs(x) * 2 / width, 3) * Math.max(0, .65 + z * .35);
    const shade = Math.min(1, .25 + Math.hypot(Math.max(0, Math.abs(x) - .8), z + .75));
    col.setHex(0x503f3c).multiplyScalar(k * shade);
    if (x > 0) col.r += .23 * edge;
    else col.g += .12 * edge;
    positions.push(x, height, z);
    colours.push(col.r, col.g, col.b);
  }
  for (let i = 0; i < 8; i++)for (let j = 0; j < 6; j++) {
    const a = width * (i / 8 - .5), b = width * ((i + 1) / 8 - .5);
    const f = depth * (j / 6 - .5), t = depth * ((j + 1) / 6 - .5);
    const n = positions.length / 3, k = .86 + .07 * Math.sin(i * 7 + j * 5);
    deck(a, f, k); deck(b, f, k); deck(b, t, k); deck(a, t, k);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  // Pleated black drape, footlights reflected in the folds and deck lip.
  for (let i = 0; i < 72; i++) {
    const a = i / 72, l = (a - .5) * width, r = l + width / 72, z = front + .025;
    const k = (i % 3 === 0 ? .38 : i % 3 === 1 ? .75 : 1) * (.83 + .17 * Math.cos(i * 4.3));
    quad([l, 0, z], [r, 0, z], [r, height - .05, z], [l, height - .05, z], a < .25 ? 0x323d34 : a > .75 ? 0x492635 : 0x302e32, .14, k);
  }
  box(0, height - .06, front + .018, width, .05, .05, 0xada08a);
  // Ramp and tread strips share the deck's vertex colours and draw.
  const l=STAGE_D-RAMP_F-RAMP_W/2, r=l+RAMP_W, toe=width/2+RAMP_L;
  const slope=(z,t,dy=0)=>[width/2+RAMP_L*t,height*(1-t)+dy,z];
  for (let i=0;i<9;i++) {
    const a=i/9,b=(i+1)/9;
    quad(slope(l,a),slope(r,a),slope(r,b),slope(l,b),i%2 ? 0x674e43 : 0x73584d);
    quad(slope(l,a,.008),slope(r,a,.008),slope(r,a+.009,.008),slope(l,a+.009,.008),0x302e32);
  }
  for (const x of [l,r]) {
    quad([width/2,0,x],slope(x,0),slope(x,1),[toe,0,x],0x433440);
    const inner=x===l?l+.075:r-.075;
    quad(slope(x,0,.012),slope(inner,0,.012),slope(inner,1,.012),slope(x,1,.012),0xffca60);
  }
  // Aluminium lattice. Cross braces are flat ribbons between the rails.
  for (const sign of [-1, 1]) {
    const x = span * sign;
    for (const d of [-1, 1]) {
      box(x + .12 * d, 0, rail + .12, .048, top - .05, .048, 0xc7bec1);
      box(x + .12 * d, 0, rail - .12, .048, top - .05, .048, 0x786f77);
    }
    for (let i = 0; i < 16; i++) {
      const y = i * top / 16, t = y + top / 16, s = i % 2 ? .12 : -.12, z = rail + .12;
      quad([x - s - .02, y, z], [x - s + .02, y, z], [x + s + .02, t, z], [x + s - .02, t, z], 0xc1bbc6, .45, .95);
      quad([x + sign * .12, y, rail - s - .02], [x + sign * .12, y, rail - s + .02], [x + sign * .12, t, rail + s + .02], [x + sign * .12, t, rail + s - .02], 0x928a98);
    }
    for (const y of [0, 3.46, top - .29]) box(x, y, rail, .33, .25, .33, 0x32303c);
    box(x, 3.48, rail + .18, .19, .21, .05, sign < 0 ? 0x64ff9b : 0xff674a);
    box(0, top - .16 + .12 * sign, rail + .12, span * 2, .05, .05, 0xbab3bb);
    box(sign * 3.27, top - .36, rail + .13, .04, .1, .05, 0x918788);
  }
  for (let i = 0; i < 28; i++) {
    const x = (i / 14 - 1) * span, end = x + span / 14, s = i % 2 ? .12 : -.12, y = top - .16, z = rail + .12;
    quad([x, y - s - .02, z], [end, y + s - .02, z], [end, y + s + .02, z], [x, y - s + .02, z], 0xb4acb1, .42, .9);
  }
  // Flight case with metal edging, twin platters, mixer and level indicators.
  const y = height + .95;
  box(0, height, -.75, 1.8, .95, .75, 0x282534);
  for (const s of [-1, 1]) {
    box(s * .88, height, -.37, .045, .95, .03, 0xa19892);
    box(0, y - .48 + s * .44, -.37, 1.8, .035, .03, 0x978f91);
    box(s * .52, y, -.72, .62, .045, .56, 0x51495a);
    for (let i = 0; i < 16; i++) {
      const p = (i, r) => [s * .52 + r * Math.cos(i * Math.PI / 8), y + .05, -.72 + r * Math.sin(i * Math.PI / 8)];
      quad(p(i, .065), p(i, .23), p(i + 1, .23), p(i + 1, .065), 0x14141c);
    }
    for (let i = 0; i < 8; i++) box(s * .15, y, -.5 - i * .062, .04, .025, .036, i < 5 ? 0x55dd75 : 0xff9534);
  }
  for (let i = 0; i < 9; i++) box((i - 4) * .048, y, -.73, .027, .038, .33, i % 2 ? 0xb3acb9 : 0x101116);
  for (const line of strings) for (let i = 1; i < line.length; i++) {
    const [x, y, z] = line[i - 1], [a, b, c] = line[i];
    quad([x, y, z], [a, b, c], [a, b + .022, c], [x, y + .022, z], 0x100f18);
  }
  // Static faceted bulbs. Reuse the vertex colours and indices of this rig
  // rather than bringing in another shader and a set of instance matrices.
  const bulb = new THREE.IcosahedronGeometry(.079);
  const attr = bulb.attributes.position, ids = [], vertices = [], lookup = new Map();
  for (let i = 0; i < attr.count; i++) {
    const p = [attr.getX(i), attr.getY(i), attr.getZ(i)], key = p.join(',');
    if (!lookup.has(key)) { lookup.set(key, vertices.length); vertices.push(p); }
    ids.push(lookup.get(key));
  }
  bulb.dispose();
  let k = 0;
  const tints = [0xffd27a, 0xff6a4a, 0x8aff7a, 0xffe9b0];
  for (let j = 0; j < strings.length; j++) for (let i = j ? 1 : 0; i < strings[j].length; i++) {
    const [x, y, z] = strings[j][i], n = positions.length / 3;
    col.setHex(tints[k++ % 4]);
    for (const [a, b, c] of vertices) {
      positions.push(x + a, y + b, z + c);
      colours.push(col.r, col.g, col.b);
    }
    for (const id of ids) indices.push(n + id);
  }
  const g = new THREE.BufferGeometry();
  // The whole set fits within ±16 m of its origin. Store half-mm local
  // coordinates, including the lamp wires, with no shader-side decoding.
  g.setAttribute('position', new THREE.Int16BufferAttribute(positions.map(v => Math.round(v * 2048)), 3));
  g.setAttribute('color', new THREE.Uint8BufferAttribute(colours.map(v => Math.round(v * 255)), 3, true));
  g.setIndex(indices);
  const rig = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  rig.scale.setScalar(1 / 2048);
  return rig;
}
