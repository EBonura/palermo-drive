import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  return next(specifier === 'three' ? threeUrl.href : specifier, context);
} });
const { generatePlateText, LICENSE_PLATE_WORDS, PLATE_TEXT_PROFILE } = await import('../../src/vehicles/plate-generator.js');

const a = generatePlateText('traffic:stable-42');
assert.equal(generatePlateText('traffic:stable-42'), a, 'the same vehicle identity keeps the same phrase');
assert.ok(LICENSE_PLATE_WORDS.includes(a));
assert.notEqual(generatePlateText('traffic:stable-42'), generatePlateText('traffic:stable-43'));
assert.ok(LICENSE_PLATE_WORDS.includes('800A'));
for (const phrase of ['SUCA', 'PANIELLA', 'ITTASSI', 'FILIETTU', 'ARANCINA', 'CUINNUTU', 'MIZZICA', 'AMUNÌ', 'A TIA', 'TALÈ', 'MINCHIA', 'CAMURRIA', 'PICCIOTTO']) {
  assert.ok(LICENSE_PLATE_WORDS.includes(phrase), `catalog retains ${phrase}`);
}
for (let i = 0; i < 1000; i++) assert.ok(LICENSE_PLATE_WORDS.includes(generatePlateText(`traffic:${i}`)));
assert.equal(PLATE_TEXT_PROFILE.background, '#ffffff');
assert.equal(PLATE_TEXT_PROFILE.ink, '#111111');
assert.equal(PLATE_TEXT_PROFILE.fontWeight, 900);

console.log('fictional Sicilian plate catalog and deterministic identity assignment passed');
