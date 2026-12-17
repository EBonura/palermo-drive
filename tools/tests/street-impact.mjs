import assert from 'node:assert/strict';
import { beginImpactFrame, installImpacts, startSweep, sweepDebris } from '../../src/walls/street-impact.js';

let hits = 0,
  queries = 0,
  secondary;
const lines = [];
const hooks = {
  breakFence(s, speed, nx, nz, car) {
    if (speed < 3) return false;
    hits++;
    s.fn.gone = true;
    secondary = {};
    startSweep(secondary, 0, 0);
    car.vx = 0;
    return true;
  },
};
installImpacts(hooks, {
  query(x, z, X, Z, visit) {
    queries++;
    for (const s of lines) visit(s);
  },
});
const chair = (x = 1) => {
  const s = Object.assign([x, -0.5, x, 0.5], { crest: 1, fn: { kind: 'chair', height: 1 } });
  s.fn.edges = [s];
  return s;
};
const throwAcross = (y = 0.5) => {
  const body = {};
  startSweep(body, 0, 0);
  sweepDebris(body, 2, y, 0, 13, 0);
};
const car = { vx: 12, vz: 0 };
assert(!hooks.breakFence(chair(), 1, -1, 0, car));
assert.equal(hooks.streetImpact, undefined);
beginImpactFrame();
lines.push(chair(), chair(1.5));
throwAcross();
assert.equal(hits, 0);
beginImpactFrame();
assert.equal(hits, 1);
assert.equal(hooks.streetImpact.seq, 1);
assert.equal(lines[0].fn.gone, true);
assert(secondary.spent);
throwAcross(4);
beginImpactFrame();
assert.equal(hits, 1);
lines.push([0.5, -2, 0.5, 2]);
throwAcross();
beginImpactFrame();
assert.equal(hits, 1);
lines.pop();
throwAcross();
lines[1].fn.edges = [];
beginImpactFrame();
assert.equal(hits, 1);
queries = 0;
for (let i = 0; i < 100; i++) throwAcross(4);
assert.equal(queries, 8);
console.log('Delayed debris, nearest contact, altitude, walls, unload and bounded work passed');
