// node --test tools/build/hypot.test.mjs
// tools/build/runtime/hypot.js against the built-in: the same bits in V8 (Node, Chrome, Android). Safari's built-in rounds the last bit differently in about a third of all calls, so there it makes an iPhone agree with everybody else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pdHypot } from './runtime/hypot.js';
const same = a => assert.ok(Object.is(pdHypot(...a), Math.hypot(...a)), `${a.map(String)}: ${pdHypot(...a)} not ${Math.hypot(...a)}`);
test('the same bits as the engine, near and far', () => {
  let s = 7; const u = () => (s = Math.imul(s, 1664525) + 1013904223 | 0) / 2147483648, far = () => u() * 10 ** (u() * 20), near = () => u() * 1000;
  for (let i = 0; i < 300000; i++) for (const r of [near, far]) { same([r(), r()]); same([r(), r(), r()]); }
});
test('zeros, infinities, what is not a number, and any count of arguments', () => {
  const S = [0, -0, 1, -3, NaN, Infinity, -Infinity, 5e-324, 1e308, 1e-300, undefined, null, '4'];
  same([]); for (const a of S) { same([a]); for (const b of S) { same([a, b]); for (const c of S) { same([a, b, c]); same([a, b, c, 2]); } } }
});
