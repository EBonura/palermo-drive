// The roster, bare and long, against a running `wrangler dev` (see README.md): 60 v3 players, a v3 asker that sends the bare request (an older game) and one that sends the long request,
// a v2 player, and the rules for a bad request. The frames are read here with no help from the game's own parser.
//   RELAY=http://127.0.0.1:8799 node test/roster-e2e.mjs      (a fresh `wrangler dev`: it expects to be the only user)
import { sleep, Client, freshIp, stateFrame, infoBytes } from './lib.mjs';

let bad = 0;
const ok = (label, v, extra = '') => { console.log(label.padEnd(86), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const hello3 = name => Uint8Array.from([1, 3, 0, ...infoBytes(name)]);
const raw = c => { c.ws.addEventListener('message', e => { const f = new Uint8Array(e.data); (c.frames ||= []).push(f); }); c.frames = []; return c; };
async function join3(name, x, z) {
  const c = raw(await Client.open({ ip: freshIp() })); c.send(hello3(name)); await c.next(f => f.t === 'WELCOME', 3000);
  c.send(stateFrame(x, z)); return c;
}
const got = (c, type, ms = 1500) => new Promise(r => { const t0 = performance.now(), look = () => { const f = c.frames.find(f => f[0] === type); if (f) r(f); else if (performance.now() - t0 > ms) r(null); else setTimeout(look, 25); }; look(); });
const entries = (f, head, n) => { const out = []; let o = head; for (let i = 0; i < n; i++) { const h = f[o] | f[o + 1] << 8; out.push({ h, name: new TextDecoder().decode(f.slice(o + 9, o + 9 + f[o + 8])) }); o += 9 + f[o + 8]; } if (o !== f.length) throw new Error('frame not exactly laid out'); return out; };

const asker = await join3('asker', 0, 0), N = 60, others = [];
for (let i = 0; i < N; i++) others.push(await join3('p' + i, 60 * (i + 1), 0));
const v2 = raw(await Client.open({ ip: freshIp() })); v2.send(Uint8Array.from([1, 2, ...infoBytes('old')])); await v2.next(f => f.t === 'WELCOME', 3000); v2.send(stateFrame(5, 5));
await sleep(1200);

ok('a v3 client is told the relay takes the long roster (CAPS [12][1]) right after WELCOME', asker.frames.some(f => f[0] === 12 && f.length === 2 && (f[1] & 1) === 1));
ok('a v2 client gets no CAPS', !v2.frames.some(f => f[0] === 12));

asker.frames.length = 0; asker.send(Uint8Array.from([6]));
const b = await got(asker, 11);
ok('bare request: answered with the old frame [11] and no long one', !!b && !asker.frames.some(f => f[0] === 13));
if (b) { const n = b[3], e = entries(b, 4, n); ok('bare request: 40 entries, the 40 nearest in order (the v2 player is nearest, then p0 to p38)', n === 40 && e[0].name === 'old' && e.slice(1).every((x, i) => x.name === 'p' + i) && (b[1] | b[2] << 8) === N + 2, `n=${n} online=${b[1] | b[2] << 8}`); }

await sleep(3200);
asker.frames.length = 0; asker.send(Uint8Array.from([6, 1]));
const l = await got(asker, 13);
ok('long request: answered with [13] and no old frame', !!l && !asker.frames.some(f => f[0] === 11));
if (l) { const n = l[3] | l[4] << 8, e = entries(l, 5, n); ok('long request: everybody but the asker (61 with the v2 player), nearest first', n === N + 1 && e.slice(0, 2).map(x => x.name).join() === 'old,p0' && e.slice(2).every((x, i) => x.name === 'p' + (i + 1)), `n=${n} first=${e.slice(0, 3).map(x => x.name)}`); }

// the rate gap is shared: a second request of either kind inside 3 s is dropped
asker.frames.length = 0; asker.send(Uint8Array.from([6, 1])); asker.send(Uint8Array.from([6])); await sleep(600);
ok('a second request inside the gap gets nothing (either form)', !asker.frames.some(f => f[0] === 11 || f[0] === 13));

// malformed requests are dropped, not answered, and the socket stays open
await sleep(3200); asker.frames.length = 0;
for (const f of [[6, 0], [6, 2], [6, 1, 0], [6, 255, 1]]) asker.send(Uint8Array.from(f));
await sleep(600);
ok('malformed roster requests are not answered and the socket stays open', !asker.frames.some(f => f[0] === 11 || f[0] === 13) && asker.closeCode === null);
asker.send(Uint8Array.from([6, 1])); ok('and the next good request is answered', !!(await got(asker, 13)));

// a v2 player: nothing, as always
v2.frames.length = 0; v2.send(Uint8Array.from([6])); v2.send(Uint8Array.from([6, 1])); await sleep(600);
ok('a v2 player gets no roster of either form', !v2.frames.some(f => f[0] === 11 || f[0] === 13));

for (const c of [asker, v2, ...others]) c.ws.close();
console.log(bad ? `${bad} FAILED` : 'all passed');
process.exit(bad ? 1 : 0);
