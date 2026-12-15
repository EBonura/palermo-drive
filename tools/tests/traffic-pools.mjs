// node tools/tests/traffic-pools.mjs [--bench] [snapshots.json ...]
// Optional snapshots: {pools:[{motion:boolean}], snapshots:[[pool index,...],...]}
// Each vehicle appends one slot to its current model and LOD.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { InstancedMesh, BufferGeometry, InstancedBufferAttribute } from '../build/node_modules/three/build/three.module.js';
import { activePools } from '../../src/traffic/active-pools.js';

function make({motion}) {
  const m = new InstancedMesh(new BufferGeometry(), undefined, 76);
  m.count = 0;
  if (motion) m.geometry.setAttribute('wheelMotion', new InstancedBufferAttribute(new Float32Array(152), 2));
  return m;
}
function reference(all) {
  return {
    begin() { for (const m of all) m.count = 0; },
    reserve(m) { return m.count++; },
    upload() {
      for (const m of all) {
        if (!m.count) continue;
        const a = m.instanceMatrix, b = m.geometry.attributes.wheelMotion;
        a.clearUpdateRanges(); a.addUpdateRange(0, m.count*16); a.needsUpdate = true;
        if (b) { b.clearUpdateRanges(); b.addUpdateRange(0, m.count*2); b.needsUpdate = true; }
      }
    }
  };
}
function run({pools,snapshots}, label) {
  const a = pools.map(make), b = pools.map(make), old = reference(a), next = activePools();
  const ranges = new Map();
  for (const [frame, indices] of snapshots.entries()) {
    old.begin(); next.begin();
    for (const i of indices) assert.equal(next.reserve(b[i]),old.reserve(a[i]));
    old.upload(); next.upload();
    for (let i = 0; i < a.length; i++) {
      assert.equal(b[i].count,a[i].count);
      function check(x,y) {
        if (!x) return;
        assert.equal(y.version,x.version);
        assert.deepEqual(y.updateRanges,x.updateRanges);
        if (y.updateRanges.length) {
          if (!ranges.has(y)) ranges.set(y,y.updateRanges[0]);
          assert.equal(y.updateRanges[0],ranges.get(y));
        }
        // Deliberately skip some GPU draws and leave their ranges pending.
        if ((i + frame) % 3) { x.clearUpdateRanges(); y.clearUpdateRanges(); }
      }
      check(a[i].instanceMatrix,b[i].instanceMatrix);
      check(a[i].geometry.attributes.wheelMotion,b[i].geometry.attributes.wheelMotion);
    }
  }
  assert.equal(ranges.size,new Set(ranges.values()).size);
  console.log(label, 'frames', snapshots.length, 'pools', pools.length, 'distinct upload ranges',ranges.size);
  if (!process.argv.includes('--bench')) return;
  const samples = [[],[]];
  function time(set,api) {
    const start = performance.now();
    for (let i = 0; i < 10000; i++) {
      api.begin();
      for (const index of snapshots[i%snapshots.length]) api.reserve(set[index]);
      api.upload();
    }
    return performance.now()-start;
  }
  for (let i = 0; i < 13; i++) for (const k of [i%2,1-i%2]) {
    const ms = k ? time(b,next) : time(a,old);
    if (i>=2) samples[k].push(ms);
  }
  console.log('10k pool maintenance updates (ms)',samples.map(s=>s.sort((x,y)=>x-y)[5]));
}
let seed = 73;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2**32;
const pools = Array.from({length:237}, (_,i)=>({motion:i<220}));
const snapshots = [[],[2,2,8,236],[],[236],Array(76).fill(13),[13],[]];
for (let i = 0; i < 96; i++) snapshots.push(Array.from({length:i%61},()=>Math.floor(random()*pools.length)));
run({pools,snapshots},'seeded');
for (const f of process.argv.slice(2)) if (f !== '--bench') run(JSON.parse(readFileSync(f)), f);
