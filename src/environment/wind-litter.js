// Litter in the wind: cartaccia, newspaper pages, flyers, dry leaves and the odd shopping bag lying about the street round the player, lifted and rolled along by the gusts
// and by the lapa going past. One InstancedMesh (one draw call) of a folded card, an atlas painted here in code in the manner of the trees' leaf cards (src/props/tree-detail.js):
// soft painted shapes, no outlines. The pieces live only near the player: one that falls behind or out of reach is laid down again on the ground ahead, upwind.
// Never in the sea (the terrain's shore rule, groundY < 1.6, and world.isLand) and never through a wall (walls2d). ?litter=off turns it off, ?litter=N sets the count.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';
import { fastAt } from '../roads/road-class.js';
import { litterGround, tiltCard } from './litter-ground.js';
import { pitchDepth, PALME_C, PALME_TH, PALME_S, PALME_R } from '../stadium/stadium-ground.js';   // the Barbera's and the Palme's playing areas: kept clear

const TAU = Math.PI * 2;
// kind: atlas cell, size in metres [min, max], drag (how fast it takes the wind), fall speed in the air, the gust it needs to move, lift (how readily it leaves the ground), flutter
const KINDS = [
  { name: 'cartaccia', cell: 0, size: [0.28, 0.42], drag: 1.6, fall: 1.1, need: 2.6, lift: 0.5, flut: 0.3, w: 18 },
  { name: 'giornale', cell: 1, size: [0.55, 0.72], drag: 1.3, fall: 1.4, need: 3.2, lift: 0.7, flut: 0.6, w: 9 },
  { name: 'volantino', cell: 2, size: [0.26, 0.36], drag: 1.8, fall: 0.9, need: 2.4, lift: 0.8, flut: 0.8, w: 8 },
  { name: 'platano', cell: 3, size: [0.24, 0.34], drag: 2.2, fall: 0.75, need: 2.0, lift: 1.0, flut: 1.2, w: 18 },
  { name: 'ficus', cell: 4, size: [0.18, 0.24], drag: 2.4, fall: 0.7, need: 1.9, lift: 1.0, flut: 1.3, w: 14 },
  { name: 'foglia', cell: 5, size: [0.15, 0.2], drag: 2.4, fall: 0.65, need: 1.8, lift: 1.0, flut: 1.4, w: 14 },
  { name: 'busta', cell: 6, size: [0.4, 0.52], drag: 2.6, fall: 0.35, need: 1.8, lift: 1.6, flut: 0.9, w: 6 },
  { name: 'incarto', cell: 7, size: [0.2, 0.28], drag: 1.9, fall: 0.9, need: 2.3, lift: 0.7, flut: 0.6, w: 7 },
];
const KW = KINDS.reduce((a, k) => a + k.w, 0);

