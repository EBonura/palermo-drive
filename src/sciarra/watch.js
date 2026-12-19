// Somebody else's Sciarra, seen from the street (the owner, 11 Dec 2026: "convey if another player is in a sciarra... simulate the people fighting with him and the
// round", then "as synchronised as possible"). No relay change and no new frame: a player in a Sciarra is on foot, where the info's livery byte, the state's roll
// and the state's three light bits mean nothing, so the fight rides in them.
//   info livery byte   [1 a Sciarra is open][foe type 3][which of the type's people 2][foes beyond the first, at most 3: 2]     (0 from a game that knows none of this)
//   state roll         the last blow, 1 to 224 (0: none yet): [turn 1][mine 1][foe 3][kind, 1 to 7]; "turn" flips with every blow, so the same blow twice is two
//   state lights       what the one hit has left, in sevenths of its Pacienza rounded up (0: down)
// The fighter stands on their mark facing the first foe, so the ring is known from where they stand; the foes, the crowd and the dressing are made here, by each
// game that looks on, and every blow is played when the fighter's game says it landed. A fight between two players is not told (each of the two tells only its own).
// Lending a hand (the owner: "so we could also JOIN some fight to help the player"): whoever looks on can slap a foe of the ring with the street's own Cafuḍḍa
// (strike); the slap is sent to the fighter's game, which takes it off the foe and tells everybody as one more blow.
import * as THREE from 'three';
import { TYPES, MOVES } from './sfida-rules.js';

const KINDS = ['slap', 'trick', 'shout', 'stare', 'throw', 'kick', 'bonk'], KIND_OF = { horn: 'shout', tube: 'bonk', slipper: 'slap' };   // a breather hits nobody: not told
const TYPE_IDS = Object.keys(TYPES).filter(k => k !== 'rivale');
const WORD = { slap: 'PAF!', bonk: 'BONK!', kick: 'ZAC!', throw: 'PUH!', trick: 'SBAM!', stare: 'BRRR...', shout: 'AAAH!' };
const LAND = { slap: 'sf-hit', trick: 'sf-tumble', shout: 'sf-vhit', stare: 'sf-shiver', throw: 'sf-sock', kick: 'sf-slice', bonk: 'sf-bonk' };
const OPEN_R = 70, SHUT_R = 100, MOST = 2, SETTLE_S = 0.5, LEAVE_S = 3.5, CROWD = 8;

// ---------------------------------------------------------------- the bytes
export const fightInfo = (type, variant, foes) => { const t = TYPE_IDS.indexOf(type); return t < 0 ? 0 : 0x80 | (t << 4) | ((variant & 3) << 2) | Math.max(0, Math.min(3, foes - 1)); };
export const readFightInfo = b => (b & 0x80 ? { type: TYPE_IDS[(b >> 4) & 7] || TYPE_IDS[0], variant: (b >> 2) & 3, foes: 1 + (b & 3) } : null);
export const kindCode = move => 1 + KINDS.indexOf(KIND_OF[MOVES[move]?.kind] || MOVES[move]?.kind);   // 0: nothing to tell
export const blowCode = (turn, mine, foe, kind) => 1 + (((turn & 1) * 2 + (mine ? 1 : 0)) * 8 + (foe & 7)) * 7 + (kind - 1);
export function readBlow(e) { if (!(e >= 1 && e <= 224)) return null; const v = e - 1, kind = KINDS[v % 7], w = (v / 7) | 0; return { kind, foe: w & 7, mine: !!((w >> 3) & 1), turn: (w >> 4) & 1 }; }
// the roll of a state is a signed byte over 127, times 0.5 (src/online/wire.js): 1 to 127 as they are, 128 to 224 below zero
export const blowRoll = e => (e <= 127 ? e : 127 - e) / 254;
export const rollBlow = roll => { const i = Math.round(roll * 254); return i > 0 ? i : i < 0 ? 127 - i : 0; };
export const leftOf = (pac, max) => (pac <= 0 ? 0 : Math.max(1, Math.min(7, Math.ceil(pac / Math.max(1, max) * 7))));

