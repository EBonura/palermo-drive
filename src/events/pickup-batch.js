// Draw only the remaining pickups, in the same order as the guide's list.
// Statics move in their buffer only when a pickup before them disappears.
import * as THREE from 'three';
const matrix = new THREE.Matrix4();

export function showPickups(event, now) {
  const { mesh, beams, items } = event;
  const count = event.total - event.got;
  const beamsChanged = beams.count !== count;
  mesh.count = beams.count = count;
  mesh.visible = beams.visible = count > 0;
  if (!count) return;
  let index = 0;
  for (const it of items) {
    if (it.got) continue;
    const t = now + it.ph;
    matrix.makeRotationY(t * 1.6).setPosition(it.x, it.y + Math.sin(t * 2.4) * .14, it.z);
    mesh.setMatrixAt(index, matrix);
    if (beamsChanged) beams.setMatrixAt(index, matrix.makeTranslation(it.x, it.y - .6, it.z));
    index++;
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (beamsChanged) beams.instanceMatrix.needsUpdate = true;
}

export function hidePickups({ mesh, beams }) {
  mesh.count = beams.count = 0;
  mesh.visible = beams.visible = false;
}
