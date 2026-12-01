import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CHURCH_DATA, FP, LINES } from '../../src/landmark-footprints.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { LANDMARK_FOOTPRINT_ID, validateLandmarkFootprints } from '../../src/engine/assets/landmark-footprint-schema.js';

const entry = entries.find(({ definition }) => definition.id === LANDMARK_FOOTPRINT_ID);
assert.equal(entry.source, 'assets/definitions/landmarks/footprints.json');
const facades = Object.entries(FP).filter(([id, footprint]) => footprint.origin && !id.startsWith('osm'));
assert.equal(facades.length, 7);
const originalFootprints = Object.fromEntries(Object.entries(FP).filter(([id, footprint]) => !footprint.origin && !id.startsWith('osm')));
const payload = { churches: CHURCH_DATA, footprints: originalFootprints, lines: LINES };
const fingerprint = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
// Captured from the three original source files at eee84a2 with canonical object keys.
assert.equal(fingerprint, 'bb9ad4080ccfc1d970954c6a9aa616f1f793d396f966765701cd1229f9981b68');
const extracted = Object.fromEntries(Object.entries(FP).filter(([id]) => id.startsWith('osm')));
assert.equal(Object.keys(extracted).length, 128);
assert.equal(createHash('sha256').update(JSON.stringify(extracted)).digest('hex'),
  '7042f463c4fefb6cc9e9c20ece078ea8765eae6542ad475a624c6a747e03141b');
assert.equal(Object.keys(FP).length, 166);
assert.equal(CHURCH_DATA[1][1], '', 'unnamed baked churches remain valid');
const invalid = structuredClone(entry.definition);
invalid.footprints.politeama.p.pop();
assert.throws(() => validateLandmarkFootprints(invalid, (field, message) => {
  throw new TypeError(field + ': ' + message);
}), /footprints\.politeama\.p: expected at least three X\/Z pairs/);

console.log('Landmark footprints, lines, and parametric church rows match the legacy data.');
