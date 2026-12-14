// node tools/bench/pavement-noise.mjs
import assert from 'node:assert/strict';
import { pavementScan, PAVEMENT_STEP as step } from '../../src/props/pavement-noise.js';
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function original(gx, gz, sample) {
  const fx = (gx * 0.9 * 7 + 800) / 50, fz = (gz * 0.9 * 7 - 260) / 50;
  const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
  const su = u*u*(3-2*u), sv = v*v*(3-2*v);
  const a = sample(ix * 1.31, iz * 2.17, 9.9), b = sample((ix+1) * 1.31, iz * 2.17, 9.9);
  const c = sample(ix * 1.31, (iz+1) * 2.17, 9.9), d = sample((ix+1) * 1.31, (iz+1) * 2.17, 9.9);
  return (a*(1-su)+b*su)*(1-sv)+(c*(1-su)+d*su)*sv >= 0.8;
}

let checked = 0, matches = 0;
assert.equal(step, 0.9);
for (const [i,j] of [[0,0],[2,-1],[3,1],[-1,-1],[-7,-20],[-2,-4],[-6,-6],[8,11],[-23,19],[4,-13]]) {
  const x0 = i*500, z0 = j*500;
  const scan = pavementScan(z0, z0+500, hash);
  for (let gx = Math.ceil(x0/step); gx*step < x0+500; gx++) {
    const count = scan.column(gx);
    let n = 0;
    for (let gz = Math.ceil(z0/step); gz*step < z0+500; gz++) {
      checked++;
      if (original(gx,gz,hash)) assert.equal(scan.rows[n++], gz);
    }
    matches += n;
    assert.equal(count, n);
  }
}
for (const value of [0,0.8-Number.EPSILON,0.8,1]) {
  const sample = () => value, scan = pavementScan(-10,10,sample);
  for (const gx of [0,14,-987,0,1]) {
    const expected = [];
    for (let gz = -11; gz <= 11; gz++) if (original(gx,gz,sample)) expected.push(gz);
    assert.deepEqual(Array.from(scan.rows.subarray(0,scan.column(gx))),expected);
  }
}
console.log({ checked, matches });
