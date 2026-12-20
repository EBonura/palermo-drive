// City landmarks: the drivable city gates. Registered in src/landmarks/landmarks-city.js.
//  - Porta Nuova: the model is in src/landmarks/landmarks.js (centro), this file only gives it its collision (the two piers, the passage stays open)
//  - Porta dei Greci: the gate block of the Palazzo Forcella De Seta, a round arch through a three-storey block with pointed windows
//  - Porta Sant'Agata: the rough Norman wall with a pointed arch beside the Piazza Porta Sant'Agata
// Porta Felice (src/landmarks/landmarks.js) stays two open pylons; Porta Carini (below) and Porta di Vicari (src/landmarks/round2/lmc-r2-g1.js) are pairs without a lintel: no arch to drive through.
// Collision is 2D against wall segments (src/player/vehicle.js): a landmark can hand world.js `walls` ([x0,z0,x1,z1]) and `dropWalls` (building ids whose
// footprint walls are not registered), so the passages are open for the car and the piers still block it.
// Checked against Wikimedia Commons photos (Category:Porta dei Greci, Category:Porta Sant'Agata (Palermo), Category:Porta Nuova (Palermo)) and the OSM
// tunnel=building_passage way "Porta dei Greci" (the road under the block).
import * as THREE from 'three';
import {
  PI, bx, box, lathe, begin, end, defMat, part, prism, mul, tr, rotY, frame, obb, groundRange, groundY, initShared, paintFacade, paintAshlar, noiseDots, streaks, ringSegs, RNG,
} from './lmc-kit.js';

// ---------------------------------------------------------------------------------------------------
// geometry helpers
// ---------------------------------------------------------------------------------------------------
// local frame at c facing n (the passage axis): local +z along n, local +x = lateral (n.z, -n.x), as frame() in lmc-kit
const W2 = (c, n, lx, lz) => [c[0] + lx * n[1] + lz * n[0], c[1] - lx * n[0] + lz * n[1]];
const rectRing = (c, n, x0, x1, z0, z1) => [W2(c, n, x0, z0), W2(c, n, x1, z0), W2(c, n, x1, z1), W2(c, n, x0, z1)];
// Sutherland-Hodgman against the line lat = t (lat = dot(p - c, lam)); keep the side `above` (lat >= t) or below
function clipRing(ring, c, lam, t, above) {
  const s = above ? 1 : -1, f = p => s * ((p[0] - c[0]) * lam[0] + (p[1] - c[1]) * lam[1] - t), out = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const k = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  }
  return out;
}
const flatTo = (pts) => pts.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
const segsOf = (...rings) => rings.flatMap(r => ringSegs(flatTo(r)));
// the walls of a passage: the outlines of its two piers
const pierWalls = (c, n, hw, W, D) => segsOf(rectRing(c, n, -W / 2, -hw, -D / 2, D / 2), rectRing(c, n, hw, W / 2, -D / 2, D / 2));

// ---------------------------------------------------------------------------------------------------
// Porta Nuova: collision only. The model (landmarks.js) stands on the OSM footprint w815701117 (18 x 18 m, axis along the Corso, ENE); its
// 5.8 m wide passage is cut right through. The footprint's own walls would close the street, so they are dropped and the two piers replace them.
// ---------------------------------------------------------------------------------------------------
export const NUOVA = { c: [-750.8, 395.6], n: [0.907, -0.42], W: 18.0, D: 18.0, PW: 5.8, PH: 8.6 };
export const PORTA_NUOVA = {
  name: 'Porta Nuova (passage)', x: NUOVA.c[0], z: NUOVA.c[1], radius: 30, skipIds: [], dropWalls: ['w815701117'],
  walls: pierWalls(NUOVA.c, NUOVA.n, NUOVA.PW / 2, NUOVA.W, NUOVA.D),
  build: () => null,
};

