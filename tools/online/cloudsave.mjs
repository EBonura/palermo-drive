// The cloud save from the game itself (src/services/cloud-save.js), against the real relay code on this machine: one browser plays and uploads, a second one with nothing stored types the first one's
// code in Options and gets the progress back; a third with more progress of its own is asked first; deleting stops the uploads.
//   (cd relay-worker && npx wrangler dev --port 8799 --ip 127.0.0.1 --var JURISDICTION:)
//   tools/release/withbrowser.sh node tools/online/cloudsave.mjs --root <dist> --relay ws://127.0.0.1:8799/r
import { start, player, sleep, until, arg } from './lib.mjs';
if (!arg('relay', '')) { console.log('needs --relay ws://127.0.0.1:<port>/r (wrangler dev): the simulator keeps no saves'); process.exit(2); }
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(84), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const ev = (P, fn, a) => P.page.evaluate(fn, a);
const KEYS = ['palermoDrive.garage.v1', 'palermoDrive.events.v1', 'palermoDrive.secrets.v1', 'palermoDrive.tapes.v1', 'pd.sfida.pvp', 'pd.sfida.wins'];
const read = P => ev(P, K => Object.fromEntries(K.map(k => [k, localStorage.getItem(k)])), KEYS);
const cloud = P => ev(P, () => JSON.parse(localStorage.getItem('palermoDrive.cloud.v1') || '{}'));
const msg = P => ev(P, () => document.querySelector('.pd-cloudmsg')?.textContent || '');
const typeCode = (P, code) => ev(P, code => { const box = document.querySelector('[data-cloud]'); box.querySelector('.pd-cloudin').value = code; box.querySelector('[data-cl="restore"]').click(); }, code);
const h = await start();
try {
  const A = await player(h, { name: 'Anna', x: 776, z: 156, isolated: true, extra: 'cloud=on&cash=340' });
  // progress on the first device: what the game wrote by itself plus a record of fights and a tape
  await ev(A, () => { localStorage.setItem('pd.sfida.pvp', JSON.stringify({ w: 3, l: 1 })); localStorage.setItem('palermoDrive.secrets.v1', JSON.stringify({ a: 1, b: 1, c: 1 })); });
  const g = await ev(A, () => { const s = localStorage.getItem('palermoDrive.garage.v1'); if (s) return s; const v = JSON.stringify({ cash: 340, owned: { lapa: 1 } }); localStorage.setItem('palermoDrive.garage.v1', v); return v; });
  await ev(A, () => dispatchEvent(new Event('pagehide')));
  const up = await until(async () => (await cloud(A)).t, 15000, 300);
  ok('the first device uploads when the page goes away', !!up, JSON.stringify(await cloud(A)));
  const code = (await cloud(A)).k, mine = await read(A);
  ok('it has a code of 26', /^[0-9A-HJKMNP-TV-Z]{26}$/.test(code || ''), '');

  // a new device types the code (with dashes, lower case, an O for a zero the way people copy it)
  const B = await player(h, { name: 'Bob', x: 776, z: 150, isolated: true, extra: 'cloud=on' });
  const before = await read(B);
  let loaded = false; B.page.once('load', () => { loaded = true; });
  await typeCode(B, code.match(/.{1,5}/g).join('-').toLowerCase().replace(/0/g, 'o'));
  ok('the second device reloads', !!(await until(() => loaded, 15000, 200)), await msg(B).catch(() => ''));
  await sleep(1500);
  const got = await read(B);
  ok('and has the first one\'s progress', KEYS.every(k => got[k] === mine[k]), JSON.stringify({ mine, got, before }).slice(0, 600));
  ok('and now saves under the same code', (await cloud(B)).k === code, '');

  // a wrong code and a code nobody has
  const C = await player(h, { name: 'Cara', x: 776, z: 144, isolated: true, extra: 'cloud=on' });
  await typeCode(C, 'ABC'); await sleep(600);
  const m1 = await msg(C);
  await sleep(4500); await typeCode(C, '0123456789ABCDEFGHJKMNPQRS'); await sleep(1500);
  const m2 = await msg(C);
  ok('a code that is not one, and one nobody has, are told apart', !!m1 && !!m2 && m1 !== m2, JSON.stringify([m1, m2]));

  // this device has more than the cloud: it is asked, and saying no keeps its own
  await ev(C, () => { localStorage.setItem('palermoDrive.garage.v1', JSON.stringify({ cash: 90000, owned: { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1, h: 1 } })); });
  let asked = ''; C.page.once('dialog', d => { asked = d.message(); d.dismiss(); });
  await sleep(4500); await typeCode(C, code); await until(() => asked, 8000, 200);
  ok('a device with more progress is asked before it is replaced', !!asked, asked);
  ok('and a no keeps its own', /90000/.test((await read(C))['palermoDrive.garage.v1'] || ''), '');

  // delete on the first device: the copy is gone for everybody, and that device stops uploading
  await ev(A, () => document.querySelector('[data-cloud] [data-cl="remove"]').click());
  ok('delete: the first device is off', !!(await until(async () => (await cloud(A)).off === true, 8000, 200)), JSON.stringify(await cloud(A)));
  await sleep(4500); await typeCode(C, code); await sleep(1500);
  ok('and the code now finds nothing', (await msg(C)) === m2, JSON.stringify([await msg(C), m2]));
  for (const P of [A, C]) { const e = P.errs.filter(x => !/status of (404|409)/.test(x)); ok(`${P.name}: no errors (a 404 for a code nobody has and a 409 for a made-up wallet are the server's answers)`, !e.length, JSON.stringify(e).slice(0, 300)); }
} finally { await h.close(); }
console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
