// The path of the 662, an AMAT line that no longer runs and so is not in the timetable feed: traced street by street from AMAT's own sheet of it
// (STADIO - S. FILIPPO NERI, the itinerary of 2006 to 2013, web.archive.org of amat.pa.it/662.pdf and amat.pa.it/Le_Linee/662.htm) over the roads of the
// world tiles. Writes assets/traffic/bus-extra.json, which assets/traffic/bake-bus.cjs appends to the baked routes.
//   node tools/nav/bus-662.mjs
import fs from 'fs';
import path from 'path';
import { loadNet, ROOT } from '../../assets/missions/roadnet.mjs';

const net = loadNet({ extraFn: () => true });
const adj = net.nodes.map(() => []);
for (const e of net.edges) {
  if (e.r.k === 'footway' || e.r.k === 'steps' || e.r.k === 'path' || e.r.k === 'cycleway') continue;
  const o = e.r.o || (e.r.j === 'roundabout' ? 1 : 0);   // 1 one-way a to b, -1 b to a
  adj[e.a].push({ to: e.b, e, wrong: o < 0 }); adj[e.b].push({ to: e.a, e, wrong: o > 0 });
}
// the sheet's streets by the names the tiles give them, with the stretch of the city each is looked for in (several have namesakes far off)
const BOX = [-6000, -8500, -1500, -3000];
const inBox = p => p[0] > BOX[0] && p[0] < BOX[2] && p[1] > BOX[1] && p[1] < BOX[3];
const nodesOf = re => { const s = new Set(); for (const e of net.edges) if (re.test(e.r.n || '')) for (const i of [e.a, e.b]) if (net.main(i) && inBox(net.nodes[i])) s.add(i); return [...s]; };
const S = {
  fante: /^Viale del Fante$/, cassara: /^Via Antonino Cassarà$/, papa: /^Piazza Giovanni Paolo II$/, gasperi: /^Via Alcide De Gasperi$/,
  strasburgo: /^Viale Strasburgo$/, lanza: /^Via Giuseppe Lanza di Scalea$/, einaudi: /^Via Luigi Einaudi$/, zappa: /^Via Gino Zappa$/,
  nicola: /^Via San Nicola$/, capparozzo: /^Via Giuseppe Capparozzo$/, bianchini: /^Via Ludovico Bianchini$/, croce: /^Viale Croce Rossa$/, sofia: /^Via Villa Sofia$/,
};
const N = Object.fromEntries(Object.entries(S).map(([k, re]) => [k, nodesOf(re)]));
for (const k in N) if (!N[k].length) throw new Error('no street ' + k);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const meet = (a, b) => { let best = null, bd = 1e9; for (const i of N[a]) for (const j of N[b]) { const d = dist(net.nodes[i], net.nodes[j]); if (d < bd) { bd = d; best = i; } } if (bd > 60) console.warn('  ' + a + ' and ' + b + ' are', Math.round(bd), 'm apart'); return best; };
// shortest way from a to b that takes the sheet's streets in their order: the state is the node and how many of them have been taken; anything else (a link
// the sheet does not name, as through Villa Adriana) counts several times its length, and a one-way the wrong way dearer still
function run(a, b, streets) {
  const n = streets.length, key = (u, k) => u * (n + 1) + k;
  const D = new Map([[key(a, 0), 0]]), P = new Map(), q = [[0, a, 0]];
  let goal = null;
  while (q.length) {
    q.sort((x, y) => y[0] - x[0]); const [d, u, k] = q.pop(); if (u === b && k === n) { goal = key(u, k); break; } if (d > D.get(key(u, k))) continue;
    for (const { to, e, wrong } of adj[u]) {
      const nm = e.r.n || '', next = k < n && S[streets[k]].test(nm), here = k > 0 && S[streets[k - 1]].test(nm);
      const nk = next ? k + 1 : k, nd = d + e.l * (next || here ? 1 : 6) * (wrong ? 40 : 1), id = key(to, nk);
      if (nd < (D.get(id) ?? 1e18)) { D.set(id, nd); P.set(id, [key(u, k), to, e, wrong]); q.push([nd, to, nk]); }
    }
  }
  if (goal === null) throw new Error('no way');
  const out = []; for (let s = goal; s !== key(a, 0); s = P.get(s)[0]) out.unshift(P.get(s).slice(1));
  return out;
}
// the capolinea on Viale del Fante: where the 619, which shares it, starts
const cap = N.fante.reduce((b, i) => dist(net.nodes[i], [-2062, -3946]) < dist(net.nodes[b], [-2062, -3946]) ? i : b);
function line(a, b, streets) {
  const pts = [net.nodes[a]], named = []; let len = 0, wrong = 0;
  for (const [u, e, w] of run(a, b, streets)) { pts.push(net.nodes[u]); len += e.l; if (w) wrong += e.l; const n = e.r.n || '(' + e.r.k + ')'; if (named[named.length - 1]?.[0] !== n) named.push([n, 0]); named[named.length - 1][1] += e.l; }
  console.log(Math.round(len), 'm,', Math.round(wrong), 'm against a one-way\n ', named.map(s => s[0] + ' ' + Math.round(s[1])).join(' > '));
  return pts.map(p => p.map(v => Math.round(v * 10) / 10));
}
const turn = meet('zappa', 'nicola');   // the capolinea di transito, where the two halves of the loop meet
const route = (to, from, a, b, streets) => ({ ref: '662', to, from, loop: false, pieces: [line(a, b, streets.split(' ')).flat()], stops: [] });
fs.writeFileSync(path.join(ROOT, 'assets/traffic/bus-extra.json'), JSON.stringify([
  route('SAN FILIPPO NERI', 'STADIO', cap, turn, 'fante cassara papa gasperi strasburgo lanza einaudi zappa'),
  route('STADIO', 'SAN FILIPPO NERI', turn, cap, 'nicola capparozzo bianchini einaudi lanza strasburgo gasperi papa croce sofia fante')]) + '\n');