// ---------------------------------------------------------------------------------------------------
// Porta dei Greci: the passage under the palace block between Piazza della Kalsa and the Foro Italico (OSM tunnel way from (1109.5,-43.1) to
// (1120.2,-52.6), 14.3 m). Round arch about 5.6 m wide and 6.4 m high in a plastered block 19 m wide and 17 m tall (on the square, two red and one green pointed window
// over the arch, a group of pointed lights on the top storey), flanked by lower wings that carry on along the OSM strip.
// ---------------------------------------------------------------------------------------------------
const GREC_RING = [[1090.7, -63.0], [1101.9, -51.3], [1106.7, -46.1], [1109.5, -43.1], [1111.9, -40.4], [1116.8, -35.0], [1132.8, -18.7], [1134.5, -17.0], [1145.3, -4.6], [1141.7, -1.5],
  [1144.6, 1.7], [1131.4, 13.7], [1130.7, 16.3], [1130.7, 18.4], [1132.0, 21.0], [1133.5, 22.5], [1135.9, 23.1], [1138.2, 23.0], [1143.3, 21.2], [1155.9, 16.4], [1181.6, 6.6], [1145.5, -27.7],
  [1127.8, -45.7], [1122.4, -50.6], [1120.2, -52.6], [1116.9, -55.9], [1112.0, -60.8], [1110.0, -62.9], [1100.8, -72.5]];
const G = (() => {
  const a = [1109.5, -43.1], b = [1120.2, -52.6], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return { c, n, lam: [n[1], -n[0]], D: l, hw: 2.8, BW: 19, bottom: -2, AH: 6.4, Hc: 17.0, Hw: 12.2 };
})();
// The irregular palace footprint used to extend across the straight piers.
// A walker pushing against that diagonal would drift into the passage.
// Use the same cut as the visible wings and the exact pier corners.
const grecWings = [false,true].map(right =>
  clipRing(GREC_RING, G.c, G.lam, right ? G.BW/2 : -G.BW/2, right));
function grecWalls() {
  const { c, n, BW, hw, D } = G;
  return [
    ...segsOf(...grecWings),
    ...ringSegs(rectRing(c,n,-BW/2,-hw,-D/2,D/2)),
    ...ringSegs(rectRing(c,n,hw,BW/2,-D/2,D/2))
  ];
}
// The square has lancets with red and green glazing. The Foro Italico
// elevation has seven round-headed windows. Share the original 512² map.
function paintGrecFront(g, w, h) {
  const { BW, Hc, AH, hw, bottom } = G;
  const spring = AH - hw;
  const band = (x, y, width, height, c) => {
    g.fillStyle = c; g.fillRect(x, y, width, height);
  };
  function light(x, bottom, top, width, glass, pointed) {
    function outline(r, h, c) {
      g.fillStyle = c; g.beginPath(); g.moveTo(x-r,bottom); g.lineTo(x-r,h-r);
      if (pointed) {
        g.quadraticCurveTo(x-r,h-r*.46,x,h+.14);
        g.quadraticCurveTo(x+r,h-r*.46,x+r,h-r);
      } else g.arc(x,h-r,r,PI,0,true);
      g.lineTo(x+r,bottom); g.fill();
    }
    const r = width/2;
    outline(r+.11, top+.12, '#977959');
    outline(r, top, '#312328');
    outline(r-.075, top-.15, glass);
    for (const f of [.34,.66]) band(x-r,bottom+(top-bottom)*f,width,.085,'#302326');
    band(x-r-.13,bottom-.09,width+.26,.09,'#6b513c');
  }
  for (const sea of [true,false]) {
    g.save();
    g.translate(w/2,sea ? h/2 : h);
    g.scale(w/BW,-h/(2*(Hc-bottom)));
    g.translate(0,-bottom);
    g.beginPath(); g.rect(-BW/2,bottom,BW,Hc-bottom); g.clip();
    band(-BW/2,bottom,BW,Hc-bottom,sea ? '#c4ab8b' : '#cbb192');
    band(-BW/2,bottom,BW,1.1-bottom,'#a59077');
    if (sea) {
      for (let i=-3;i<=3;i++) {
        const x = i*2.25;
        light(x,11.75,14.86,1.16,'#38404b',false);
        band(x-.63,9.96,1.26,1.12,'#514239');
        band(x-.81,11.08,1.62,.17,'#ebd6b4');
        if (Math.abs(i)>1) {
          band(x-.79,5.28,1.58,3.25,'#ebd6b4');
          band(x-.6,5.55,1.2,2.56,'#423638');
          band(x-.96,8.53,1.92,.18,'#83684d');
        }
      }
      for (let i=-4;i<4;i++) {
        const x=(i+.5)*2.25;
        band(x-.25,11.48,.59,4.54,'#937659');
        band(x-.25,11.48,.44,4.54,'#e0ccaf');
        band(x-.37,15.31,.74,.23,'#efdbb6');
      }
      band(-BW/2,9.06,BW,.52,'#876950');
      band(-BW/2,9.37,BW,.26,'#ebd9b7');
    } else {
      for (const x of [-9.1,-4.46,4.46,9.1]) {
        band(x-.09,.08,.17,16,'#725c49');
        band(x-.09,.08,.05,16,'#d8ba8d');
      }
      for (const x of [-6.67,0,6.67]) {
        light(x,7.76,9.87,1.26,x ? '#d82d50' : '#365551',true);
        const count = x ? 3 : 5;
        for (let j=0;j<count;j++) light(x+(j-count/2+.5)*.96,11.4,12.96,.83,'#33323c',true);
      }
    }
    band(-BW/2,11.26,BW,.14,'#745b44');
    band(-BW/2,11.4,BW,.09,'#f8dfb3');
    for (let x=-9.32;x<9.5;x+=.54) band(x,15.77,.34,.34,'#715944');
    // Rough blocks at the foot and wedge joints around the arch.
    const rnd = RNG(sea ? 417 : 418);
    for (const sign of [-1,1]) for (let j=0;j<8;j++) {
      for (let i=0;i<8;i++) {
        if (j>1 && i>1 && rnd()<j/9) continue;
        const x=sign*(hw+i*.82+(j%2)*.3);
        band(x,j*.43,.78*sign,.4,rnd()<.5?'#ab9076':'#c1a686');
      }
    }
    g.strokeStyle='#b49a7d'; g.lineWidth=.33;
    g.beginPath(); g.arc(0,spring,hw+.15,0,PI); g.stroke();
    g.strokeStyle='#83674c'; g.lineWidth=.04; g.beginPath();
    for(let i=0;i<=21;i++){
      const a=i*PI/21, x=Math.cos(a), y=Math.sin(a);
      g.moveTo(x*hw,spring+y*hw); g.lineTo(x*(hw+.33),spring+y*(hw+.33));
    }
    g.stroke(); g.restore();
  }
  noiseDots(g, w, h, 1500, 3, 411, ['rgba(110,85,50,0.1)', 'rgba(255,245,215,0.1)']);
}

