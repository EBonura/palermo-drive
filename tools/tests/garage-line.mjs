// The city bus and the line on its board (src/garage/garage.js): where the bus stands in VEHICLES, and how the line travels in the parts' codes (src/online/wire.js).
import assert from 'node:assert/strict';
import { VEHICLES, PARTS, LIVERIES, partCodes, partsFromCodes, cleanLook, busLine, partOpts } from '../../src/garage/garage.js';

// the online info frame carries a vehicle's index: the lorry and then the bus are the last two, in that order, and nothing before them moved
assert.deepEqual(VEHICLES.map(v => v.id), ['calessino', 'cassone', 'lapa50', 'vespa', 'scooterone', 'motorino', 'tascia', 'camion', 'autobus']);
assert.ok(LIVERIES.autobus.length && LIVERIES.autobus[0].id === 'amat');
// a look for a vehicle a game does not know is the Calessino, as before
assert.equal(cleanLook({ type: 'filobus', parts: { line: '806' } }).type, 'calessino');

// eight lines, the 803 first; only the bus takes them
const line = PARTS.find(p => p.id === 'line');
assert.equal(line.opts.length, 8); assert.equal(line.opts[0].id, '803');
for (const o of line.opts) assert.ok(/^\d{3}$/.test(o.ref) && o.to === o.to.toUpperCase() && o.to.length <= 30, o.id);
for (const v of VEHICLES) assert.equal(partOpts('line', v.id).length, v.id === 'autobus' ? 8 : 0, v.id);
assert.equal(busLine({}).ref, '803'); assert.equal(busLine({ line: '812' }).to, 'MONTEPELLEGRINO'); assert.equal(busLine(null).ref, '803');

// on the wire: every code is below 128 (the relay's limit) and uses the index of 'screen', which the bus never wears; it comes back as the line for a bus,
// and stays the flyscreen for a two-wheeler; a vehicle that takes neither drops it
const SCREEN = PARTS.findIndex(p => p.id === 'screen');
line.opts.forEach((o, i) => {
  const codes = partCodes('autobus', { line: o.id, rims: 'oro' });
  assert.deepEqual(codes, [PARTS.findIndex(p => p.id === 'rims') << 3 | 2, SCREEN << 3 | i]);
  assert.ok(codes.every(c => c < 128));
  assert.deepEqual(partsFromCodes('autobus', codes), { rims: 'oro', line: o.id });
});
assert.deepEqual(partsFromCodes('vespa', [SCREEN << 3 | 1]), { screen: 'alto' });
assert.deepEqual(partCodes('vespa', { screen: 'alto', line: '806' }), [SCREEN << 3 | 1]);
assert.deepEqual(partsFromCodes('calessino', [SCREEN << 3 | 3]), {});
assert.deepEqual(partsFromCodes('tascia', [SCREEN << 3 | 3]), {});
// the parts of before keep their codes
PARTS.slice(0, 16).forEach((p, i) => { if (!p.power) { const v = VEHICLES.find(x => partOpts(p.id, x.id).length); assert.deepEqual(partCodes(v.id, { [p.id]: partOpts(p.id, v.id)[0].id }), [(p.id === 'line' ? SCREEN : i) << 3 | p.opts.indexOf(partOpts(p.id, v.id)[0])], p.id); } });
console.log('garage-line: ok');
