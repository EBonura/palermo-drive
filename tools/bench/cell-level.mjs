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
    const group = kind === 'tree';
    for (let i = 0; i < (group ? 1 : reference.length); i++) {
      const row = actual[i], ref = reference[i];
      if (frame && (frame & 3) !== i && !transitioning(ref.mesh, ref.mesh.userData)) continue;
      visits++;
      updateLevel(ref, d, dt, noFade);
      if (d >= row.lo && d < row.hi) skipped++;
      else updateLevel(row, d, dt, noFade);
    }
    if (group) {
      assert.ok(actual.filter(r=>r.mesh.userData.want).length<=1);
      assert.ok(actual.filter(r=>r.mesh.visible).length<=2);
      if (!actual[0].fading) assert.ok(actual.filter(r=>r.mesh.visible).length<=1);
    }
    for (let i=0;i<actual.length;i++) {
      const row = actual[i], ref = reference[i];
      assert.equal(!!(words[row.slot >>> 5] & (1 << (row.slot & 31))), ref.mesh.visible);
      assert.deepEqual(state(row), state(ref), kind + ' frame ' + frame + ' level ' + i);
    }
  }
}
assert.ok(skipped > 0);
console.log({ visits, skipped });

// Hold both sides of each boundary, stop midway through a fade and
// reverse direction, then cross the entire group in a camera cut.
const grove = make('tree');
function settle(distance, frames=45) {
  for(let i=0;i<frames;i++){
    updateLevel(grove[0],distance,1/60,false);
    if(distance<200) assert.ok(grove.some(r=>r.mesh.visible && r.mesh.userData.a===1));
  }
  return grove.map(r=>Number(r.mesh.visible)).join('');
}
assert.equal(settle(42),'100');
assert.equal(settle(65),'100');
assert.equal(settle(69,6),'110');
assert.equal(settle(59,1),'100');
assert.equal(settle(75),'010');
assert.equal(settle(143),'010');
assert.equal(settle(151),'001');
assert.equal(settle(139),'010');
assert.equal(settle(42),'100');
assert.equal(settle(173,3),'101');
assert.equal(settle(85,3),'110');
assert.equal(settle(85),'010');
assert.equal(settle(210),'000');