// Triangulate the piers separately. The walk index uses the lowest point
// of each vertical triangle, so a diagonal from the ground to the opposite
// roof corner would turn the passage into an invisible wall.
function grecPassage(M) {
  const { D, BW, Hc, AH, hw, bottom } = G;
  const spring = AH-hw;
  const curve = new THREE.ArcCurve(0,spring,hw,PI,0,true).getPoints(16);
  const path = [new THREE.Vector2(-hw,bottom), ...curve, new THREE.Vector2(hw,bottom)];
  const arch = new THREE.Shape([
    new THREE.Vector2(-BW/2,spring), ...curve, new THREE.Vector2(BW/2,spring),
    new THREE.Vector2(BW/2,Hc), new THREE.Vector2(-BW/2,Hc)
  ]);
  const piers = [-1,1].map(sign => {
    const pier = new THREE.Shape();
    pier.moveTo(sign*hw,bottom); pier.lineTo(sign*BW/2,bottom);
    pier.lineTo(sign*BW/2,spring); pier.lineTo(sign*hw,spring); pier.closePath();
    return pier;
  });
  const face = new THREE.ShapeGeometry([arch,...piers], 8);
  const vScale = .5/(Hc-bottom);
  for (const sign of [-1,1]) {
    part('grFront', face, { M, p:[0,0,sign*D/2], ry:sign>0 ? 0 : PI,
      uv:'keep', uvk:[1/BW,vScale], uvo:[.5,(sign>0 ? .5 : 0)-bottom*vScale], noao:true });
    part('flat', new THREE.PlaneGeometry(D,Hc-bottom), { M, p:[sign*BW/2,(Hc+bottom)/2,0],
      ry:sign*PI/2, c:'#c3ab8d' });
  }
  // Unroll the wall and barrel by distance to keep the masonry courses
  // continuous across the spring line. No sill across the through street.
  const xyz=[], tex=[], indices=[];
  let length=0;
  for(let i=0;i<path.length;i++){
    const pt=path[i], k=i*2;
    if(i) {
      length+=pt.distanceTo(path[i-1]);
      indices.push(k-2,k,k-1, k,k+1,k-1);
    }
    xyz.push(pt.x,pt.y,-D/2, pt.x,pt.y,D/2);
    tex.push(0,length, D,length);
  }
  const lining=new THREE.BufferGeometry();
  lining.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  lining.setAttribute('uv',new THREE.Float32BufferAttribute(tex,2));
  lining.setIndex(indices);
  lining.computeVertexNormals();
  part('grVault',lining,{M,uv:'keep',uvk:[1/3.3,1/3.3],c:'#d3c4b3',noao:true});
}
function buildGreci() {
  initShared();
  const { c, n, D, BW, Hc, Hw } = G;
  const gr = groundRange(GREC_RING), gy = groundY(c[0], c[1]), M = frame(c[0], gy, c[1], n[0], n[1]);
  begin(gy);
  defMat('grFront', 512, 512, [BW, Hc], paintGrecFront);
  defMat('grWing', 256, 256, [4.4, Hw], (g, w, h) => paintFacade(g, w, h, 4.4, Hw, { base: '#d9c18e', trim: '#ecdcb0', glass: '#2d2a28', seed: 421, plinth: { h: 1.0, c: '#bda677' }, grime: 1,
    bands: [{ y: 4.4, h: 0.25, c: '#ead8a9' }, { y: 8.0, h: 0.25, c: '#ead8a9' }, { y: 11.3, h: 0.7, c: '#ead8a9' }],
    rows: [{ y0: 1.5, y1: 3.7, xs: [2.2], w: 1.0, kind: 'rect', fr: 0.12 }, { y0: 5.2, y1: 7.5, xs: [2.2], w: 1.0, kind: 'rect', shut: 'open', fr: 0.12 }, { y0: 8.8, y1: 10.9, xs: [2.2], w: 0.9, kind: 'rect', shut: 'open', fr: 0.1 }], shut: '#556a56' }));
  defMat('grVault', 128, 128, [3.3, 3.3], (g, w, h) => paintAshlar(g, w, h, 3.3, 3.3, 0.5, 1.1, '#9a8c70', '#5c5240', 413, 2, 0.1), { side: THREE.DoubleSide });
  // wings: the OSM strip beyond the block, a stone foot down to the lowest ground under it
  for (const wing of grecWings) {
    if (wing.length < 3) continue;
    prism('grWing', wing, gy, gy + Hw, { uvo: [0, -gy / Hw] });
    prism('stone', wing, Math.min(gr.lo, gy) - 1.5, gy, { c: '#b9a98a' });
    prism('flat', wing, gy + Hw, gy + Hw + 0.25, { c: '#8f8a82' });
    for (let i = 0; i < wing.length; i++) {
      const A = wing[i], B = wing[(i + 1) % wing.length], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); if (l < 1.2) continue;
      bx('flat', frame((A[0] + B[0]) / 2, gy + Hw - 0.5, (A[1] + B[1]) / 2, -dz / l, dx / l), -l / 2, l / 2, 0, 0.8, -0.45, 0.45, { c: '#e6d6a8' });
    }
  }
  grecPassage(M);
  bx('flat', M, -BW/2-.33, BW/2+.33, Hc-.91, Hc-.67, -D/2-.4, D/2+.4, { c:'#e6cdab' });
  bx('flat', M, -BW/2, BW/2, Hc-.67, Hc+.5, -D/2, D/2, { c:'#928274' });
  return end('Porta dei Greci');
}
export const PORTA_GRECI = {
  name: 'Porta dei Greci', x: G.c[0], z: G.c[1], radius: 60, skipIds: ['w49683271'], dropWalls: ['w49683271'], walls: grecWalls(), build: buildGreci,
};