// kit: { scene, pedestrians, floorY, shout, play, makeArena, burst, car, STREET (the crowd's people), MARK, RING_R, mine: () => a Sciarra of my own is open }
export function createWatch({ scene, pedestrians, floorY, shout, play, makeArena, burst, car, STREET, MARK, RING_R, mine }) {
  const open = new Map();   // handle -> the fight looked on
  const rnd = (a, b) => a + Math.random() * (b - a);

  // a small bar over a head: seven notches
  function bar() {
    const cv = Object.assign(document.createElement('canvas'), { width: 64, height: 12 }), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); sp.scale.set(0.95, 0.18, 1); sp.renderOrder = 6; sp.visible = false; scene.add(sp);
    let shown = -1;
    return { sp, set(n) { if (n === shown) return; shown = n; const g = cv.getContext('2d'); g.clearRect(0, 0, 64, 12); g.fillStyle = '#120a0e'; g.fillRect(0, 0, 64, 12); for (let i = 0; i < 7; i++) { g.fillStyle = i < n ? '#e8559a' : '#3a2530'; g.fillRect(2 + i * 9, 2, 7, 8); } tex.needsUpdate = true; sp.visible = true; },
      at(x, y, z) { sp.position.set(x, y, z); }, drop() { scene.remove(sp); tex.dispose(); sp.material.dispose(); } };
  }
  function dropArena(ar) { scene.remove(ar.g); ar.g.traverse(o => { o.geometry?.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); }); }

  // the foes' places: the first opposite the fighter, the others a step behind and to either side
  const markOf = (W, k) => { const row = Math.ceil(k / 2), side = k ? (k % 2 ? 1 : -1) : 0, du = MARK + row * 0.9, dn = side * (0.9 + row * 0.35); return { x: W.cx + W.ux * du + W.nx * dn, z: W.cz + W.uz * du + W.nz * dn }; };
  function foeOf(W, k) {
    let f = W.foes.get(k); if (f) return f;
    const t = TYPES[W.type], m = markOf(W, k), v = k ? STREET[(Math.random() * STREET.length) | 0] : W.driverWho!=null ? pedestrians.driverVariant(W.driverWho) : t.variants[W.variant % t.variants.length];
    const id = pedestrians.spawnScripted(v, m.x + W.ux * (RING_R + 1.5), m.z + W.uz * (RING_R + 1.5)); if (id < 0) return null;
    if(!k && W.driverWho!=null)pedestrians.puppet(id).appearanceId=W.driverWho;
    f = { k, id, mark: m, in: false, f: 0, ft: 0, fd: 0, f0: 0, to: 0, left: 7, down: false, bar: bar() };
    pedestrians.walkTo(id, m.x, m.z, 3.2, () => { f.in = true; });
    W.foes.set(k, f); return f;
  }
  function start(p, info) {
    const ux = Math.sin(p.th), uz = Math.cos(p.th), cx = p.x + ux * MARK, cz = p.z + uz * MARK;
    let nx = uz, nz = -ux; if ((car.x - cx) * nx + (car.z - cz) * nz < 0) { nx = -nx; nz = -nz; }   // the dressing stays off the side I look from
    const W = { driverWho:info.type==='picciottu' && p.driverUntil>performance.now()?p.driverWho:null, h: p.handle, cx, cz, ux, uz, nx, nz, type: info.type, variant: info.variant, foes: new Map(), crowd: [], youLeft: 7, youBar: bar(), seen: 0, t: 0, leave: -1, cheer: 0, px: p.x, pz: p.z };
    W.arena = makeArena(cx, cz, Math.atan2(ux, uz), nx, nz);
    for (let i = 0; i < CROWD; i++) {
      const [tx, tz] = W.arena.at(Math.PI * 0.85 + (i + rnd(-0.3, 0.3)) * (Math.PI * 1.3 / (CROWD - 1)), RING_R + rnd(1.9, 2.6)), [sx, sz] = W.arena.at(Math.PI * 0.85 + i * (Math.PI * 1.3 / (CROWD - 1)), RING_R + 8);
      const id = pedestrians.spawnScripted(STREET[(Math.random() * STREET.length) | 0], sx, sz); if (id < 0) break;
      pedestrians.walkTo(id, tx, tz, rnd(1.8, 2.6), () => pedestrians.face(id, cx, cz)); W.crowd.push(id);
    }
    for (let k = 0; k < info.foes; k++) foeOf(W, k);
    W.seen = rollBlow(p.fightRoll || 0);   // a blow from before I came is not played again
    open.set(p.handle, W);
  }
  function stop(W) {
    for (const f of W.foes.values()) { pedestrians.remove(f.id); f.bar.drop(); }
    for (const id of W.crowd) pedestrians.remove(id);
    W.youBar.drop(); dropArena(W.arena); open.delete(W.h);
  }
  const vol = (x, z) => Math.max(0, 1 - Math.hypot(car.x - x, car.z - z) / 45);
  function blow(W, e, left) {
    const b = readBlow(e); if (!b) return;
    const f = foeOf(W, b.foe); if (!f) return;
    const you = { x: W.px, z: W.pz }, to = b.mine ? f.mark : you, y = floorY(to.x, to.z) + 1.15, big = left === 0, v = vol(to.x, to.z);
    burst({ x: to.x, y, z: to.z }, big);
    if (WORD[b.kind] && v > 0.2) shout(to.x, y + 0.9, to.z, WORD[b.kind]);
    if (v > 0) { play(LAND[b.kind] || 'sf-hit', 0.8 * v); if (big) play('sf-ko', 0.6 * v); }
    if (b.mine) {
      f.left = left; f.bar.set(left);
      if (left === 0 && !f.down) { f.down = true; f.f0 = f.f; f.fd = 0.6; f.ft = 0; f.to = -2.1; }   // flies back and stays flat
      else if (!f.down) { f.f = -0.45; f.f0 = -0.45; f.to = 0; f.fd = 0.4; f.ft = 0; }   // knocked back a step
    } else {
      W.youLeft = left; W.youBar.set(left);
      if (!f.down) { f.f = MARK * 2 - 1.1; f.f0 = f.f; f.to = 0; f.fd = 0.55; f.ft = 0; f.in = true; }   // the foe is on the fighter as the hit lands, and steps back
    }
    W.cheer = 0.9; for (const id of W.crowd) if (Math.random() < (big ? 0.9 : 0.45)) pedestrians.setBounce(id, true);
  }

  // players: every player held, { handle, x, z, th, fight (the info's livery byte, 0 unless on foot), fightRoll, fightFl }
  function update(dt, players) {
    const live = new Set();
    if (players) for (const p of players) {
      const info = readFightInfo(p.fight | 0), d = Number.isFinite(p.x) ? Math.hypot(p.x - car.x, p.z - car.z) : Infinity;
      let W = open.get(p.handle);
      if (!info || d > (W ? SHUT_R : OPEN_R)) { p.fightSeen = 0; continue; }
      live.add(p.handle);
      if (!W) {
        p.fightSeen = (p.fightSeen || 0) + dt;   // the fighter is put on their mark as the fight opens: wait for that state
        if (p.fightSeen < SETTLE_S || open.size >= MOST || (mine() && d < 30)) continue;
        start(p, info); W = open.get(p.handle); if (!W) continue;
      }
      W.leave = -1; W.px = p.x; W.pz = p.z;
      for (let k = W.foes.size; k < info.foes; k++) foeOf(W, k);
      const e = rollBlow(p.fightRoll || 0); if (e && e !== W.seen) { W.seen = e; blow(W, e, (p.fightFl | 0) & 7); }
    }
    for (const W of [...open.values()]) {
      W.t += dt;
      if (!live.has(W.h)) { if (W.leave < 0) { W.leave = LEAVE_S; W.youBar.sp.visible = false; for (const f of W.foes.values()) if (!f.down) { f.bar.sp.visible = false; f.gone = true; pedestrians.walkTo(f.id, f.mark.x + W.ux * 9, f.mark.z + W.uz * 9, 2.6); } } if ((W.leave -= dt) <= 0) { stop(W); continue; } }
      if (W.cheer > 0 && (W.cheer -= dt) <= 0) for (const id of W.crowd) pedestrians.setBounce(id, false);
      W.youBar.at(W.px, floorY(W.px, W.pz) + 2.0, W.pz);
      for (const f of W.foes.values()) {
        const c = pedestrians.puppet(f.id); if (!c || f.gone) continue;
        if (f.fd > 0) { f.ft += dt; const k = Math.min(1, f.ft / f.fd); f.f = f.f0 + (f.to - f.f0) * k * (2 - k); if (k >= 1) f.fd = 0; }
        if (!f.in) { f.bar.at(c.x, floorY(c.x, c.z) + 2.0, c.z); continue; }
        const x = f.mark.x - W.ux * f.f, z = f.mark.z - W.uz * f.f; f.x = x; f.z = z;
        c.state = 'stand'; c.x = x; c.z = z; c.th = Math.atan2(-W.ux, -W.uz);
        if (f.down) { const k = f.fd > 0 ? Math.min(1, f.ft / f.fd) : 1; c.roll = -Math.PI / 2 * (k < 1 ? 1 + 4 * k : 1); c.lift = k < 1 ? Math.sin(k * Math.PI) * 1.0 : 0; c.pose = 0; }
        f.bar.at(x, floorY(x, z) + (f.down ? 0.9 : 2.0), z);
      }
    }
  }
  // my slap from (x, z) toward (fx, fz): the foe of somebody's ring it lands on, or null
  function strike(x, z, fx, fz) {
    let best = null, bd = 2.4;
    for (const W of open.values()) { if (W.leave >= 0) continue; for (const f of W.foes.values()) { if (f.down || f.gone || !f.in || f.x == null) continue; const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz); if (d < bd && dx * fx + dz * fz > 0) { bd = d; best = { h: W.h, k: f.k, x: f.x, y: floorY(f.x, f.z) + 1.25, z: f.z }; } } }
    return best;
  }
  // the fight whose ring I stand in or beside, to be told once that a slap helps
  function beside(x, z) { for (const W of open.values()) if (W.leave < 0 && !W.told && Math.hypot(W.cx - x, W.cz - z) < RING_R + 2.5) { W.told = true; return W.h; } return null; }
  // the nearest fight on the street within `r` metres of (x, z), for the banner that asks the passer-by to lend a hand: { h, x, z (the fighter's mark), d (to the ring), foe (to the nearest foe that can be slapped, or Infinity) }
  function near(x, z, r = 60) {
    let best = null, bd = r;
    for (const W of open.values()) { if (W.leave >= 0) continue; const d = Math.hypot(W.cx - x, W.cz - z); if (d < bd) { bd = d; best = W; } }
    if (!best) return null;
    let foe = Infinity; for (const f of best.foes.values()) if (!f.down && !f.gone && f.in && f.x != null) foe = Math.min(foe, Math.hypot(f.x - x, f.z - z));
    return { h: best.h, x: best.cx, z: best.cz, d: bd, inside: bd <= RING_R + 0.5, angle: Math.atan2(best.ux, best.uz), foe };
  }
  return { update, strike, beside, near, dismiss(h) { if (open.has(h)) stop(open.get(h)); }, count: () => open.size, debug: () => [...open.values()].map(W => ({ h: W.h, x: +W.cx.toFixed(1), z: +W.cz.toFixed(1), type: W.type, you: W.youLeft, seen: W.seen, foes: [...W.foes.values()].map(f => ({ k: f.k, left: f.left, down: f.down, x: f.x, z: f.z })) })) };
}
