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
const full = duel.foes[1].pac;   // whatever the balance of the day gives a picciuattu at danger 5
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
assert.equal(duel.foes[1].pac, full);
assert.deepEqual(messages[1], [28, 17, 3, 40, duel.foes[1].pac, 7, duel.foes[3].pac]);
assert.deepEqual(s.coop.slots, [1, 2, 3]);
globalThis.document = { createElement:() => ({ remove() {} }) };
receive(4, 0, ...duel.you.moves.map(m => POOL.indexOf(m)));
assert.equal(s.coop.helper.you.max, 52);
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

// Late join, then attacks alternating between the host and helper.
s.pvp = null;
duel.foes[1].style = 'testa';
duel.foes[3].style = 'vuci';
let guest;
const sent = [];
const host = {h:12, name:'Anna', send:b=>sent.push(b)};
const client = createCoop({
  state:()=>guest, root:{append(){}}, car:{onFoot:true}, available:()=>true,
  watch:{ near:()=>({inside:true,h:12}), dismiss(){} }, refresh(){}, playMove(){},
  begin(type, opts) {
    guest = {coop:opts.coop, foes:opts.types.map(()=>({})), duel:createDuel(type,{
      danger:opts.coop.danger, types:opts.types, foes:opts.types.length
    })};
    return true;
  }
});
client.ask(host);
const toHost = () => co.receive(peer,Uint8Array.from(sent.shift()),p,true);
const toGuest = () => client.receive(host,Uint8Array.from(messages.shift()),p,true);
messages.length = 0;
toHost(); toGuest(); toGuest(); toHost();
assert.equal(s.coop.helper.you.danger,5);
assert.deepEqual(guest.duel.foes.map(f=>f.style),['testa','vuci']);
co.after({side:'them',move:'buaffa',i:3});
toGuest(); client.next();
assert.deepEqual(guest.duel.foes.map(f=>f.style),['testa','manu']);
s.foes[1].k = 1; s.foes[1].bar = 0;
duel.foes[1].sciatu = 10;
s.coop.helper.you.style = guest.duel.you.style = 'testa';
assert.equal(co.redirect(s.foes[1]),true);
toGuest(); client.next();
assert.equal(guest.duel.foes[0].style,'vuci');
assert.equal(guest.duel.foes[0].style,duel.foes[1].style);
assert.equal(guest.duel.you.pac,s.coop.helper.you.pac);
console.log('Passed mid-fight styles, host and guest target updates and guest district.');
