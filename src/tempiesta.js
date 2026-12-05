// "Tempiesta i timpulate", the third level of the Cafuḍḍa: keep the button held and a ring of cartoon hands whirls round you, slapping whatever is in range.
// All the hands are one instanced plane (one draw call, only while the storm is on); who is hit is asked a few times a second, a couple at a time.
import * as THREE from 'three';
import { handArt } from './slap.js';
import { sfx } from './sfx.js';

export const RANGE = 6.5;   // metres: how far the storm hits (src/main.js keeps it off the Albero Falcone with it)
const HANDS = 14, AFTER = 0.4, LASTS = 2.5, REST = 6, TICK = 0.11;   // seconds, metres

export function createTempiesta({ scene, camera, hit }) {   // hit(range): slap one or two of whatever is within range; true when somebody was
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map: handArt(), alphaTest: 0.4, side: THREE.DoubleSide, toneMapped: false }), HANDS);
  mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), roll = new THREE.Quaternion(), tw = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  let held = -1, on = -1, rest = 0, tick = 0, t = 0;
  const stop = () => { if (on >= 0) rest = REST; on = -1; mesh.visible = false; };
  return {
    press() { held = 0; },
    release() { held = -1; stop(); },
    active: () => on >= 0,
    update(dt, can, x, y, z) {
      if (rest > 0) rest -= dt;
      if (!can) { held = -1; stop(); return; }
      if (held >= 0) held += dt;
      if (on < 0) { if (held < AFTER || rest > 0) return; on = 0; tick = 0; mesh.visible = true; }
      on += dt; t += dt;
      if (on > LASTS) { held = -1; stop(); return; }
      camera.getWorldQuaternion(q);
      const grow = Math.min(1, on / 0.25);
      for (let i = 0; i < HANDS; i++) {
        const ring = i % 2, a = i * Math.PI * 2 / HANDS * 3 + t * (ring ? 9 : -7), r = grow * RANGE * (0.28 + 0.62 * Math.abs(Math.sin(t * 3 + i * 1.7)));
        p.set(x + Math.sin(a) * r, y + 0.8 + 0.6 * Math.sin(t * 11 + i * 2.3), z + Math.cos(a) * r);
        const k = 0.8 + 0.5 * Math.sin(t * 17 + i); s.set(ring ? k : -k, k, k);
        mesh.setMatrixAt(i, m.compose(p, roll.copy(q).multiply(tw.setFromAxisAngle(Z, Math.sin(t * 13 + i))), s));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if ((tick -= dt) <= 0) { tick = TICK; if (hit(RANGE)) sfx('slap', 0.8); else sfx('swish', 0.7); }
    },
  };
}
