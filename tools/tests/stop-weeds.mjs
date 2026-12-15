// node tools/tests/stop-weeds.mjs [--all]
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { collectStops, inWaitingArea } from '../../src/props/stop-weeds.js';

const items = JSON.parse(readFileSync('world/tiles/-14_-17.json')).props.items;
const stops = [];
collectStops(stops,items,-7000,-8500,500);
assert.equal(stops.length, 10);
for (const [x,z,h] of [
  [-6639.09,-8238.39,1.97], [-6636.46,-8234.49,1.23], [-6636.02,-8234.74,.39]
]) assert.ok(inWaitingArea(stops,x,z,h));
assert.ok(!inWaitingArea(stops,-6635.81,-8234.5,.32), 'keep low grass beyond the queue');
assert.ok(!inWaitingArea(stops,-6637.6,-8240.4,7), 'do not strip the adjacent verge');

// Pedestrians wait at the mapped point even when the pole snaps off asphalt.
const moved = [];
collectStops(moved, [{k:'busstop', x:100, z:10}, {k:'tree', x:200, z:10}], 0,0,500);
moved.push(105,10);
assert.ok(inWaitingArea(moved,98,10,.5));
assert.ok(inWaitingArea(moved,107,10,.5));
assert.ok(!inWaitingArea(moved,200,10,.5));

// A cached tile can supply its own positions and the opposite edge of its neighbour.
const edge = [{k:'busstop', x:-.1, z:-.1}, {k:'busstop', x:-6, z:-6}];
for (const x of [-500,0]) for (const z of [-500,0]) {
  const near = [];
  collectStops(near,edge,x,z,500);
  assert.equal(near.length, x===-500 && z===-500 ? 4 : 2);
  assert.ok(inWaitingArea(near,.5,.5,.7));
}

if (process.argv.includes('--all')) {
  let sites = 0, boundaries = 0;
  for (const file of readdirSync('world/tiles').filter(f=>f.endsWith('.json'))) {
    const [i,j] = file.slice(0,-5).split('_').map(Number);
    const raw = JSON.parse(readFileSync('world/tiles/'+file)).props?.items || [];
    for (const item of raw) {
      if (item.k !== 'busstop') continue;
      sites++;
      for (const [dx,dz] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
        const x=(i+dx)*500, z=(j+dz)*500;
        const px=Math.max(x,Math.min(item.x,x+500)), pz=Math.max(z,Math.min(item.z,z+500));
        if (Math.hypot(px-item.x,pz-item.z)>=3.54) continue;
        if (dx || dz) boundaries++;
        const near = [];
        collectStops(near,raw,x,z,500);
        assert.ok(inWaitingArea(near,px,pz,3), file+' misses '+item.n);
      }
    }
  }
  console.log({sites, boundaries});
}
