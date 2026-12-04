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
const coastIds = new Set(['osmW73395733', 'osmW73395786', 'osmW73411051']);
const lanzaIds = new Set(['osmW279883350', 'osmW279883620']);
const greciId = 'osmW49683271';
const extracted = Object.fromEntries(Object.entries(FP).filter(([id]) => id.startsWith('osm') && !coastIds.has(id) && !lanzaIds.has(id) && id !== greciId));
assert.equal(Object.keys(extracted).length, 128);
assert.equal(createHash('sha256').update(JSON.stringify(extracted)).digest('hex'),
  '7042f463c4fefb6cc9e9c20ece078ea8765eae6542ad475a624c6a747e03141b');
const coast = Object.fromEntries(Object.entries(FP).filter(([id]) => coastIds.has(id)));
assert.equal(createHash('sha256').update(JSON.stringify(coast)).digest('hex'),
  '528e5e7300206feae52b16dd2371a097fc7d829ac6e5000b235c5e9d8c3f67eb');
const lanza = Object.fromEntries(Object.entries(FP).filter(([id]) => lanzaIds.has(id)));
assert.equal(createHash('sha256').update(JSON.stringify(lanza)).digest('hex'),
  '2883f25e941db62fda6d582df7190a9c84b3d6ef467a65cd7a87dccb762267ee');
assert.equal(createHash('sha256').update(JSON.stringify(FP[greciId])).digest('hex'),
  'a1cdf09e7444912334e8c183ff2e2e5a55108fa6567846465bfb01c6cb40d00a');
assert.equal(Object.keys(FP).length, 172);
assert.equal(CHURCH_DATA[1][1], '', 'unnamed baked churches remain valid');
const invalid = structuredClone(entry.definition);
invalid.footprints.politeama.p.pop();
assert.throws(() => validateLandmarkFootprints(invalid, (field, message) => {
  throw new TypeError(field + ': ' + message);
}), /footprints\.politeama\.p: expected at least three X\/Z pairs/);

console.log('Landmark footprints, lines, and parametric church rows match the legacy data.');
