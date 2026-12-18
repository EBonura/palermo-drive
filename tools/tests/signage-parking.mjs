import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { parkingBayFits, parkingBays, parkingLotBays, parkingPaint } from '../../src/signage/parking.js';

const p = [0, 0, 5, 0, 5, 2.5, 0, 2.5, 0, 0];
const bays = parkingBays([
  { p, kind: 'general' }, { p, kind: 'general', fee: 'yes' },
  { p, kind: 'general', fee: 'no' }, { p, kind: 'disabled', fee: 'no' },
  { p, kind: 'general', access: 'private' }, { p: [0, 0, 1, NaN] },
]);
assert.equal(bays.length, 5);
assert.deepEqual(bays.map(bay => bay.color), [null, 'paid', 'free', 'reserved', null]);
assert.deepEqual(bays.map(bay => bay.reserved), [false, false, false, true, true]);
assert.deepEqual([bays[0].x, bays[0].z, bays[0].hx, bays[0].hz, bays[0].length, bays[0].width], [2.5, 1.25, 1, 0, 5, 2.5]);
const { batches, count } = parkingPaint(bays, (x, z) => x + z);
assert.equal(count, 3);
assert.equal(batches.get('paid').length, 216);
assert.ok(batches.get('reserved').length > batches.get('free').length, 'accessible bay has a pavement symbol');
for (const positions of batches.values()) {
  for (let i = 0; i < positions.length; i += 9) {
    const [x, y, z, ax, , az, bx, , bz] = positions.slice(i, i + 9);
    assert.ok((az - z) * (bx - x) - (ax - x) * (bz - z) > 0, 'triangle faces up');
    assert.equal(y, x + z);
  }
}
assert.equal(parkingPaint(bays, () => NaN).count, 0);
for (const kind of ['taxi', 'loading', 'motorcycle', 'charging']) {
  const [reserved] = parkingBays([{ p, kind }]);
  assert.equal(reserved.reserved, true);
  assert.equal(reserved.color, 'reserved');
  const paint = parkingPaint([reserved], () => 0).batches.get('reserved');
  assert.ok(paint.length > batches.get('free').length, kind + ' has a painted label');
}
const [unclassified] = parkingBays([{ p, kind: 'unknown', access: 'reserved' }]);
assert.equal(parkingPaint([unclassified], () => 0).batches.get('reserved').length, batches.get('free').length);
const [kerbBay] = parkingBays([{ p, fee: 'yes', prov: 'inferred', kind: 'general',
  parallel: true, source: 'municipal-order' }]);
assert.equal(kerbBay.parallel, true);
assert.equal(kerbBay.provenance, 'inferred');
assert.equal(kerbBay.color, 'paid');
assert.deepEqual([kerbBay.x, kerbBay.z, kerbBay.hx, kerbBay.hz], [2.5, 1.25, 1, 0]);
assert.equal(parkingPaint([kerbBay], () => 0).count, 1);
assert.equal(parkingPaint([kerbBay], (x, z) => x === kerbBay.x && z === kerbBay.z ? NaN : 0).count, 0);
const lot = { p: [0, 0, 24, 0, 24, 20, 0, 20, 0, 0], fee: 'yes' };
const contains = (_, x, z) => x > 0 && x < 24 && z > 0 && z < 20;
const lotBays = parkingLotBays([lot], [], contains);
assert.ok(lotBays.length > 10);
assert.ok(lotBays.every(bay => bay.provenance === 'inferred' && bay.color === 'paid'));
assert.ok(lotBays.every(bay => bay.points.every(([x, z]) => contains([], x, z))));
assert.equal(parkingLotBays([lot], bays, contains).length, 0, 'mapped stalls take precedence');
assert.equal(parkingLotBays([{ ...lot, fee: undefined }], [], contains).length, 0);
const roadsideLot = { p: [0, 0, 24, 0, 24, 2.6, 0, 2.6, 0, 0], fee: 'no' };
const roadsideBays = parkingLotBays([roadsideLot], [], (_, x, z) => x > 0 && x < 24 && z > 0 && z < 2.6);
assert.ok(roadsideBays.length > 2);
assert.ok(roadsideBays.every(bay => bay.parallel && bay.color === 'free' && bay.hx === 1 && bay.hz === 0));
const rejected = roadsideBays[0];
assert.equal(parkingBayFits(rejected, (x, z) => x !== rejected.x || z !== rejected.z), false);
assert.equal(parkingPaint([rejected], (x, z) => x === rejected.x && z === rejected.z ? NaN : 0).count, 0);
const pair = roadsideBays.slice(0, 2);
const singleSizes = pair.map(bay => parkingPaint([bay], () => 0).batches.get('free').length);
const shared = parkingPaint(pair, () => 0);
assert.equal(shared.count, 2);
assert.ok(shared.batches.get('free').length < singleSizes[0] + singleSizes[1]);
assert.equal(parkingBays([null, undefined]).length, 0);
assert.equal(parkingPaint(undefined, () => 0).count, 0);

// A 5×2.5 m stall needs 12 sections. Shared corners are projected only
// once per edge. A missing middle sample suppresses both adjacent spans.
let samples = 0;
const flat = parkingPaint([bays[1]], () => { samples++; return 0; });
assert.equal(samples, 2 * (12 + 4));
const gap = parkingPaint([bays[1]], x => x === 2.5 ? NaN : 0);
assert.equal(flat.batches.get('paid').length - gap.batches.get('paid').length, 4 * 18);

// The Ungheria splitter has a paid row on each side, with clear service
// lanes and breaks for the three pedestrian passages.
const ungTile = JSON.parse(readFileSync(
  new URL('../../world/tiles/-1_-2.json', import.meta.url), 'utf8'));
const ungLot = ungTile.signage.lots.find(l => l.oid === 66422225);
const inside = (ring,x,z) => {
  let hit=false;
  for (let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [ax,az]=ring[i], [bx,bz]=ring[j];
    if ((az>z)!==(bz>z) && x<ax+(bx-ax)*(z-az)/(bz-az)) hit=!hit;
  }
  return hit;
};
const ungBays=parkingLotBays([ungLot],[],inside);
assert.equal(ungBays.length,32);
const lane=ungTile.roads.find(r=>r.k==='service' && r.p[0]===-500 && r.p[1]===-651.5).p;
for (const bay of ungBays) {
  assert.ok(bay.parallel && bay.color==='paid');
  for (const [x,z] of bay.points) {
    for (let i=0;i<lane.length-2;i+=2) {
      const dx=lane[i+2]-lane[i], dz=lane[i+3]-lane[i+1];
      const t=Math.max(0,Math.min(1,((x-lane[i])*dx+(z-lane[i+1])*dz)/(dx*dx+dz*dz)));
      assert.ok(Math.hypot(x-lane[i]-t*dx,z-lane[i+1]-t*dz)>1.25,'Ungheria lane blocked');
    }
  }
}
for (const bay of ungBays) for(const [x,z] of bay.points) {
  const asphalt = ungTile.streets.asphalt.some(rings=>rings.reduce((hit,p)=>{
    const ring=Array.from({length:p.length/2},(_,i)=>[p[i*2],p[i*2+1]]);
    return hit!==inside(ring,x,z);
  },false));
  assert.ok(asphalt, 'Ungheria bay off asphalt at '+[x,z]);
}
console.log('Parking tests passed, including 32 Ungheria bays and both service lanes.');
