// node tools/tests/driver-grid.mjs [--bench] [snapshots.json ...]
// Optional snapshots are arrays of frames, each an array of {x,z} vehicles.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { driverGrid, GRID_MIN } from '../../src/traffic/driver-grid.js';

let queries = 0, comparisons = 0, passed = 0;
const grid = driverGrid();
function check(cars) {
  grid.update(cars);
  function compare(x, z) {
    const n = grid.near(x, z);
    const ids = Array.from(grid.ids.subarray(0,n)).filter(i => Math.abs(cars[i].x-x)<=30 && Math.abs(cars[i].z-z)<=30);
    let hits = 0;
    for (let i = 0; i < cars.length; i++) {
      const dx = cars[i].x - x, dz = cars[i].z - z;
      if (dx > 30 || dx < -30 || dz > 30 || dz < -30) continue;
      assert.equal(ids[hits++], i);
    }
    assert.equal(ids.length, hits);
    queries++;
    comparisons += cars.length;
    passed += ids.length;
  }
  for (const v of cars) compare(v.x, v.z);
  compare(0, 0);
}

// Boundaries of the corridor and wrapped bins, crowded junctions, bit 31,
// growing the mask beyond the usual 60 and switching back to sparse traffic.
const values = [-1024, -32, -30.000001, -30, -29.999999, -2, -.00001, 0, 2, 30, 30.00001, 32, 1024];
check(values.flatMap(x => values.map(z => ({ x,z }))));
for (const n of [256, 257, 31, 32, 33, 15, 16, 64, 65, 1, 0]) check(Array.from({length:n}, () => ({x:-32, z:1024})));

let seed = 311;
const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
function fleet(n, span) {
  const ox = rand()*18000 - 9000, oz = rand()*18000 - 9000;
  return Array.from({length:n}, (_,id) => ({ x:ox+rand()*span, z:oz+rand()*span, id, lazy:id%3!==0 }));
}
for (let i = 0; i < 3000; i++) check(fleet(Math.floor(rand()*90), [35,140,280,470,3500][i%5]));
console.log('ordered corridor matches', { queries, comparisons, passed });

const bench = process.argv.includes('--bench');
const samples = process.argv.slice(2).filter(path=>path!=='--bench');
for (const file of samples) {
  const frames = JSON.parse(readFileSync(file,'utf8'));
  for (const cars of frames) check(cars);
  if (bench) measure(frames, file);
}
if (bench && !samples.length) for (const n of [12,30,60])
  measure(Array.from({length:128}, () => fleet(n,300)), n+' vehicles');

function measure(frames, label) {
  // Include snapshot construction and the forward coordinate reads, exclude
  // the downstream steering code. Alternate order and compare checksums.
  const grid = driverGrid(), xs = new Float64Array(256), zs = new Float64Array(256);
  function run(indexed) {
    const t0 = performance.now();
    let sum = 0;
    for (let step=0; step<5000; step++) {
      const cars = frames[step%frames.length];
      const dense = indexed && cars.length >= GRID_MIN;
      if (dense) grid.update(cars);
      for (let i=0; i<cars.length; i++) { xs[i]=cars[i].x; zs[i]=cars[i].z; }
      for (const v of cars) {
        if (v.skip || (v.lazy && !((v.id + step) & 1))) continue;
        if (dense) {
          const n = grid.near(v.x,v.z);
          for (let j=0; j<n; j++) {
            const i=grid.ids[j];
            const dx=xs[i]-v.x, dz=zs[i]-v.z;
            if (dx>30 || dx< -30 || dz>30 || dz< -30) continue;
            if (cars[i]!==v) sum += dx+dz;
          }
        } else for (let j=0; j<cars.length; j++) {
          const dx=xs[j]-v.x, dz=zs[j]-v.z;
          if (dx>30 || dx< -30 || dz>30 || dz< -30) continue;
          if (cars[j]!==v) sum += dx+dz;
        }
      }
    }
    return {sum, ms:performance.now()-t0};
  }
  const times=[[],[]];
  for (let k=0; k<10; k++) {
    const first=k&1, a=run(first), b=run(1-first);
    assert.equal(a.sum,b.sum);
    if(k){ times[first].push(a.ms); times[1-first].push(b.ms); }
  }
  const [scan,gridMs]=times.map(a=>a.sort((a,b)=>a-b)[4]);
  console.log(label, {scan,gridMs});
}
