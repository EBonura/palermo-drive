// Ramps: wedges standing in the streets that the lapa can drive up and leave the ground from (the air physics of the sphere model, src/player/vehicle-sphere.js).
// Two kinds, both one rigid piece with a height profile along its length: a plain "rampa" (a steel kicker) and a parked car transporter trailer, whose loading
// ramp leads up on to the bed and on to the rise over the cab. The surface is absolute (a base height plus the profile), so a ramp on a sloping street stays one solid
// piece; the base is the lowest ground under its footprint and is looked up again every half second while the tiles around it improve.
//
// The physics asks surfaceAt(x, z) (the height of the top, or NaN when there is no ramp there) and the sphere model takes the higher of the ground and that.
// The meshes are two merged geometries (one per kind, built once, all ramps of a kind in one draw call each) that are only visible within SEE metres.
// Each piece stands on the right of its street as road works do: barrier boards on both flanks from 6 m before the foot to 3 m after the lip, cones, a "lavori in corso" sign
// on its pole. The boards on the traffic side are walls for the lapa below 3.2 m/s and break off above it, and the cones fly when it hits them: both are bodies (gravity, spin, bounces, then they lie where they fell). The traffic steers round the whole zone (it sees it as one long parked obstacle, zonesNear below) and no
// car is parked inside it (src/props/props.js reads the same list, src/roads/ramp-spots.js).
// ?ramp=x,z,th[,kind][;x,z,th...] puts ramps there instead (screenshots, tests); kind is 'ramp' or 'truck'.
import * as THREE from 'three';
import { KINDS, placed, ZONE_BEFORE, ZONE_AFTER } from './ramp-spots.js';
import { barrierModel, beaconModel, coneModels, rampModel } from './worksite-models.js';
import { worksiteAtlas } from './worksite-atlas.js';
import { hooks } from '../core/core.js';
import { sfx } from '../audio/sfx.js';   // where they stand and the shapes (shared with the props and the traffic)

