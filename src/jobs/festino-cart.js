// Carro di Santa Rosalia. The gilded barque, flowers and illuminated panels
// draw on the procession photographs in the official Storia del Fistinu.
import * as THREE from 'three';

export const DECK = 2.5;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const WHITE = [225, 107, 236, 116], ICON = [1, 1, 151, 101], WHEEL = [155, 1, 254, 101], TRIM = [2, 105, 202, 126];

function gilding() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 128;
  const g = canvas.getContext('2d'), gold = '#f6cb69', ivory = '#fff1aa';
  const disc = (x, y, r, col) => {
    g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
  };
  g.fillStyle = 'white'; g.fillRect(0, 0, 256, 128);
  const velvet = g.createLinearGradient(0, 0, 0, 102);
  velvet.addColorStop(0, '#560e1c'); velvet.addColorStop(.5, '#c2334b'); velvet.addColorStop(1, '#7a1426');
  g.fillStyle = velvet; g.fillRect(0, 0, 153, 103);
  g.strokeStyle = gold; g.lineWidth = 4; g.strokeRect(4, 4, 144, 94);
  g.lineWidth = 1; g.strokeRect(9, 9, 134, 84);
  for (const x of [17, 135]) for (const y of [17, 85]) {
    disc(x, y, 6, gold); disc(x, y, 3, '#6b2130');
  }
  for (const s of [-1, 1]) {
    g.save(); g.translate(76, 51); g.scale(s, 1);
    for (const d of [-1, 1]) {
      g.save(); g.scale(1, d); g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(19, 21); g.bezierCurveTo(46, 42, 69, 8, 48, 7);
      g.bezierCurveTo(37, 7, 41, 20, 48, 14); g.stroke();
      disc(61, 4, 3, ivory); disc(32, 34, 2, ivory); g.restore();
    }
    g.restore();
  }
  disc(76, 51, 33, gold); disc(76, 51, 30, '#48203e');
  for (let i = 0; i < 16; i++) {
    g.save(); g.translate(76, 51); g.rotate(i * Math.PI / 8);
    g.fillStyle = i % 2 ? '#d99b2c' : ivory; g.beginPath(); g.moveTo(-4, -12); g.lineTo(0, -29); g.lineTo(4, -12); g.fill(); g.restore();
  }
  disc(76, 51, 18, '#8a1738');
  for (let i = 0; i < 8; i++) disc(76 + 10 * Math.cos(i * .7854), 51 + 10 * Math.sin(i * .7854), 6, '#ff9caa');
  disc(76, 51, 9, '#bf2447'); disc(76, 51, 5, ivory);

  disc(204.5, 51, 51, '#442a20'); disc(204.5, 51, 46, gold); disc(204.5, 51, 43, '#452019');
  for (let i = 0; i < 12; i++) {
    g.save(); g.translate(204.5, 51); g.rotate(i * Math.PI / 6);
    g.fillStyle = '#bd722d'; g.fillRect(-4, -42, 8, 31);
    g.fillStyle = gold; g.fillRect(-3, -42, 2, 31);
    disc(0, -40, 3, ivory); g.restore();
  }
  g.fillStyle = '#782029'; g.fillRect(0, 103, 206, 25);
  g.fillStyle = gold; g.fillRect(0, 106, 206, 2); g.fillRect(0, 123, 206, 2);
  for (let i = 0; i < 10; i++) {
    const x = 12 + 20 * i;
    disc(x, 115, 6, gold); disc(x, 115, 4, '#af3243'); disc(x, 115, 2, ivory);
  }
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}

