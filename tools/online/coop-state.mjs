// Run with node tools/online/coop-state.mjs. Covers ordering that is hard to
// reproduce reliably with two real pages (see coop.mjs for the input tests).
import assert from 'node:assert/strict';
import { createCoop } from '../../src/sciarra/coop.js';
import { createDuel, POOL, TYPES } from '../../src/sciarra/sfida-rules.js';
import { perks } from '../../src/sciarra/skills.js';

const messages = [];
const peer = { h: 15, name: 'Bob', send(bytes) {
  assert.ok(bytes.length <= 8);
  messages.push(bytes);
} };
const p = { shown:true, vehicle:'car', x:0, z:1 };
const duel = createDuel('picciottu', { danger:5, foes:4, perks:perks({ forza:10 }) });
duel.foes[0].pac = 0; duel.foes[0].down = true;
duel.foes[2].pac = 7;
const s = { type:duel.type, phase:'fight', cx:0, cz:0, duel, foes:duel.foes.map(f => ({ variant:TYPES[f.type].variants[1] })) };
let hit;
const co = createCoop({ state:() => s, radius:4.2, root:{ append() {} }, partner:f => { hit = f; } });
const receive = (...data) => co.receive(peer, Uint8Array.of(28, 17, ...data), p, true);
receive(1, 10, 3, 2, 5, 7);
assert.equal(messages.length, 0);
p.vehicle = 'foot';
co.tick(() => true);
assert.equal(messages[0][4] >> 4, 5);
assert.equal(messages[0][4] & 15, 7);
assert.equal(duel.foes[1].pac, 63);
assert.deepEqual(messages[1], [28, 17, 3, 40, duel.foes[1].pac, 7, duel.foes[3].pac]);
assert.deepEqual(s.coop.slots, [1, 2, 3]);
globalThis.document = { createElement:() => ({ remove() {} }) };
receive(4, 0, ...duel.you.moves.map(m => POOL.indexOf(m)));
assert.equal(s.coop.helper.you.max, 58);
assert.equal(co.receive(peer, Uint8Array.of(28, 16, 5, 0, 1, 3), p, true), false);
assert.equal(co.next(), false);
receive(5, 0, 1, 3);
assert.equal(co.next(), true);
assert.equal(hit, s.foes[2]);
assert.equal(duel.foes[2].pac, 0);
assert.equal(duel.over, null);
assert.equal(messages.at(-1)[5], 0);
receive(6);
assert.equal(s.coop, null);
s.pvp = {};
receive(1, 10, 3, 2, 5, 7);
assert.equal(s.coop, null);
assert.equal(messages.at(-1)[2], 6);
console.log('Passed delayed foot update, mid-fight slots, guest stats, stale session, damage, exit and PvP exclusion');