const SEE = 450, EDGE = 0.3;
export function createRamps(env) {
  const { scene, camera, groundY, walls2d, raisedMask, CURB } = env;   // raisedMask, CURB: a kerb or pavement is a little above the terrain (the cones stand on it)
  const zones = placed(), list = zones.map(p => ({ x: p.x, z: p.z, th: p.th, kind: p.kind }));
  const q = new URLSearchParams(location.search).get('ramp');   // ?ramp=x,z,th[,kind];...
  if (q) { list.length = 0; for (const t of q.split(';')) { const [x, z, th, kind] = t.split(','); list.push({ x: +x, z: +z, th: +th || 0, kind: kind || 'ramp' }); } }
  for (const r of list) {
    const K = KINDS[r.kind]; r.K = K; r.L = K.profile[K.profile.length - 1][0]; r.hw = K.w / 2;
    r.sn = Math.sin(r.th); r.cs = Math.cos(r.th); r.base = NaN; r.reach = Math.hypot(r.L, r.hw) + 1;
  }
  // the lowest ground under the footprint, so the foot of the ramp is never in the air
  function lowest(r) {
    let y = 1e9;
    for (const s of [0, r.L * 0.5, r.L]) for (const t of [-r.hw, 0, r.hw]) y = Math.min(y, groundY(r.x + r.sn * s + r.cs * t, r.z + r.cs * s - r.sn * t));
    return y - 0.02;
  }
  const heightAt = (K, s) => {
    const p = K.profile; if (s < p[0][0] || s > p[p.length - 1][0]) return NaN;
    for (let i = 1; i < p.length; i++) if (s <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (s - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
    return p[p.length - 1][1];
  };
  // absolute height of the top at (x, z), or NaN: for the physics. A handful of ramps, so a plain loop after a cheap distance test.
  function surfaceAt(x, z) {
    for (let i = 0; i < list.length; i++) {
      const r = list[i], dx = x - r.x, dz = z - r.z;
      if (dx > r.reach || dx < -r.reach || dz > r.reach || dz < -r.reach || r.base !== r.base) continue;
      const s = dx * r.sn + dz * r.cs, t = Math.abs(dx * r.cs - dz * r.sn);
      if (t > r.hw) continue;
      const h = heightAt(r.K, s); if (h !== h) continue;
      return r.base + h * Math.min(1, (r.hw - t) / EDGE);
    }
    return NaN;
  }

  // ---------- the meshes ----------
  const signTex = worksiteAtlas();
  const mat = new THREE.MeshStandardMaterial({ map: signTex, roughness: .78, metalness: .08, side: THREE.DoubleSide });
  const stickerMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: .6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const netTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d');   // the orange plastic net: a diamond lattice of strands, open between
    x.strokeStyle = '#f26a14'; x.lineWidth = 5; x.lineCap = 'butt';
    for (let k = -3; k <= 3; k++) { x.beginPath(); x.moveTo(k * 32, 0); x.lineTo(k * 32 + 64, 64); x.stroke(); x.beginPath(); x.moveTo(k * 32, 64); x.lineTo(k * 32 + 64, 0); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
  const signMat = new THREE.MeshStandardMaterial({ map: signTex, alphaTest: 0.4, roughness: 0.55, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const netMat = new THREE.MeshStandardMaterial({ map: netTex, alphaTest: 0.35, roughness: 0.8, side: THREE.DoubleSide });
  const meshes = {}, geos = {};
  for (const kind of Object.keys(KINDS)) {
    const mine = list.filter(r => r.kind === kind); if (!mine.length) continue;
    geos[kind] = rampModel(kind);
    const m = new THREE.InstancedMesh(geos[kind], mat, mine.length);
    m.castShadow = true; m.receiveShadow = true; m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const ex = [new THREE.InstancedMesh(geos[kind].userData.signs, signMat, mine.length), new THREE.InstancedMesh(geos[kind].userData.net, netMat, mine.length)];
    for (const e of ex) { e.visible = false; e.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    ex[1].castShadow = true; scene.add(m, ...ex); meshes[kind] = { m, mine, ex };
  }
  // ----- the cones: one cone (with its square foot and the sticker) instanced for all of them, each standing on the ground under it, not on the ramp's base (a kerb or a camber would bury it) -----
  const coneGeos = coneModels();
  // where the cones stand, in each ramp's frame (x to its left, s along it): a taper out into the street in front, three at the end, two at the entrance
  const coneSpots = r => { const hw = r.K.w / 2, bx0 = -ZONE_BEFORE, bx1 = r.L + ZONE_AFTER; return [[hw + 1.2, bx0 - 1.2], [hw + 1.9, bx0 - 3.4], [hw + 2.6, bx0 - 5.6], [hw + 0.55, bx1 + 0.9], [-(hw + 0.45), bx1 + 0.9], [hw + 1.7, bx1 + 0.9], [-hw, bx0 - 0.5], [hw, bx0 - 0.5]]; };
  const NC = coneSpots(list[0] || { K: KINDS.ramp, L: 10 }).length, coneN = list.length * NC;
  const hasSticker = i => { let h = Math.imul(i + 1, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) % 5 === 0; };   // the same cones every time: about a fifth of them
  let coneMesh = null, stickMesh = null;
  if (coneN) {
    coneMesh = new THREE.InstancedMesh(coneGeos.g, mat, coneN); stickMesh = new THREE.InstancedMesh(coneGeos.sg, stickerMat, coneN);
    for (const m of [coneMesh, stickMesh]) { m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    coneMesh.castShadow = true; coneMesh.receiveShadow = true; scene.add(coneMesh, stickMesh);
  }
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3(), v3 = new THREE.Vector3();
  const gAt = (x, z) => groundY(x, z) + (raisedMask && raisedMask(x, z) ? CURB : 0);

  // ----- the barrier boards: 2 m of striped board on its folding frame, each one its own instance, so the lapa can smash it; a lamp on the first and the last -----
  const PL = 2.0, BOARD_THR = 3.2;   // metres of board per piece; the speed into it (m/s) above which a piece breaks instead of being a wall
  const panelGeo = barrierModel(PL), lampGeo = beaconModel();

  // ----- the pieces that can move: every cone and every board is a body. Standing it is static; a blow turns it into a flyer (gravity, spin, bounces), and after a few bounces it lies where it fell for the session -----
  // type 0 a cone, 1 a board; state 0 standing, 1 flying, 2 lying
  const bodies = [], zoneNear = new Uint8Array(list.length);
  const coneBodies = [], panelBodies = [];
  const world = (r, lx, ls) => [r.x + r.cs * lx + r.sn * ls, r.z - r.sn * lx + r.cs * ls];
  const mkBody = (type, zi, x, z, th, extra) => { const b = { type, zi, x, y: 0, z, th, state: 0, vx: 0, vy: 0, vz: 0, w: new THREE.Vector3(), q: new THREE.Quaternion().setFromAxisAngle(up, th), qT: new THREE.Quaternion(), settle: 0, t: 0, idx: 0, gone: false, ...extra }; bodies.push(b); return b; };
  list.forEach((r, zi) => {
    coneSpots(r).forEach(([lx, ls], k) => { const [x, z] = world(r, lx, ls); const b = mkBody(0, zi, x, z, r.th, { idx: zi * NC + k, stick: hasSticker(zi * NC + k) }); coneBodies.push(b); });
    const hw = r.K.w / 2, bx0 = -ZONE_BEFORE, bx1 = r.L + ZONE_AFTER, n = Math.ceil((bx1 - bx0) / PL);
    for (let j = 0; j < n; j++) {
      const ls = bx0 + j * PL, len = Math.min(PL, bx1 - ls), [x, z] = world(r, hw + 0.55, ls);
      const b = mkBody(1, zi, x, z, r.th, { idx: panelBodies.length, len, lamp: j === 0 ? 0 : j === n - 1 ? 1 : -1, lampLs: j === 0 ? bx0 + 0.15 : bx1 - 0.25, lx: hw + 0.55, thr: BOARD_THR, rp: true, segs: [] });
      const [x1, z1] = world(r, hw + 0.55, ls + len), seg = [x, z, x1, z1]; seg.fn = b; seg.o = seg.slice(); b.segs.push(seg); if (walls2d) walls2d.addSeg(seg, x, z, x1, z1);
      panelBodies.push(b);
    }
  });
  // ----- the walls of the steel itself: a ramp is solid from the top and from the sides -----
  // The surface above only ever lifts the ball, so from the tall end (a cliff, 2 to 2.5 m high) and from the sides the lapa used to drive straight up the lip and over the whole length.
  // These segments close the tall end across the width and run down both sides from the point where the steel is 0.5 m high (below that it is a kerb the lapa may mount, and the
  // foot stays open). They are the same kind of segment as the barrier boards, so every physics model and the people on foot already treat them as a wall; what is special is the gate,
  // which says when a wall does NOT count: the car's centre is over the steel (it came up from the foot, so the sides and the lip are not in its way, and the lip must never catch a
  // jump), or it is well above the ground (a jump leaving the lip: its rear circle is still within a radius of the end wall, which would otherwise brake the take-off). A lapa on the
  // road beside or behind the ramp is at ground height with its centre outside the footprint, so it bumps into the wall like any other. y: the height of the car's body when the
  // model knows it (the sphere model), else undefined (the old model has no climb at all, so there only the footprint counts).
  const STEP = 0.5, HIGH = 0.6;
  list.forEach(r => {
    let s0 = 0; { const p = r.K.profile; for (let i = 1; i < p.length; i++) if (p[i - 1][1] < STEP && p[i][1] >= STEP) { s0 = p[i - 1][0] + (p[i][0] - p[i - 1][0]) * (STEP - p[i - 1][1]) / (p[i][1] - p[i - 1][1]); break; } }
    const gate = (x, z, y) => {
      const dx = x - r.x, dz = z - r.z, s = dx * r.sn + dz * r.cs, t = Math.abs(dx * r.cs - dz * r.sn);
      if (s > -0.05 && s < r.L + 0.05 && t < r.hw) return false;
      if (y !== undefined && y > groundY(x, z) + HIGH) return false;
      return true;
    };
    for (const [la, sa, lb, sb] of [[-r.hw, r.L, r.hw, r.L], [-r.hw, s0, -r.hw, r.L], [r.hw, s0, r.hw, r.L]]) {
      const [xa, za] = world(r, la, sa), [xb, zb] = world(r, lb, sb), seg = [xa, za, xb, zb]; seg.rampGate = gate;
      if (walls2d) walls2d.addSeg(seg, xa, za, xb, zb);
    }
  });
  let panelMesh = null, lampMesh = null;
  if (panelBodies.length) {
    panelMesh = new THREE.InstancedMesh(panelGeo, mat, panelBodies.length); lampMesh = new THREE.InstancedMesh(lampGeo, mat, list.length * 2);
    for (const m of [panelMesh, lampMesh]) { m.visible = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); }
    panelMesh.castShadow = true; panelMesh.receiveShadow = true; scene.add(panelMesh, lampMesh);
  }
  // Keep stable body IDs for collisions. Only the live prefix goes to the GPU,
  // so the camera and shadow frusta both see bounds for the nearby zones.
  function finish(m, count) {
    m.count = count;
    m.visible = count > 0;
    if (!count) return;
    m.computeBoundingSphere();
    m.instanceMatrix.clearUpdateRanges();
    m.instanceMatrix.addUpdateRange(0, count * 16);
    m.instanceMatrix.needsUpdate = true;
  }
  const panelScale = new THREE.Vector3();
  function packPieces(mesh, pieces, stickers) {
    if (!mesh) return;
    let n = 0, labels = 0;
    for (const b of pieces) {
      if (!zoneNear[b.zi]) continue;
      // The last board is shorter than PL. Keep its visual end at the wall endpoint.
      m4.compose(p3.set(b.x, b.y, b.z), b.q, b.type === 1 ? panelScale.set(1, 1, b.len / PL) : one);
      mesh.setMatrixAt(n++, m4);
      if (stickers && b.stick) stickers.setMatrixAt(labels++, m4);
    }
    finish(mesh, n);
    if (stickers) finish(stickers, labels);
  }
  function packLamps() {
    if (!lampMesh) return;
    let n = 0;
    for (const b of panelBodies) {
      if (b.lamp < 0 || !zoneNear[b.zi] || b.gone || b.state !== 0) continue;
      const r = list[b.zi], [x, z] = world(r, b.lx, b.lampLs);
      lampMesh.setMatrixAt(n++, m4.compose(p3.set(x, b.y, z), q5.setFromAxisAngle(up, r.th), one));
    }
    finish(lampMesh, n);
  }
  const rnd = () => Math.random();
  function launch(b, vx, vy, vz, spin) {
    b.state = 1; b.vx = vx; b.vy = vy; b.vz = vz; b.t = 0; b.settle = 0;
    b.w.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5); if (b.w.lengthSq() < 1e-4) b.w.set(1, 0, 0); b.w.setLength(spin);
    if (b.type === 1) { b.gone = true; for (const s of b.segs) { s[0] = s[1] = s[2] = s[3] = 1e7; } if (b.lamp >= 0) packLamps(); }
  }
  function rest(b) {   // it lands: it lies where it fell, on its side, turned any way
    b.state = 2; b.vx = b.vy = b.vz = 0; b.w.set(0, 0, 0); b.settle = 0.5;
    const yaw = new THREE.Quaternion().setFromAxisAngle(up, rnd() * 6.2832), lay = new THREE.Quaternion().setFromAxisAngle(b.type === 0 ? v3.set(1, 0, 0) : v3.set(0, 0, 1), Math.PI / 2 * (rnd() < 0.5 ? 1 : -1));
    b.qT.copy(yaw).multiply(lay);
  }
  const clearance = b => b.type === 0 ? 0.23 : 0.12, restY = b => b.type === 0 ? 0.23 : 0.07;
  function stepBody(b, dt) {
    b.t += dt; b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
    const w = b.w.length(); if (w > 1e-3) { q5.setFromAxisAngle(v3.copy(b.w).divideScalar(w), w * dt); b.q.premultiply(q5); }
    const gy = gAt(b.x, b.z);
    if (b.vy < 0 && b.y < gy + clearance(b)) {
      b.y = gy + clearance(b); b.vy = -b.vy * 0.36; b.vx *= 0.78; b.vz *= 0.78; b.w.multiplyScalar(0.72);
      if (Math.abs(b.vy) < 1.1 && Math.hypot(b.vx, b.vz) < 1.8) { b.y = gy + restY(b); rest(b); }
    }
    if (b.state === 1 && b.t > 5) { b.y = gy + restY(b); rest(b); }
  }
  let car = null;
  const R_CAR = 0.95;
  function hitCones() {   // the lapa runs into cones: they fly (and a lying one can be kicked again)
    if (!car || !coneBodies.length) return;
    const sp = Math.hypot(car.vx, car.vz); if (sp < 0.8 || (car.lift || 0) > 1.0) return;
    for (const b of coneBodies) {
      if (!zoneNear[b.zi] || b.state === 1) continue;
      const dx = b.x - car.x, dz = b.z - car.z, d = Math.hypot(dx, dz); if (d > R_CAR) continue;
      const nx = d > 1e-3 ? dx / d : Math.sin(car.th), nz = d > 1e-3 ? dz / d : Math.cos(car.th), k = 1.5 + 0.25 * sp;
      launch(b, car.vx * 0.85 + nx * k, Math.min(8, 2.2 + 0.28 * sp), car.vz * 0.85 + nz * k, 4 + sp * 0.7);
      if (b.state === 0 || true) b.y = Math.max(b.y, gAt(b.x, b.z) + 0.2);
      sfx('thump', Math.min(0.5, 0.15 + sp / 40));
    }
  }
  // a board hit above BOARD_THR m/s breaks off its post and flies (the fences' hook, src/walls/fences.js: the lapa asks it about any wall piece that carries a panel, seg.fn)
  const chain = hooks.breakFence;
  hooks.breakFence = (seg, vs, nx, nz, c) => {
    const b = seg.fn; if (!b || !b.rp) return chain ? chain(seg, vs, nx, nz, c) : false;
    if (b.gone || vs < b.thr) return false;
    const sp = Math.hypot(c.vx, c.vz);
    launch(b, -nx * (2.5 + vs * 0.5) + c.vx * 0.35, 3 + Math.min(5, vs * 0.45), -nz * (2.5 + vs * 0.5) + c.vz * 0.35, 3 + sp * 0.25);
    b.y = Math.max(b.y, gAt(b.x, b.z) + 0.2);
    c.vx += nx * vs * 0.22; c.vz += nz * vs * 0.22; if (c.vf !== undefined) c.vf = c.vx * Math.sin(c.th) + c.vz * Math.cos(c.th);   // the board takes a little speed with it
    sfx('metal-rail', Math.min(1.2, Math.max(0.35, 0.35 + vs / 14)));
    try { dispatchEvent(new CustomEvent('pd-fence', { detail: { x: b.x, z: b.z, kind: 'fence' } })); } catch (e) { /* no events */ }
    return true;
  };

  // the traffic's view of a work zone: one long parked obstacle made of circles (the same fields as a parked car, src/props/props.js parked.near)
  const obstacles = zones.map(z => { const r = z.zw / 2, c = []; for (let zo = -z.zl / 2 + r; zo <= z.zl / 2 - r + 0.01; zo += r * 1.2) c.push([0, zo, r]); return { x: z.zx, z: z.zz, rot: z.th, st: 0, ramp: true, sp: { L: z.zl, W: z.zw, m: 1e6, c, kind: 'ramp' } }; });
  function zonesNear(x, z, r, out) { for (const o of obstacles) if (Math.hypot(o.x - x, o.z - z) < r + o.sp.L / 2 + 2) out.push(o); return out.length; }
  let tick = 1;
  function update(dt) {
    dt = Math.min(dt, 0.05);
    const cx = camera.position.x, cz = camera.position.z;
    let conesMoved = false, panelsMoved = false;
    for (const b of bodies) {
      if (b.state === 1) stepBody(b, dt);
      else if (b.state === 2 && b.settle > 0) { b.settle -= dt; b.q.slerp(b.qT, 1 - Math.exp(-12 * dt)); }
      else continue;
      if (b.type === 0) conesMoved = true;
      else panelsMoved = true;
    }
    hitCones();
    tick += dt;
    if (tick < 0.5) {
      if (conesMoved) packPieces(coneMesh, coneBodies, stickMesh);
      if (panelsMoved) packPieces(panelMesh, panelBodies);
      return;
    }
    tick = 0;
    for (let zi = 0; zi < list.length; zi++) zoneNear[zi] = Math.hypot(list[zi].x - cx, list[zi].z - cz) < SEE ? 1 : 0;
    for (const b of bodies) {   // fine terrain heights arrive late
      if (zoneNear[b.zi] && b.state !== 1) b.y = gAt(b.x, b.z) + (b.state === 2 ? restY(b) : (b.type === 0 ? 0.005 : 0.0));
    }
    packPieces(coneMesh, coneBodies, stickMesh);
    packPieces(panelMesh, panelBodies);
    packLamps();
    for (const kind in meshes) {
      const { m, mine, ex } = meshes[kind];
      let n = 0;
      for (const r of mine) {
        if (Math.hypot(r.x - cx, r.z - cz) >= SEE) continue;
        r.base = lowest(r);
        m.setMatrixAt(n, m4.compose(p3.set(r.x, r.base, r.z), q4.setFromAxisAngle(up, r.th), one));
        for (const e of ex) e.setMatrixAt(n, m4);
        n++;
      }
      finish(m, n);
      for (const e of ex) finish(e, n);
    }
  }
  return { surfaceAt, update, list, zonesNear, bindCar: c => { car = c; }, bodies };   // bodies: for tests (window.game.ramps with ?debug)
}
