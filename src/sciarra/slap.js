// CAFUḌḌA, the on-foot slap: a big cartoon hand sweeps across in front of the player and a star bursts where it lands. Who flies is up to the caller (main.js), asked at the moment of contact.
// Two small planes sharing nothing with the frame while idle: nothing is drawn or computed unless a swing is on.
import * as THREE from 'three';

const SWING = 0.34, CONTACT = 0.11, COOL = 0.42, STAR = 0.22;   // seconds

function paint(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const handArt = () => paint(128, g => {   // an open hand, palm out, fingers up: the outline is drawn first and fat, then everything is filled over it
  const parts = [[44, 70, 44, 24], [57, 70, 57, 14], [70, 70, 72, 18], [82, 74, 88, 30], [44, 86, 20, 62]];
  g.lineCap = g.lineJoin = 'round';
  for (const [col, extra] of [['#3a1c12', 9], ['#f2b98c', 0]]) {
    g.strokeStyle = g.fillStyle = col;
    for (const [x0, y0, x1, y1] of parts) { g.lineWidth = 13 + extra; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    g.beginPath(); g.ellipse(64, 82, 27 + extra / 2, 25 + extra / 2, 0, 0, Math.PI * 2); g.fill();
    g.fillRect(50 - extra / 2, 92, 30 + extra, 24 + extra / 2);
  }
  g.fillStyle = '#e02f4a'; g.fillRect(46, 110, 38, 14);   // a red cuff
});
const starArt = () => paint(128, g => {
  const burst = (r0, r1, col) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, r = i % 2 ? r0 : r1; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.fill(); };
  burst(30, 62, '#e02f4a'); burst(24, 50, '#ffd83d'); burst(14, 28, '#fff8e0');
});

export function createSlap({ scene, camera }) {
  const plane = (map, size) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: false }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return m;
  };
  const hand = plane(handArt(), 1.15), star = plane(starArt(), 1.5);
  let t = -1, hit = false, starT = -1, onContact = null, how = {};
  const q = new THREE.Quaternion(), roll = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  const face = (m, a) => { m.quaternion.copy(q).multiply(roll.setFromAxisAngle(Z, a)); };
  return {
    busy: () => t >= 0 && t < COOL,
    // contact() runs once, CONTACT seconds in; it returns the point hit ({ x, y, z }) or null
    // how (the Sciarra's moves, src/sciarra/sfida.js): back: a backhand, the hand comes from the other side with its back leading; big: that many times the size, a slower, wider sweep;
    // flick: a small quick hand at head height
    start(contact, h) { if (t >= 0 && t < COOL) return false; t = 0; hit = false; onContact = contact; how = h || {}; return true; },
    pose: () => (t < 0 || t >= SWING ? -1 : t < CONTACT * 0.7 ? 0 : t < SWING * 0.75 ? 1 : 2),
    cancel() { t = -1; starT = -1; hand.visible = star.visible = false; },
    update(dt, x, y, z, th) {
      if (t < 0 && starT < 0) return;
      camera.getWorldQuaternion(q);
      if (t >= 0) {
        t += dt;
        const u = Math.min(1, t / (CONTACT * 1.8)), e = u * u * (3 - 2 * u);
        const dir = how.back ? -1 : 1, size = how.big || (how.flick ? 0.55 : 1), wide = how.big ? 1.25 : how.flick ? 0.6 : 1;
        const a = th + dir * (-1.7 + 2.7 * e) * wide;   // from the right hand's side, across the front (a backhand: from the left)
        hand.visible = t < SWING;
        hand.position.set(x + Math.sin(a) * 1.05, y + (how.flick ? 1.5 : 1.05) + 0.2 * Math.sin(e * Math.PI), z + Math.cos(a) * 1.05);
        face(hand, dir * (-0.9 + 1.8 * e));
        hand.scale.setScalar((0.65 + 0.55 * Math.sin(Math.min(1, t / SWING) * Math.PI)) * size); hand.scale.x *= dir;   // (mirrored: the back of the hand)
        if (!hit && t >= CONTACT) {
          hit = true; const p = onContact?.();
          if (p) { starT = 0; star.position.set(p.x, p.y, p.z); }
        }
        if (t >= COOL) { t = -1; hand.visible = false; }
      }
      if (starT >= 0) {
        starT += dt; star.visible = starT < STAR;
        star.scale.setScalar(0.5 + 2.6 * starT / STAR * (1 - 0.4 * starT / STAR));
        face(star, starT * 3);
        if (starT >= STAR) starT = -1;
      }
    },
  };
}
