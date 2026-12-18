// node tools/tests/driver-facing.mjs
import assert from 'node:assert/strict';
import { driverFacing } from '../../src/garage/driver-sheet.js';

// On both clients the duellists occupy opposite marks. Observers can see
// the ring from either side. Positive screen X must mirror the left pose.
for (let i = 0; i < 256; i++) {
  const angle = 2 * Math.PI * i / 256;
  for (const side of [-1, 1]) {
    const camX = side * Math.cos(angle) * 7;
    const camZ = -side * Math.sin(angle) * 7;
    for (const mark of [-1, 1]) {
      const x = mark * Math.sin(angle) * 2, z = mark * Math.cos(angle) * 2;
      const bearing = Math.atan2(camX - x, camZ - z);
      const heading = Math.atan2(-x, -z);
      assert.equal(driverFacing(bearing, heading), -mark * side);
      assert.equal(driverFacing(bearing, heading + 2 * Math.PI), -mark * side);
    }
  }
  assert.equal(driverFacing(angle, angle), 0);
  assert.equal(driverFacing(angle, angle + Math.PI), 2);
}
console.log('256 ring headings, both fighters, both viewpoints, front and back passed');
