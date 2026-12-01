import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CHURCH_DATA, FP, LINES } from '../../src/landmark-footprints.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { LANDMARK_FOOTPRINT_ID, validateLandmarkFootprints } from '../../src/engine/assets/landmark-footprint-schema.js';

const entry = entries.find(({ definition }) => definition.id === LANDMARK_FOOTPRINT_ID);
assert.equal(entry.source, 'assets/definitions/landmarks/footprints.json');
const payload = { churches: CHURCH_DATA, footprints: FP, lines: LINES };
const fingerprint = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
// Captured from the three original source files at eee84a2 with canonical object keys.
assert.equal(fingerprint, 'bb9ad4080ccfc1d970954c6a9aa616f1f793d396f966765701cd1229f9981b68');
assert.equal(Object.keys(FP).length, 31);
assert.equal(CHURCH_DATA[1][1], '', 'unnamed baked churches remain valid');
const invalid = structuredClone(entry.definition);
invalid.footprints.politeama.p.pop();
assert.throws(() => validateLandmarkFootprints(invalid, (field, message) => {
  throw new TypeError(field + ': ' + message);
}), /footprints\.politeama\.p: expected at least three X\/Z pairs/);

console.log('Landmark footprints, lines, and parametric church rows match the legacy data.');
