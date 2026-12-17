import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fazello, spaces} from '../../src/city/fazello.js';
import {parkingBays} from '../../src/signage/parking.js';

test('Centrale has separate coach and car bays with spare spaces', () => {
  const tile = JSON.parse(readFileSync(new URL('../../world/tiles/1_1.json', import.meta.url)));
  fazello(tile, '1_2');
  assert.ok(tile.signage.lots.some(l => l.oid === 683133537));
  fazello(tile, '1_1');
  assert.ok(!tile.signage.lots.some(l => l.oid === 683133537));
  const bays = parkingBays(tile.signage.bays).filter(b => b.sourceKind === 'fazello');
  assert.equal(bays.filter(b => b.color === 'paid').length, 12);
  assert.equal(bays.filter(b => b.reserved).length, 8);
  assert.equal(spaces.filter(b => b.model === 'tourCoach').length, 5);
  assert.equal(spaces.filter(b => b.model && b.model !== 'tourCoach').length, 9);
});

test('bay rectangles do not overlap and the 4 m car aisle stays clear', () => {
  for (const [i,a] of spaces.entries()) {
    for (const b of spaces.slice(i+1)) {
      const separated = (u,v) => {
        const sn = Math.sin(u.angle), cs = Math.cos(u.angle);
        const x = v.x-u.x, z = v.z-u.z;
        const c = Math.abs(Math.cos(u.angle-v.angle)), s = Math.abs(Math.sin(u.angle-v.angle));
        return 2*Math.abs(x*sn+z*cs) >= u.length+c*v.length+s*v.width ||
          2*Math.abs(x*cs-z*sn) >= u.width+s*v.length+c*v.width;
      };
      assert.ok(separated(a,b) || separated(b,a));
    }
    for (let j=0; j<a.p.length; j+=2) {
      const distance = ((a.p[j]-500)*49.5-(a.p[j+1]-836.3)*64.2)/Math.hypot(49.5,64.2);
      assert.ok(distance >= 2);
    }
  }
});
