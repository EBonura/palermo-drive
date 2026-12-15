import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// Keep the markers and mission list in hunt order. Only pack the two draw
// lists. Stationary beams need uploading only when slots or terrain heights change.
export function updateHuntInstances(items, mesh, beams, now, spin, bounce, lift) {
  let count = 0, moved = false;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.got) continue;
    const t = now + it.ph;
    _q.setFromAxisAngle(_up, t * spin);
    _p.set(it.x, it.y + Math.sin(t * bounce) * lift, it.z);
    mesh.setMatrixAt(count, _m.compose(_p, _q, _s));
    if (it.beamSlot !== count || it.beamY !== it.y) {
      beams.setMatrixAt(count, _m.makeTranslation(it.x, it.y - 0.6, it.z));
      it.beamSlot = count;
      it.beamY = it.y;
      moved = true;
    }
    count++;
  }
  mesh.count = beams.count = count;
  mesh.visible = beams.visible = count > 0;
  if (count) mesh.instanceMatrix.needsUpdate = true;
  if (moved) beams.instanceMatrix.needsUpdate = true;
}