// ---------------------------------------------------------------------------------------------------
// Porta Sant'Agata: a 14 m stretch of the rough Norman wall of blocks and tuff, 8.4 m tall, 2.4 m thick, with the pointed arch (3.6 m wide, 6 m to
// the crown, a recessed round arch inside it). It stands at the south edge of Via Cesare Battisti where the OSM footway "Piazza Porta Sant'Agata" meets the
// street; OSM has no object for the wall, so the position comes from the Commons photo geotags and Wikidata (38.1095 N 13.3617 E), good to a few metres.
// ---------------------------------------------------------------------------------------------------
export const SANTAGATA = { c: [39.8, 674.4], n: [0.24, 0.9708], W: 14, T: 2.4, hw: 1.8, H: 8.4, AH: 5.2 };
function buildSantAgata() {
  initShared();
  const { c, n, W, T, hw, H, AH } = SANTAGATA, gy = groundY(c[0], c[1]), M = frame(c[0], gy, c[1], n[0], n[1]), rn = RNG(431);
  begin(gy);
  defMat('saWall', 256, 256, [3.2, 3.2], (g, w, h) => {
    paintAshlar(g, w, h, 3.2, 3.2, 3.2 / 13, 0.55, '#c5af94', '#847057', 432, 2, 0.16);
    noiseDots(g, w, h, 900, 4, 433, ['rgba(70,55,35,0.16)', 'rgba(235,220,180,0.14)', 'rgba(60,70,45,0.1)']);
    streaks(g, w, h, 16, 434, 0.18, 120, '50,40,25');
  });
  defMat('saVault', 128, 128, [2.4, 2.4], (g, w, h) => paintAshlar(g, w, h, 2.4, 2.4, 0.3, 0.65, '#a39278', '#5e5240', 435, 2, 0.1), { side: THREE.DoubleSide });
  // Both profiles are continuous with the masonry. The old hanging half
  // cylinder left sky visible between the lower round arch and the vault.
  const bottom = -.72, spring = AH - hw, crown = spring + 1.45 * hw;
  const wall = new THREE.Shape();
  wall.moveTo(-W / 2, bottom); wall.lineTo(-hw, bottom); wall.lineTo(-hw, spring);
  wall.quadraticCurveTo(-hw, spring + .75 * hw, 0, crown);
  wall.quadraticCurveTo(hw, spring + .75 * hw, hw, spring);
  wall.lineTo(hw, bottom); wall.lineTo(W / 2, bottom);
  // A weathered crest cut into the same slab avoids six box seams.
  for (let i=0; i<=6; i++) wall.lineTo(W/2-i*W/6,H+.08+rn()*.21);
  wall.closePath();
  part('saWall', new THREE.ExtrudeGeometry(wall, { depth: T, bevelEnabled: false, curveSegments: 6 }),
    { M: mul(M, tr(0, 0, -T / 2)), uv: 'keep', uvk: [1 / 3.2, 1 / 3.2], uvo: [0.5, 0] });
  // Recessed diaphragm, sunk into the jambs. On the square side the arch
  // is pointed. Looking back through it the soffit is visibly round.
  const inset = new THREE.Shape(), radius = hw + .02;
  inset.moveTo(-radius, spring); inset.absarc(0, spring, radius, PI, 0, true);
  inset.lineTo(radius, crown+.08); inset.lineTo(-radius, crown+.08); inset.closePath();
  part('saVault', new THREE.ExtrudeGeometry(inset, { depth:.44, bevelEnabled:false, curveSegments:4 }),
    { M:mul(M,tr(0,0,-.26)), uv:'keep', uvk:[1/2.4,1/2.4], c:'#aa9b87' });
  for (const sg of [-1, 1]) {
    const ring = new THREE.Shape(), q = hw + .49;
    ring.moveTo(-q, bottom); ring.lineTo(-q, spring);
    ring.quadraticCurveTo(-q, spring + q*.75, 0, crown+.53);
    ring.quadraticCurveTo(q, spring + q*.75, q, spring); ring.lineTo(q, bottom);
    ring.lineTo(hw, bottom); ring.lineTo(hw, spring);
    ring.quadraticCurveTo(hw, spring + hw*.75, 0, crown);
    ring.quadraticCurveTo(-hw, spring + hw*.75, -hw, spring); ring.lineTo(-hw, bottom);
    part('stone', new THREE.ShapeGeometry(ring, 6), { M:mul(M,mul(tr(0,0,sg*(T/2+.006)),rotY(sg>0?0:PI))), c:'#fff9ea' });
  }
  // Two broken coping stones, traces of wall ribs and a pale plaque.
  for (const [x0,x1] of [[-6.95,-4.38],[-1.65,6.98]])
    bx('stone',M,x0,x1,H-.48,H-.23,T/2-.1,T/2+.22,{c:'#c6b196'});
  for (const x of [-3.96,-3.14])
    bx('saWall',M,x-.13,x+.13,-.3,H-.21,T/2-.05,T/2+.09,{c:'#faf6ed'});
  bx('saWall',M,1.83,2.61,2.81,3.32,T/2-.02,T/2+.09,{c:'#ffffff',noao:true});
  return end("Porta Sant'Agata");
}
export const PORTA_SANT_AGATA = {
  name: "Porta Sant'Agata", x: SANTAGATA.c[0], z: SANTAGATA.c[1], radius: 30, skipIds: [], walls: pierWalls(SANTAGATA.c, SANTAGATA.n, SANTAGATA.hw, SANTAGATA.W, SANTAGATA.T), build: buildSantAgata,
};