// ---- the atlas: 512 x 256, eight cells of 128 px (4 across, 2 down), colour with alpha
function paintAtlas() {
  const S = 128, cv = document.createElement('canvas'); cv.width = 4 * S; cv.height = 2 * S;
  const paint = g => {   // (again after a lost context: the canvas goes once the atlas is on the GPU)
  let s = 4242; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const cell = c => [(c % 4) * S, Math.floor(c / 4) * S];
  const poly = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
  const clipCell = c => { const [x, y] = cell(c); g.save(); g.beginPath(); g.rect(x + 1, y + 1, S - 2, S - 2); g.clip(); return [x, y]; };
  // 0: cartaccia, a crumpled sheet smoothed out again: an uneven outline, facets of light and shade along the creases
  { const [x, y] = clipCell(0), cx = x + 64, cy = y + 64, out = [];
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, r = 44 + rnd() * 16; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.82]); }
    poly(out, '#e9e6dc'); g.clip();
    for (let i = 0; i < 11; i++) { const j = (i + 1) % 11, v = 200 + Math.floor(rnd() * 50); poly([[cx + (rnd() - 0.5) * 14, cy + (rnd() - 0.5) * 12], out[i], out[j]], `rgb(${v},${v - 3},${v - 12})`); }
    g.translate(cx,cy);g.rotate(.3);
    g.strokeStyle='#ac704a';g.lineWidth=2;g.strokeRect(-27,-11,54,22);
    g.font='bold 9px sans-serif';g.fillStyle='#995f3f';g.fillText('PANELLE',-21,3);
    g.restore(); }
  // 1: a newspaper page, folded once: headline, columns of grey lines, a photo; the right half a shade darker
  { const [x, y] = clipCell(1), x0 = x + 10, y0 = y + 14, w = 108, h = 100;
    poly([[x0, y0], [x0 + w, y0 + 3], [x0 + w - 2, y0 + h], [x0 + 2, y0 + h - 2]], '#dcd8cc');
    g.translate(x0,y0);
    g.fillStyle='#302f2d'; g.font='bold 14px Georgia,serif';
    g.fillText('La Vuci',5,16);
    g.font='bold 7px sans-serif'; g.fillText('PALERMO',64,15);
    g.fillRect(5,19,97,2);
    g.font='bold 10px Georgia,serif'; g.fillText('TRAFFICU!',5,34);
    // Tram windows and roofline in a tiny two-tone halftone.
    g.fillStyle='#8c8a7e'; g.fillRect(63,24,38,28);
    g.fillStyle='#484842'; g.fillRect(66,30,32,18);
    g.fillStyle='#c3c1b5'; for(let i=0;i<5;i++)g.fillRect(68+6*i,32,4,8);
    for(let c=0;c<3;c++)for(let l=0;l<19;l++){
      if(c===2&&l<5)continue;
      g.fillStyle=l===7?'#494943':'#939187';
      g.fillRect(6+33*c,38+3*l,29-((l*13+c*3)%7),l===7?2:1);
    }
    g.fillStyle='rgba(60,50,30,.16)'; g.fillRect(54,2,51,96);
    g.fillStyle='rgba(255,254,242,.5)'; g.fillRect(52,1,2,96);
    g.restore(); }
  // 2: a flyer (volantino): pink with a yellow band and a block of print
  { const [x, y] = clipCell(2), x0 = x + 26, y0 = y + 12;
    poly([[x0, y0], [x0 + 76, y0 + 2], [x0 + 75, y0 + 104], [x0 + 1, y0 + 102]], '#e78fae');
    g.translate(x0,y0);
    g.fillStyle='#55253b'; g.font='900 17px sans-serif'; g.fillText('LIVE',5,20);
    g.fillStyle='#f7cc4c'; g.fillRect(1,24,74,14);
    g.fillStyle='#55253b'; g.font='bold 10px sans-serif'; g.fillText('MAGIONE',9,35);
    g.beginPath();g.arc(38,65,23,0,TAU);g.fill();
    for(const [rad,col] of [[19,'#9c4461'],[16,'#55253b'],[8,'#f7cc4c'],[2,'#55253b']]){
      g.fillStyle=col;g.beginPath();g.arc(38,65,rad,0,TAU);g.fill();
    }
    g.fillRect(7,94,61,3);
    poly([[54,102],[74,84],[74,103]],'#ffdbbb');
    g.restore(); }
  // leaves: a lobed plane leaf, a ficus leaf, a small curled one; dry browns and dusty olive, light midrib and veins
  const leaf = (c, lobed, w, fill, rib, curl) => { const [x, y] = clipCell(c), cx = x + 64, cy = y + 64;
    g.save(); g.translate(cx, cy); g.rotate(-0.5); g.fillStyle = fill; g.beginPath();
    if (lobed) {
      g.moveTo(0,38);
      for(const [a,b] of [[-17,42],[-24,31],[-47,27],[-31,11],[-53,-12],[-32,-11],[-34,-31],[-12,-16],[0,-54],[13,-17],[34,-31],[31,-9],[51,-15],[37,7],[46,24],[26,25],[17,40]]) g.lineTo(a,b);
      g.closePath();
    }
    else { g.moveTo(0, 52); g.quadraticCurveTo(w, 0, 0, -54); g.quadraticCurveTo(-w * (curl ? 0.6 : 1), 0, 0, 52); }
    g.fill();
    // Keep veins and mottling inside the blade, including curled leaves.
    g.save();g.clip();
    g.fillStyle='rgba(49,28,7,.26)';g.fillRect(0,-56,60,108);
    for(let i=0;i<105;i++){
      g.fillStyle=i%3?'rgba(73,37,9,.28)':'rgba(255,205,103,.38)';
      g.fillRect((rnd()-.5)*(lobed?94:w),rnd()*96-48,1+rnd()*3,1+rnd()*3);
    }
    g.strokeStyle=rib; g.lineWidth=1.2;
    if (lobed) {
      for (const [a,b] of [[-47,27],[-53,-12],[-34,-31],[34,-31],[51,-15],[46,24]]) {
        g.beginPath();g.moveTo(0,28);g.lineTo(a,b);g.stroke();
      }
    } else for(let k=0;k<5;k++){
      const yy=34-k*16, reach=w*.5;
      g.beginPath();g.moveTo(-reach,yy-23);g.lineTo(0,yy);g.lineTo(reach,yy-23);g.stroke();
    }
    g.restore();
    g.strokeStyle=rib;g.lineWidth=2.3;g.beginPath();g.moveTo(0,56);g.lineTo(0,lobed?-36:-48);g.stroke();
    g.restore(); g.restore(); };
  leaf(3, true, 0, '#a26a34', '#d7b07a');
  leaf(4, false, 26, '#9b9440', '#cfc983');
  leaf(5, false, 20, '#8a4f26', '#c48a52', true);
  // 6: a white shopping bag, crumpled, the handles up, a bit see-through grey in the folds
  { const [x, y] = clipCell(6), cx = x + 64;
    poly([[cx - 40, y + 30], [cx - 30, y + 8], [cx - 18, y + 30], [cx + 18, y + 30], [cx + 30, y + 8], [cx + 40, y + 30], [cx + 46, y + 108], [cx + 10, y + 120], [cx - 30, y + 116], [cx - 48, y + 100]], '#f1f0ea');
    poly([[cx - 26, y + 34], [cx - 10, y + 40], [cx - 22, y + 104], [cx - 40, y + 98]], '#cfd1cf'); poly([[cx + 6, y + 44], [cx + 30, y + 36], [cx + 36, y + 100], [cx + 12, y + 110]], '#dcdcd6');
    g.strokeStyle='#356e92';g.lineWidth=2;g.beginPath();g.arc(cx,y+69,19,0,TAU);g.stroke();
    g.fillStyle='#356e92';g.font='bold 10px sans-serif';g.fillText('GRAZIE',cx-18,y+72);
    for(const dx of [-30,30]){
      g.clearRect(cx+dx-2,y+20,4,9);
    }
    g.restore(); }
  // 7: a sweet or crisp wrapper: red with a silver lining showing at the twisted ends
  { const [x, y] = clipCell(7), cx = x + 64, cy = y + 64;
    poly([[cx - 34, cy - 20], [cx + 34, cy - 22], [cx + 36, cy + 20], [cx - 32, cy + 22]], '#c8282c');
    poly([[cx - 34, cy - 20], [cx - 54, cy - 30], [cx - 50, cy + 30], [cx - 32, cy + 22]], '#c9ccd1'); poly([[cx + 34, cy - 22], [cx + 54, cy - 34], [cx + 56, cy + 28], [cx + 36, cy + 20]], '#b9bcc2');
    for(let i=-17;i<21;i+=6)for(const d of [-1,1])
      poly([[cx+33*d,cy+i],[cx+51*d,cy+i*1.37],[cx+51*d,cy+i*1.37+4]],'#87898d');
    g.translate(cx,cy);g.rotate(-.13);
    g.fillStyle='#f8d04e';g.fillRect(-29,-10,59,20);
    g.fillStyle='#ae3023';g.font='italic bold 14px sans-serif';g.fillText('Bedda',-22,5);
    g.restore(); }
  };
  paint(cv.getContext('2d'));
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return freeCanvas(tex, paint, false);
}