// Reuse unit primitives through a single build, writing transformed vertices
// directly into two batches. Keep the unlit bulbs free of normals and UVs.
function Kit() {
  const shapes = new Map(), batch = () => ({ p: [], n: [], c: [], uv: [], i: [] });
  const bins = { lit: batch(), glow: batch() };
  const shape = (key, make) => {
    if (!shapes.has(key)) shapes.set(key, make());
    return shapes.get(key);
  };
  const normal = new THREE.Matrix3(), pt = new THREE.Vector3();
  function add(bin, geo, col, x, y, z, w, h, d, o = {}) {
    const b = bins[bin], start = b.p.length / 3, { position, uv, normal: n } = geo.attributes;
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e), _s.set(w, h, d));
    normal.getNormalMatrix(_m);
    _c.set(col);
    const red = Math.round(255 * _c.r), green = Math.round(255 * _c.g), blue = Math.round(255 * _c.b);
    for (let j = 0; j < position.count; j++) {
      pt.fromBufferAttribute(position, j).applyMatrix4(_m); b.p.push(pt.x, pt.y, pt.z);
      pt.fromBufferAttribute(n, j);
      // Box sides are vertical panels. Cylinders have circular cap UVs.
      const cell = o.cap && Math.abs(pt.y) > .99 ? o.cap : o.side && Math.abs(pt.y) < .1 ? o.side : WHITE;
      if (cell === WHITE) b.c.push(red, green, blue); else b.c.push(255, 255, 255);
      if (bin === 'lit') {
        pt.applyNormalMatrix(normal); b.n.push(Math.round(127 * pt.x), Math.round(127 * pt.y), Math.round(127 * pt.z));
        const [u0, v0, u1, v1] = cell;
        b.uv.push((u0 + uv.getX(j) * (u1 - u0)) / 256, 1 - (v1 - uv.getY(j) * (v1 - v0)) / 128);
      }
    }
    for (const j of geo.index.array) b.i.push(start + j);
  }
  return {
    box(col, w, h, d, x, y, z, o) {
      add('lit', shape('box', () => new THREE.BoxGeometry()), col, x, y, z, w, h, d, o);
    },
    cyl(col, rt, rb, h, x, y, z, o, seg = 10) {
      const geo = shape([rt, rb, h, seg].join(','), () => new THREE.CylinderGeometry(rt, rb, h, seg));
      add('lit', geo, col, x, y, z, 1, 1, 1, o);
    },
    sph(col, r, x, y, z, o, seg = 8) {
      // Tiny flowers and leaves share an indexed eight-face bud.
      if (r < .15) {
        const bud = shape('petal', () => {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute([1,0,0, 0,0,1, -1,0,0, 0,0,-1, 0,1,0, 0,-1,0], 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2));
          g.setIndex([0,4,1, 1,4,2, 2,4,3, 3,4,0, 1,5,0, 2,5,1, 3,5,2, 0,5,3]);
          g.computeVertexNormals();
          return g;
        });
        add('lit', bud, col, x, y, z, r, r, r, o);
        return;
      }
      const small = r < .22;
      const geo = shape(small ? 'bud' : 's' + seg, () => small ? new THREE.SphereGeometry(1, 5, 3) : new THREE.SphereGeometry(1, seg, seg - 2));
      add('lit', geo, col, x, y, z, r, r, r, o);
    },
    bulb(col, x, y, z) {
      const b = bins.glow, i = b.p.length / 3, r = .082;
      b.p.push(x+r,y,z, x,y,z+r, x-r,y,z, x,y,z-r, x,y+r,z, x,y-r,z);
      _c.set(col);
      for (let j = 0; j < 6; j++) b.c.push(Math.round(_c.r * 255), Math.round(_c.g * 255), Math.round(_c.b * 255));
      for (let j = 0; j < 4; j++) {
        const a = i + j, c = i + (j + 1) % 4;
        b.i.push(a, i + 4, c, a, c, i + 5);
      }
    },
    merged(bin) {
      const b = bins[bin], geo = new THREE.BufferGeometry();
      geo.setIndex(b.i);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      geo.setAttribute('color', new THREE.Uint8BufferAttribute(b.c, 3, true));
      if (b.n.length) {
        geo.setAttribute('normal', new THREE.Int8BufferAttribute(b.n, 3, true));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      }
      return geo;
    },
  };
}
function statue(K, x, y, z, k) {   // Santa Rosalia: robe, shoulders, head, a crown of roses, arms open with roses in the hands, a gold halo
  K.cyl('#f1e8d2', 0.12 * k, 0.4 * k, 1.5 * k, x, y + 0.75 * k, z);
  K.cyl('#f1e8d2', 0.2 * k, 0.12 * k, 0.28 * k, x, y + 1.6 * k, z);
  K.sph('#f4f0e6', 0.15 * k, x, y + 1.88 * k, z);
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; K.sph('#c9507a', 0.05 * k, x + Math.cos(a) * 0.16 * k, y + 2.0 * k, z + Math.sin(a) * 0.16 * k, {}, 6); }
  for (const sd of [-1, 1]) { K.cyl('#f1e8d2', 0.045 * k, 0.05 * k, 0.7 * k, x + sd * 0.3 * k, y + 1.45 * k, z, { rz: sd * 0.9 }); K.sph('#e0668f', 0.08 * k, x + sd * 0.62 * k, y + 1.2 * k, z, {}, 6); }
  K.cyl('#d4a73c', 0.32 * k, 0.32 * k, 0.03 * k, x, y + 1.9 * k, z - 0.12 * k, { rx: Math.PI / 2 }, 14);
}
// local frame: x to the right, z along the travel (the bow), y up; the hull spans z -4.6 to 4.6, 4.4 m wide; the tower is at the stern; the deck is at DECK
export function buildCart(phone) {
  const K = Kit(), RED = '#a02a24', DRED = '#6e1b1b', GOLD = '#d4a73c', IVO = '#efe5cc', ROSE = '#e9a1bb', WOOD = '#6e4a2a';
  for (const sx of [-1, 1]) for (const sz of [-3, 3]) { K.cyl(WOOD, 0.85, 0.85, 0.4, sx * 2.05, 0.85, sz, { rz: Math.PI / 2, cap: WHEEL }, 14); K.cyl(GOLD, 0.3, 0.3, 0.46, sx * 2.05, 0.85, sz, { rz: Math.PI / 2 }, 8); }
  K.box(DRED, 3.6, 1.0, 8.4, 0, 1.2, 0, { side: TRIM });                                   // the lower hull
  K.box(RED, 4.4, 0.8, 9.0, 0, 2.1, 0);                                    // the upper hull, up to the deck
  K.box(GOLD, 4.5, 0.12, 9.1, 0, 2.5, 0); K.box(GOLD, 4.5, 0.12, 9.1, 0, 1.72, 0);   // gold trim
  // Swept bow. Each course follows the same rising, tapering line to the stem.
  const prow = [[2.18, 2.45, 4.45], [1.58, 2.69, 5.33], [.8, 3.04, 5.96], [0, 3.62, 6.4]];
  for (const side of [-1, 1]) for (let i = 1; i < prow.length; i++) {
    const [x,y,z] = prow[i-1], [u,v,w] = prow[i];
    const run = Math.hypot(u-x,w-z), ry = Math.atan2(side*(u-x),w-z), rx = -Math.atan2(v-y,run);
    const plank = (offset,h,width,col,face) => K.box(col,width,h,Math.hypot(run,v-y)+.08,
      side*(x+u)/2,(y+v)/2+offset,(z+w)/2,{ry,rx,side:face});
    plank(-.34,.98,.19,DRED);
    plank(-.08,.38,.22,RED,TRIM);
    plank(.18,.12,.28,GOLD);
    plank(-.78,.1,.24,GOLD);
    K.bulb('#fff2ae',side*x,y+.31,z);
  }
  K.cyl(GOLD,.09,.17,1.12,0,3.85,6.36,{},8);
  K.sph(GOLD,.24,0,4.44,6.36,{},6);
  K.bulb('#fff4cf',0,4.69,6.36);
  for (let i = 0; i < 16; i++) for (const sx of [-1, 1]) { K.sph(i % 3 ? '#e0668f' : '#f3b6c9', 0.2, sx * 2.28, 2.2, -4.2 + i * 0.56, {}, 6); if (i % 2) K.sph('#4f7a3a', 0.14, sx * 2.28, 1.98, -3.95 + i * 0.56, {}, 5); }   // garlands of roses along the hull
  // the stern tower: two tiers, gilded columns, rose panels, an open temple with the saint
  K.box(IVO, 3.8, 2.2, 3.6, 0, 3.6, -2.7);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.cyl(GOLD, 0.14, 0.14, 2.2, sx * 1.9, 3.6, -2.7 + sz * 1.8, {}, 8);
  for (const sx of [-1, 1]) K.box(ROSE, 0.06, 1.5, 2.2, sx * 1.93, 3.6, -2.7, { side: ICON });
  K.box(ROSE, 2.6, 1.5, .06, 0, 3.6, -4.52, { side: ICON });
  K.box(ROSE, 2.6, 1.5, 0.06, 0, 3.6, -0.88, { side: ICON }); K.box(GOLD, 2.8, 0.1, 0.1, 0, 4.4, -0.84); K.box(GOLD, 2.8, 0.1, 0.1, 0, 2.8, -0.84); for (const sx of [-1, 1]) K.cyl(GOLD, 0.1, 0.1, 1.9, sx * 1.4, 3.6, -0.84, {}, 8);   // the front of the tower: a rose panel framed in gold
  K.box(GOLD, 3.9, 0.12, 3.7, 0, 2.69, -2.7); K.box(GOLD, 4.1, 0.25, 3.9, 0, 4.82, -2.7);
  K.box(IVO, 2.8, 1.9, 2.8, 0, 5.9, -2.7);
  for (const y of [5.10, 6.70]) K.box(GOLD, 2.89, .10, 2.89, 0, y, -2.7);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.cyl(GOLD, 0.12, 0.12, 1.9, sx * 1.4, 5.9, -2.7 + sz * 1.4, {}, 8);
  for (const sx of [-1, 1]) K.box(ROSE, 0.06, 1.2, 1.6, sx * 1.43, 5.9, -2.7, { side: ICON });
  for (const sz of [-1, 1]) K.box(ROSE, 1.7, 1.2, .06, 0, 5.9, -2.7 + sz * 1.43, { side: ICON });
  K.box(GOLD, 3.1, 0.22, 3.1, 0, 6.97, -2.7);
  K.cyl(IVO, 0.55, 0.7, 0.5, 0, 7.3, -2.7, {}, 10); K.cyl(GOLD, 0.62, 0.62, 0.1, 0, 7.58, -2.7, {}, 10);   // the pedestal of the saint
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * Math.PI * 2; K.cyl(GOLD, 0.07, 0.07, 2.5, Math.cos(a) * 1.25, 8.2, -2.7 + Math.sin(a) * 1.25, {}, 6); }   // the open temple round her
  K.cyl(GOLD, 1.45, 1.45, 0.14, 0, 9.5, -2.7, {}, 16); K.cyl(IVO, 1.2, 1.35, 0.3, 0, 9.7, -2.7, {}, 16); K.cyl(GOLD, 0.08, 0.08, 0.7, 0, 10.1, -2.7, {}, 6); K.sph(GOLD, 0.14, 0, 10.4, -2.7, {}, 6);
  // Keep the crown below the canopy and clear the corner figures.
  statue(K, 0, 7.63, -2.55, .80);
  for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.225; K.box(GOLD, 0.05, 0.7, 0.04, Math.sin(a) * 0.95, 9.0 + Math.cos(a) * 0.1, -2.95, { rz: -a }); }   // rays of the halo behind her head
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) statue(K, sx * 1.63, 4.95, -2.7 + sz * 1.68, 0.5);   // four little saints at the corners of the cornice
  // the foredeck: a gilded rail, the rostrum of the mayor, the tricolour
  for (const sx of [-1, 1]) { K.box(GOLD, 0.06, 0.06, 6.0, sx * 2.1, 3.3, 1.4); for (let i = 0; i < 7; i++) K.box(GOLD, 0.06, 0.8, 0.06, sx * 2.1, 2.9, -1.4 + i * 1.0); }
  K.box(GOLD, 1.5, 0.14, 1.2, 0, DECK + 0.07, 0.6); K.box(RED, 1.4, 0.04, 1.1, 0, DECK + 0.16, 0.6);
  for (const sx of [-1, 1]) { K.cyl('#3a3a3a', 0.04, 0.04, 2.6, sx * 1.9, 3.8, 3.7, {}, 5); K.box('#2f8a3f', 0.28, 0.5, 0.04, sx * 1.9 - 0.16, 4.8, 3.7); K.box('#f4f0e6', 0.28, 0.5, 0.04, sx * 1.9 + 0.12, 4.8, 3.7); K.box('#c42f2a', 0.28, 0.5, 0.04, sx * 1.9 + 0.4, 4.8, 3.7); }
  // Red damask friezes, stepped mouldings and front-facing festoon lamps.
  for (const [y,r] of [[4.82,2.05],[6.97,1.55]]) {
    K.box(RED,2*r,.26,2*r-.18,0,y-.23,-2.7,{side:TRIM});
    K.box(GOLD,2*r+.08,.07,2*r-.1,0,y-.4,-2.7);
    for (let j=-6;j<=6;j++) K.bulb('#fff0b6',r*j/6,y,-2.7+r);
  }
  for (const sx of [-1,1]) {
    K.cyl(GOLD,.26,.32,.23,sx*1.9,4.5,-.9,{},8);
    K.cyl(GOLD,.25,.31,.2,sx*1.4,5.16,-1.3,{},8);
  }
  // bulbs along the cornices and the rail (they glow)
  for (let i = 0; i < 10; i++) for (const sx of [-1, 1]) {
    K.bulb('#ffe2a8', sx * 2.07, 4.82, -4.5 + i * .4);
    K.bulb('#ffe2a8', sx * 2.10, 3.37, -.62 + i * .54);
  }
  for (let i = 0; i < 12; i++) for (const sx of [-1, 1]) K.bulb(i % 2 ? '#ffd27a' : '#ffe9c0', sx * 1.58, 6.97, -4.08 + i * .25);
  for (let i = 0; i < 16; i++) for (const sx of [-1, 1]) K.bulb('#ffe2a8', sx * 2.28, 2.5, -4.2 + i * 0.58);
  for (let i = 0; i < 10; i++) K.bulb('#fff0c8', Math.cos(i / 10 * 6.283) * 1.4, 9.42, -2.7 + Math.sin(i / 10 * 6.283) * 1.4);
  // Bake warm uplighting into the existing batch, strongest on the tower.
  const geometry = K.merged('lit'), { color, position } = geometry.attributes;
  for (let i = 0; i < color.count; i++) {
    const y = position.getY(i), z = position.getZ(i);
    const gain = z < -.45 && y > 2.6 ? 1.85 + .7 * Math.cos(3*y) : 1.28;
    for (let j = 0; j < 3; j++) color.array[i*3+j] = Math.min(255, color.array[i*3+j] * gain);
  }
  const g = new THREE.Group(), lit = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: gilding(), vertexColors: true, emissive: new THREE.Color('#412318') })), glow = new THREE.Mesh(K.merged('glow'), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
  lit.castShadow = !phone; lit.receiveShadow = false; g.add(lit, glow);
  g.userData.tris = (lit.geometry.index.count + glow.geometry.index.count) / 3; g.userData.draws = 2;
  return g;
}
