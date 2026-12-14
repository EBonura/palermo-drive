// Bundle with esbuild as for tools/bench/view-batches.mjs.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cellLevel, updateLevel, transitioning } from '../../src/props/cell-level.js';

const mat = new THREE.MeshStandardMaterial();
function make(kind) {
  const levels = kind === 'single' ? [180] : [60,140,200];
  const meshes = levels.map((maxd, i) => {
    const mesh = new THREE.Mesh(undefined, mat);
    mesh.userData = { maxd, mind: levels[i-1], shadowd: 110, a: 1 };
    mesh.visible = false;
    return mesh;
  });
  if (levels.length > 1) for (const mesh of meshes) {
    mesh.userData.sib = meshes;
    mesh.userData.dith = kind === 'car';
  }
  return meshes.map(cellLevel);
}

function state({mesh: m}) {
  const u = m.userData;
  return [m.visible, m.castShadow, u.want, u.fs, u.fa, u.a, !!u.base, m.material === mat, transitioning(m, u)];
}

let visits = 0, skipped = 0;
for (const kind of ['tree', 'car', 'single']) for (const noFade of [false,true]) {
  const reference = make(kind), actual = make(kind);
  const words = [0, 0];
  actual.forEach((row, i) => { row.slot = 30 + i; row.words = words; });
  const edges = [-5,0,52,60,68,109.9999,110,132,140,148,180,186,199,200,208,350];
  for (let frame = 0; frame < 12000; frame++) {
    const dt = frame % 13 ? 1/60 : 0;
    const d = frame % 73 < 16 ? edges[frame % 73] : 100 + 125 * Math.sin(frame / 127);
    for (let i = 0; i < reference.length; i++) {
      const row = actual[i], ref = reference[i];
      if (frame && (frame & 3) !== i && !transitioning(ref.mesh, ref.mesh.userData)) continue;
      visits++;
      updateLevel(ref, d, dt, noFade);
      if (d >= row.lo && d < row.hi) skipped++;
      else updateLevel(row, d, dt, noFade);
      assert.equal(!!(words[row.slot >>> 5] & (1 << (row.slot & 31))), ref.mesh.visible);
      assert.deepEqual(state(row), state(ref), kind + ' frame ' + frame + ' level ' + i);
    }
  }
}
assert.ok(skipped > 0);
console.log({ visits, skipped });
