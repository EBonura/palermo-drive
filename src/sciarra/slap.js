// CAFUḌḌA, the on-foot slap: a big cartoon hand sweeps across in front of the player and a star bursts where it lands. Who flies is up to the caller (main.js), asked at the moment of contact.
// Two small planes sharing nothing with the frame while idle: nothing is drawn or computed unless a swing is on.
import * as THREE from 'three';

const SWING = 0.34, CONTACT = 0.11, COOL = 0.42, STAR = 0.22;   // seconds

function paint(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const handArt = () => paint(128, g => {   // an open hand, palm out, fingers up: the outline is drawn first and fat, then everything is filled over it
  const palm = new Path2D('M46 112 Q46 103 37 95 L12 65 C5 54 15 47 24 54 L37 65 L31 26 C30 15 44 13 46 24 L51 51 L51 14 C51 3 65 3 66 14 L67 51 L72 17 C74 7 87 10 86 20 L82 54 L92 32 C97 22 109 29 105 39 L95 75 Q94 89 84 99 L83 112 Z');
  const skin = g.createLinearGradient(40,15,82,106);
  skin.addColorStop(0,'#ffe0af'); skin.addColorStop(.64,'#f5b885'); skin.addColorStop(1,'#df804f');
  g.lineCap=g.lineJoin='round';
  g.lineWidth=9; g.strokeStyle='#341b20'; g.stroke(palm);
  g.fillStyle=skin; g.fill(palm);
  g.strokeStyle='#b96243'; g.lineWidth=3;
  g.stroke(new Path2D('M38 66 Q58 72 57 91 M51 62 Q65 55 81 64 M66 83 Q75 83 82 76'));
  g.strokeStyle='#fff0c0';g.lineWidth=4;
  g.stroke(new Path2D('M16 59 L29 72 M37 26 L39 40 M57 14 L57 31 M78 18 L76 33 M98 33 L93 44'));
  g.fillStyle='#341b20';g.fillRect(40,103,50,23);
  g.fillStyle='#e02f4a';g.fillRect(44,107,42,15);
  g.fillStyle='#ffb063';g.fillRect(44,110,42,4);
});
const starArt = () => paint(128,g=>{
  const burst=(r0,r1,col)=>{
    g.fillStyle=col;g.beginPath();
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12, r=i%2?r0:r1*(i%6===0?1:i%4===0?.9:.77);
      g.lineTo(64+Math.cos(a)*r,64+Math.sin(a)*r);
    }
    g.closePath();g.fill();
  };
  burst(32,63,'#a42137'); burst(30,59,'#ff5531');
  burst(25,50,'#ffcf37'); burst(16,33,'#fff9df');
  for(const [x,y,r] of [[19,37,4],[30,92,3],[99,24,3],[107,97,5],[90,110,2]]){
    g.fillStyle='#ffdb5c';g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  }
});

export function createSlap({ scene, camera, solid = false }) {
  const plane = (map, size) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05, depthWrite: false, depthTest: false, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false }));
    m.visible = false; m.frustumCulled = false; m.renderOrder = 6; scene.add(m); return m;
  };
  const hand = plane(handArt(), 1.15), star = plane(starArt(), 1.5);
  let t = -1, hit = false, starT = -1, onContact = null, how = {};
  const q = new THREE.Quaternion(), roll = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  const face = (m, a) => { m.quaternion.copy(q).multiply(roll.setFromAxisAngle(Z, a)); };
  return {
    progress: () => t < 0 || t >= SWING ? -1 : t / SWING,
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
        hand.visible = !solid && t < SWING;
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