// ---------------------------------------------------------------------------------------------------
// Porta Carini (Via Porta Carini at the Capo market): not an arch but two baroque pylons facing each other across the street, 7 m apart, pilastered shafts
// under a heavy cornice, a stone balustrade and four urns across the street face (Commons: Porta Carini (Palermo) 19 06 2026, Porta Carini - panoramio). OSM has both
// as small building footprints (w566758785, w279884676); their own walls stay, the street between them is open.
// ---------------------------------------------------------------------------------------------------
const CARINI = { west: [[-663.9, -386.9], [-663.3, -382.3], [-667.5, -382.2], [-668.1, -387.1]], east: [[-652.7, -390.8], [-651.2, -385.9], [-655.2, -385.0], [-656.6, -389.3]] };
function buildCariniPylon(ring) {
  return () => {
    initShared();
    const H = 11.2, ob = obb(ring), gr = groundRange(ring), gy = gr.hi + 0.1, ry = Math.atan2(ob.ux, ob.uz) + PI / 2;
    begin(gy);
    // The town-facing edge is the last edge in both mapped rings. Align
    // the relief with that edge rather than projecting stripes in world UVs.
    const A=ring[3], B=ring[0], dx=B[0]-A[0], dz=B[1]-A[1], w=Math.hypot(dx,dz);
    const M=frame((A[0]+B[0])/2,gy,(A[1]+B[1])/2,dz/w,-dx/w);
    defMat('caWall', 128, 256, [4.6, H], (g, w, h) => {
      paintAshlar(g,w,h,4.6,H,H/21,.98,'#c4a981','#947857',441,1,.1);
      noiseDots(g,w,h,1200,3,442,['#68543e30','#efe4cb44']);
      streaks(g,w,h,16,443,.21,124,'60,40,20');
    });
    box('stone', ob.w + 0.45, 1.0, ob.d + 0.45, { p: [ob.cx, gy - 0.5, ob.cz], ry, c: '#a79275' });
    prism('caWall', ring, gy, gy + H, { uvo: [0, -gy / H] });
    // Three engaged pilasters, rusticated bases and projecting capitals.
    for (const t of [-.36,0,.36]) {
      const x=t*w;
      for (const [lo,hi,half,d,c] of [
        [.48,2.42,.46,.29,'#ede5d4'],[2.42,2.62,.5,.33,'#cfbca1'],
        [2.62,8.92,.4,.25,'#fffdf8'],[8.92,9.18,.48,.31,'#efd8b8'],
        [9.18,9.41,.56,.41,'#ffeace']])
        bx('caWall',M,x-half,x+half,lo,hi,-.1,d,{c,noao:true});
    }
    for (const [lo,hi,extra,d,c] of [[9.41,9.62,.08,.28,'#f8e0bf'],[9.62,10.46,0,.16,'#fbefdc'],[10.46,10.66,.12,.36,'#e7d3ab']])
      bx('stone',M,-w/2-extra,w/2+extra,lo,hi,-.11,d,{c});
    box('stone', ob.w+.81,.54,ob.d+.81,{p:[ob.cx,gy+H-.54,ob.cz],ry,c:'#d6bd96'});
    box('caWall', ob.w-.48,1.12,ob.d-.48,{p:[ob.cx,gy+H,ob.cz],ry,c:'#a39077'});
    // Four stone urns on the street elevation. A simpler turned profile
    // pays for the masonry underneath.
    for (const x of [-.418,-.14,.14,.418]) {
      bx('stone',M,x*w-.3,x*w+.3,H,H+1.28,-.53,.1,{c:'#ffedca'});
      bx('stone',M,x*w-.36,x*w+.36,H+1.28,H+1.44,-.58,.16,{c:'#d6bd96'});
    }
    for (const x of [-.418,-.14,.14,.418]) {
      lathe('stone',[[.16,0],[.413,.5],[.352,.73],[.135,.86],[0,1.12]],5,
        { M,p:[x*w,H+1.44,-.21], c:'#fff3d9' });
    }
    if (ring===CARINI.west) bx('stone',M,-.36,.36,3.08,3.42,.24,.3,{c:'#f5edd9'});
    return end('Porta Carini pylon');
  };
}
export const PORTA_CARINI_W = { name: 'Porta Carini, west pylon', x: -665.8, z: -384.6, radius: 20, skipIds: ['w566758785'], build: buildCariniPylon(CARINI.west) };
export const PORTA_CARINI_E = { name: 'Porta Carini, east pylon', x: -654.0, z: -387.6, radius: 20, skipIds: ['w279884676'], build: buildCariniPylon(CARINI.east) };

export const GATES = [PORTA_NUOVA, PORTA_GRECI, PORTA_SANT_AGATA, PORTA_CARINI_W, PORTA_CARINI_E];