// a card of 1 x 1 folded down its middle (4 triangles), lying in the XZ plane; uv per cell from the instance (aCell)
function cardGeo() {
  const g = new THREE.BufferGeometry(), f = 0.12;   // the fold lifts the middle line a little
  const P = [-0.5, 0, -0.5, 0, f, -0.5, 0.5, 0, -0.5, -0.5, 0, 0.5, 0, f, 0.5, 0.5, 0, 0.5];
  const U = [0, 1, 0.5, 1, 1, 1, 0, 0, 0.5, 0, 1, 0];
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]); g.computeVertexNormals();
  return g;
}

export function createWindLitter({ scene, car, camera, world, groundY, floorY, walls2d, closestOnSeg, isLand, landNearby, hidden }) {
  const q = new URLSearchParams(location.search), arg = q.get('litter');
  if (arg === 'off' || typeof document === 'undefined') return { update() {} };
  const N = Math.max(0, Math.min(160, +arg || 36));
  const map = paintAtlas();
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
  mat.onBeforeCompile = sh => {   // the atlas cell of each piece rides in an instanced attribute
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = vec2((mod(aCell, 4.0) + uv.x) / 4.0, (1.0 - floor(aCell / 4.0) + uv.y) / 2.0);\n#endif');
  };
  mat.customProgramCacheKey = () => 'wind-litter-1';
  const geo = cardGeo(), cellAttr = new THREE.InstancedBufferAttribute(new Uint8Array(N), 1);
  geo.setAttribute('aCell', cellAttr);
  const im = new THREE.InstancedMesh(geo, mat, N); im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false; im.name = 'wind-litter';
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(im);

  let seed = 99173; const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const pickKind = () => { let r = rnd() * KW; for (const k of KINDS) if ((r -= k.w) <= 0) return k; return KINDS[0]; };
  const surface = litterGround(world, groundY, floorY);
  const P = [];
  for (let i = 0; i < N; i++) P.push({ k: KINDS[0], s: 0.2, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, air: false, ph: rnd() * TAU, live: false });
  const ca = Math.cos(PALME_TH), sa = Math.sin(PALME_TH);
  const onPitch = (x, z, margin = 0) => { if (pitchDepth(x, z) >= margin) return true;   // the Barbera: pitch and track
    const dx = x - PALME_C[0], dz = z - PALME_C[1];
    if (Math.abs(dx) > PALME_S / 2 + PALME_R + 1 || Math.abs(dz) > PALME_S / 2 + PALME_R + 1) return false;
    const s = dx * ca + dz * sa, t = -dx * sa + dz * ca, sc = Math.max(-PALME_S / 2, Math.min(PALME_S / 2, s)); return Math.hypot(s - sc, t) < PALME_R - margin; };   // the Stadio delle Palme's oval
  const dry = (x, z) => groundY(x, z) > 1.6 && (!isLand || isLand(x, z)) && !onPitch(x, z);   // the terrain's own shore rule (as props.js shore()), and never on the stadium grass
  // nothing in the way from (ax, az) to (bx, bz): no wall segment crosses the line
  // walls2d.some visits synchronously. Reuse the segment and predicate
  // across moving cards rather than allocating a closure per movement.
  const line = { x: 0, z: 0, dx: 0, dz: 0 };
  // A narrow market can reject all six attempts for many pieces. Any
  // wall already hit this frame can reject another ray cheaply. Re-test
  // the exact intersection and still query the grid on every cache miss.
  const blockers = [];
  let blocked = 0;
  function crosses(s) {
    const d2x = s[2] - s[0], d2z = s[3] - s[1], den = line.dx * d2z - line.dz * d2x;
    if (Math.abs(den) < 1e-9) return false;
    const dx = s[0] - line.x, dz = s[1] - line.z;
    const t = (dx * d2z - dz * d2x) / den, u = (dx * line.dz - dz * line.dx) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1;
  }
  function remember(s) {
    if (!crosses(s)) return false;
    if (blocked < 24) blockers[blocked++] = s;
    return true;
  }
  function clearLine(ax, az, bx, bz, placing = false) {
    line.x = ax; line.z = az; line.dx = bx - ax; line.dz = bz - az;
    if (placing) {
      for (let i = 0; i < blocked; i++) if (crosses(blockers[i])) return false;
    }
    return !walls2d.some(Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz), placing ? remember : crosses);
  }

  // the wind: a slow breeze off the sea that turns through the day, and gusts that sweep across the street every few seconds
  const W = { t: 0, dir: 0.7, strength: 0.6, upwind: NaN, heading: 0, fast: false };
  const wind = (x, z, out) => {
    const t = W.t, a = W.dir + 0.25 * Math.sin(t * 0.13 + x * 0.01), ca = Math.cos(a), sa = Math.sin(a), along = x * ca + z * sa;
    const g1 = Math.max(0, Math.sin(t * 0.55 - along * 0.06) - 0.35) * 2.4, g2 = Math.max(0, Math.sin(t * 1.3 - along * 0.15 + z * 0.05) - 0.55) * 2.2;
    const sp = 0.8 + 3.2 * g1 * W.strength + 2.0 * g2;
    out.x = ca * sp; out.z = sa * sp; out.s = sp; return out;
  };
  const wv = { x: 0, z: 0, s: 0 };

  let noPlacement;
  const place = (p, first, index) => {   // lay a piece down on the ground near the player, ahead and upwind, where it can be seen and nothing stands between
    // None of the six attempts can reach beyond 17 m. Preserve the
    // private random stream for the return journey (three draws per try).
    // Inside either stadium, the entire placement disc can be on the
    // exclusion surface. Keep testing individual pieces near the edge.
    if (noPlacement === undefined) noPlacement = onPitch(car.x, car.z, 17.01) || landNearby?.(car.x, car.z, 17.01) === false;
    if (noPlacement) {
      // No one reads these draws. Keep the state in a local integer so
      // advancing it doesn't write a boxed number to the closure each time.
      let bits=seed|0;
      for(let j=0;j<18;j++){
        bits ^= bits << 13;
        bits ^= bits >>> 17;
        bits ^= bits << 5;
      }
      seed=bits>>>0;
      p.live=false; p.y=-999;
      return false;
    }
    if (Number.isNaN(W.upwind)) {
      wind(car.x, car.z, wv);
      W.upwind = Math.atan2(-wv.z, -wv.x);
      W.heading = Math.atan2(car.vx || 0, car.vz || 0);
      W.fast = Math.hypot(car.vx || 0, car.vz || 0) > 3;
    }
    for (let tries = 0; tries < 6; tries++) {
      const a = rnd() < 0.5 ? W.upwind + (rnd() - 0.5) * 2.4 : W.fast ? Math.PI / 2 - W.heading + (rnd() - 0.5) * 1.6 : rnd() * TAU;
      const r = first ? 2 + rnd() * 14 : 8 + rnd() * 9, x = car.x + Math.cos(a) * r, z = car.z + Math.sin(a) * r;
      if (!dry(x, z) || !clearLine(car.x, car.z, x, z, true)) continue;
      p.k = pickKind(); p.s = p.k.size[0] + rnd() * (p.k.size[1] - p.k.size[0]);
      p.x = x; p.z = z; p.y = surface(p) + 0.015; p.vx = p.vy = p.vz = 0; p.air = false;
      p.rx = (rnd() - 0.5) * 0.3; p.ry = rnd() * TAU; p.rz = (rnd() - 0.5) * 0.3; p.wx = p.wy = p.wz = 0; p.live = true;
      if (cellAttr.array[index] !== p.k.cell) { cellAttr.array[index] = p.k.cell; cellAttr.needsUpdate = true; }
      return true;
    }
    p.live = false; p.y = -999; return false;
  };

  const hide = new THREE.Matrix4().makeScale(0, 0, 0);
  // Do not blow newspapers across a motorway windscreen or through a
  // tunnel roof. Only revisit the local road list after a move or tile load.
  let lastRoads, lastX = Infinity, lastZ = Infinity, clearRoad = false;
  function onFastRoad(x,z) {
    const key = (Math.floor(x/500)+200)*1000 + Math.floor(z/500)+200;
    const roads = world?.tiles?.get(key)?.data?.roads;
    if (roads === lastRoads && (x-lastX)**2 + (z-lastZ)**2 < 9) return clearRoad;
    lastX=x; lastZ=z; lastRoads=roads; clearRoad=false;
    if (!roads) return false;
    for (const road of roads) {
      if (road.k !== 'motorway' && road.k !== 'trunk' && !fastAt(road,x,z)) continue;
      const p=road.p, r=(road.cw || road.w || 8)/2 + 1.5;
      for (let i=2;i<p.length;i+=2) {
        const dx=p[i]-p[i-2], dz=p[i+1]-p[i-1], u=x-p[i-2], v=z-p[i-1];
        const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz || 1)));
        if ((u-t*dx)**2 + (v-t*dz)**2 < r*r) { clearRoad=true; return true; }
      }
    }
    return false;
  }
  let inited = false;
  return {
    update(dt) {
      if (!car || !isFinite(car.x)) return;
      const off = !!hidden?.() || onFastRoad(car.x,car.z);   // a Sciarra (src/sciarra/sfida.js) has its own close camera and its ring: no litter at all while it lasts
      im.visible = !off; if (off) return;
      blocked = 0;
      noPlacement = undefined;
      let drawn = 0;
      if (!inited) { inited = true; for (let i = 0; i < N; i++) place(P[i], true, i); }
      dt = Math.min(dt, 0.05); W.t += dt;
      W.dir = 0.7 + 0.35 * Math.sin(W.t * 0.021);
      W.strength = 0.6 + 0.4 * Math.sin(W.t * 0.07);
      W.upwind = NaN;
      const cvx = car.vx || 0, cvz = car.vz || 0, csp = Math.hypot(cvx, cvz), cy = groundY(car.x, car.z);
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (!p.live || (p.x - car.x) ** 2 + (p.z - car.z) ** 2 > 22 * 22) { place(p, false, i); if (!p.live) { im.setMatrixAt(i, hide); continue; } }
        if (dt > 0) {
          const k = p.k; wind(p.x, p.z, wv);
          // the lapa's wake: what is close to a fast lapa is thrown up and along
          const dx = p.x - car.x, dz = p.z - car.z, d = Math.sqrt(dx * dx + dz * dz);
          if (csp > 4 && d < 3.6 && Math.abs(p.y - cy) < 2.5) { const f = (1 - d / 3.6) * Math.min(1, csp / 14); p.vx += (cvx * 0.6 + dx / (d + 0.1) * 2) * f * dt * 6; p.vz += (cvz * 0.6 + dz / (d + 0.1) * 2) * f * dt * 6; if (!p.air) { p.air = true; p.vy = (1.6 + 2.4 * f) * k.lift; } p.wx += (rnd() - 0.5) * 12 * f; p.wz += (rnd() - 0.5) * 12 * f; }
          const fl = surface(p);
          if (!p.air) {
            const over = wv.s - k.need;
            if (over > 0) {   // the gust takes it: it slides and rolls, and the stronger ones lift it
              p.vx += (wv.x * 0.7 - p.vx) * Math.min(1, k.drag * dt * over * 0.4); p.vz += (wv.z * 0.7 - p.vz) * Math.min(1, k.drag * dt * over * 0.4);
              p.wy += (rnd() - 0.5) * 6 * dt * over; p.wx += (rnd() - 0.5) * 10 * dt * over;
              if (rnd() < dt * over * k.lift * 0.9) { p.air = true; p.vy = (0.8 + rnd() * 1.6) * k.lift * Math.min(2, over * 0.6); }
            } else { const damp = Math.max(0, 1 - 6 * dt); p.vx *= damp; p.vz *= damp; p.wx *= damp; p.wy *= damp; p.wz *= damp; p.rx *= Math.max(0, 1 - 3 * dt); p.rz *= Math.max(0, 1 - 3 * dt); }
            p.y = fl + 0.015;
          } else {   // in the air: it takes the wind, falls at its own pace, leaves see-saw
            p.vx += (wv.x - p.vx) * Math.min(1, k.drag * dt); p.vz += (wv.z - p.vz) * Math.min(1, k.drag * dt);
            p.vy += (-k.fall - p.vy) * Math.min(1, 2.2 * dt) + (wv.s > k.need + 2 ? (rnd() - 0.4) * k.lift * 3 * dt : 0);
            const fx = Math.sin(W.t * 3.1 * k.flut + p.ph) * k.flut * 0.9; p.vx += -wv.z / (wv.s + 0.1) * fx * dt * 2; p.vz += wv.x / (wv.s + 0.1) * fx * dt * 2;
            p.wx += (Math.sin(W.t * 2.3 + p.ph) * 3 - p.wx) * dt; p.wz += (Math.cos(W.t * 1.9 + p.ph) * 3 * k.flut - p.wz) * dt; p.wy += (rnd() - 0.5) * 3 * dt;
            p.y += p.vy * dt;
            if (p.y <= fl + 0.015) { p.y = fl + 0.015; p.air = false; p.vy = 0; p.rx = (rnd() - 0.5) * 0.4; p.rz = (rnd() - 0.5) * 0.4; }
            if (p.y > fl + 9) p.vy = Math.min(p.vy, -0.5);
          }
          // move, and stop at walls: a piece that would cross one bounces back off it (so the litter gathers in the corners and along the house fronts)
          const nx = p.x + p.vx * dt, nz = p.z + p.vz * dt;
          if (Math.abs(nx - p.x) + Math.abs(nz - p.z) > 1e-5) {
            if (clearLine(p.x, p.z, nx, nz) && dry(nx, nz)) { p.x = nx; p.z = nz; if (p.patch && !p.air) p.y = surface(p) + 0.015; }
            else { p.vx *= -0.25; p.vz *= -0.25; p.wx *= 0.5; }
          }
          p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
          if (!p.air) { p.rx = Math.max(-0.5, Math.min(0.5, p.rx)); p.rz = Math.max(-0.5, Math.min(0.5, p.rz)); }   // on the ground it stays more or less flat
        }
        // never in the camera's face: a piece shrinks away within 2.6 m of the lens and is gone inside 1.4 m
        let scale = p.s;
        if (camera) {
          const cp = camera.position, x = p.x - cp.x, y = p.y - cp.y, z = p.z - cp.z;
          const d2 = x*x + y*y + z*z;
          if (d2 <= 1.4 * 1.4) { im.setMatrixAt(i, hide); continue; }
          if (d2 < 2.6 * 2.6) {
            const near = (Math.sqrt(d2) - 1.4) / 1.2;
            scale *= near * near * (3 - 2 * near);
          }
        }
        drawn = i + 1;
        // Three's XYZ Euler matrix with uniform scale, written straight
        // into the instance buffer (one float rounding per component).
        const a = Math.cos(p.rx), b = Math.sin(p.rx), c = Math.cos(p.ry), d = Math.sin(p.ry);
        const e = Math.cos(p.rz), f = Math.sin(p.rz), m = im.instanceMatrix.array, o = i * 16;
        m[o] = c * e * scale; m[o+1] = (a*f + b*e*d) * scale; m[o+2] = (b*f - a*e*d) * scale; m[o+3] = 0;
        m[o+4] = -c * f * scale; m[o+5] = (a*e - b*f*d) * scale; m[o+6] = (b*e + a*f*d) * scale; m[o+7] = 0;
        m[o+8] = d * scale; m[o+9] = -b * c * scale; m[o+10] = a * c * scale; m[o+11] = 0;
        if (p.patch && !p.air) tiltCard(m, o, p);
        m[o+12] = p.x; m[o+13] = p.y + p.s * 0.02; m[o+14] = p.z; m[o+15] = 1;
      }
      // Keep stable slots for wind and collisions. Empty water has
      // neither a draw nor an instance upload.
      // Segment metadata can keep an unloaded city tile alive.
      for (let i = 0; i < blocked; i++) blockers[i] = null;
      im.count = drawn;
      if (!drawn) im.visible = false;
      if (drawn) im.instanceMatrix.needsUpdate = true;
    },
    get count() { return N; },
  };
}
