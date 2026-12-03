// The Garage parts frames ([7] from a game, [14] from the relay) against a running `wrangler dev` (see README.md): who is told, who is never told, the rules for a bad [7], and that the INFO and ENTER of a name
// stay exactly what they were. The frames are read here with no help from the game's own parser.
//   RELAY=http://127.0.0.1:8799 node test/parts-e2e.mjs      (a fresh `wrangler dev`)
import { sleep, Client, freshIp, stateFrame, infoBytes, stats } from './lib.mjs';

let bad = 0;
const ok = (label, v, extra = '') => { console.log(label.padEnd(86), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const raw = c => { c.ws.addEventListener('message', e => { c.frames.push(new Uint8Array(e.data)); }); c.frames = []; return c; };
async function join(name, x, z, ver = 3) {
  const c = raw(await Client.open({ ip: freshIp() })); c.send(Uint8Array.from(ver === 3 ? [1, 3, 0, ...infoBytes(name)] : [1, 2, ...infoBytes(name)])); c.handle = (await c.next(f => f.t === 'WELCOME', 3000)).handle;
  c.send(stateFrame(x, z)); return c;
}
const partsOf = (c, h) => c.frames.filter(f => f[0] === 14 && (f[1] | f[2] << 8) === h).map(f => [...f.slice(3)].join());
const handleOf = c => c.handle;
const wearer = await join('Wearer sixteen c', 0, 0), yes = await join('yes', 10, 0), old = await join('old', 12, 0), v2 = await join('v2', 14, 0, 2);
for (let i = 0; i < 4; i++) { for (const [c, x] of [[wearer, 0], [yes, 10], [old, 12], [v2, 14]]) c.send(stateFrame(x, 0)); await sleep(500); }   // the sets are worked out about once a second
ok('CAPS says the parts are taken (bit 1)', yes.frames.some(f => f[0] === 12 && f.length === 2 && (f[1] & 2) === 2));
yes.send(Uint8Array.from([7]));   // understands, wears nothing
wearer.send(Uint8Array.from([7, 9, 42, 127]));
await sleep(600);
ok('a game that said yes is sent what a player near it wears', partsOf(yes, handleOf(wearer)).join('|') === '9,42,127', JSON.stringify(partsOf(yes, handleOf(wearer))));
ok('a game from before is never sent a parts frame', !old.frames.some(f => f[0] === 14) && !v2.frames.some(f => f[0] === 14));
const en = old.frames.find(f => f[0] === 2 && (f[1] | f[2] << 8) === handleOf(wearer));
ok('and its ENTER of the player is the name only, whole', en && en.length === 6 + 16 && new TextDecoder().decode(en.slice(6)) === 'Wearer sixteen c', en && en.length);
const st = await stats();
wearer.send(Uint8Array.from([7, 128])); wearer.send(Uint8Array.from([7, ...new Array(17).fill(1)]));
await sleep(300);
ok('a code of 128 and 17 codes are refused as malformed', ((await stats()).dropped.malformed || 0) - (st.dropped.malformed || 0) === 2);
await sleep(2100);
wearer.send(Uint8Array.from([7])); await sleep(500);
ok('taking them all off is told as an empty frame', partsOf(yes, handleOf(wearer)).at(-1) === '', JSON.stringify(partsOf(yes, handleOf(wearer))));
v2.send(Uint8Array.from([7, 1])); await sleep(300);
ok('a v2 player sending [7] gets nothing back for it', !v2.frames.some(f => f[0] === 14));
// a late yes is sent the state of things
await sleep(2100); wearer.send(Uint8Array.from([7, 5])); await sleep(300);
const late = await join('late', 11, 0); for (let i = 0; i < 4; i++) { late.send(stateFrame(11, 0)); await sleep(500); } late.send(Uint8Array.from([7])); await sleep(500);
ok('a game that says yes later is sent what the others wear', partsOf(late, handleOf(wearer)).join('|') === '5', JSON.stringify(partsOf(late, handleOf(wearer))));
for (const c of [wearer, yes, old, v2, late]) c.ws.close();
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
