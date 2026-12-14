// node tools/tests/tile-decoder.mjs
import assert from 'node:assert/strict';
import { encode } from '../build/codec.mjs';
import { decode, decodeSteps } from '../build/runtime/decode.js';

const numbers = [0, 1, -1, 63, -64, 64, -65, 8191, -8192, 8192, -8193,
  1048575, -1048576, 1048576, -1048577, 2 ** 31, -(2 ** 32), 2 ** 48];
const input = [
  null, '', [], {}, numbers, ...numbers,
  ['ò', '', 'Città', '🚲', 'a'.repeat(128), 'b'.repeat(16384), ''],
  ['w999999999999999', 'w1', 'n1000000000', 'r1234567.9', 'r1.0'],
  { streets: numbers.map((x, i) => ({ x, id: 'n' + i, tag: 'Libertà' })),
    coords: Array.from({ length: 512 }, (_, i) => i % 2 ? 3000 - i * .125 : i * .25) },
];
for (const value of input) {
  const raw = encode(value);
  const data = new Uint8Array(raw.length + 6);
  data.set(raw, 3);
  const bytes = data.subarray(3, 3 + raw.length);
  assert.deepEqual(decode(bytes), value);
  const steps = decodeSteps(bytes, -1);
  let current;
  do { current = steps.next(); } while (!current.done);
  assert.deepEqual(current.value, value);
  assert.deepEqual(bytes, Uint8Array.from(raw));
}
// TextDecoder originally stripped exactly one leading byte order mark per entry.
assert.deepEqual(decode(encode(['\uFEFFtest', '\uFEFF\uFEFFx', 'y\uFEFFz'])), ['test', '\uFEFFx', 'y\uFEFFz']);
console.log('PDB1 numeric boundaries, string tables and interrupted decoding passed');
