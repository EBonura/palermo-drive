// Goals: everything there is to do in the game, in ten categories, each goal paying euro the first time it is met (€10, €20 or €40). The Missioni screen (src/ui.js) shows them.
//
// Progress is read from what the other modules already save (missions and events, secrets, SUCA tags, tapes, stadium best, Garage). What nobody saved gets a counter here, fed by window events
// and by a look at the car once a second, and starts from zero. Saved in localStorage 'palermoDrive.goals.v1' = { v: 1, done: { goalId: time }, n: { counter: number }, s: { set: { key: 1 } },
// seen: { category: count } }; src/cloud-save.js carries it. The first time this runs, goals the save already meets are marked done and pay nothing.
//
// To add a goal, add ONE entry to GOALS:
//   id, cat, name [italiano, english], hint [italiano, english], prize, of (the target), now(ctx) -> how far
//   go: { missions: id => bool } ('Amunì': start one of those missions)  |  { at: [[lat, lon], ...] } ('Truova': the nearest of those places)  |  { garage: true }  |  absent
import { garage, VEHICLES, PARTS, defaultLivery } from './garage.js';
import { SECRETS } from './achievements.js';
import { MANCI_SITES, SANTUZZA, CARRO, CORNETTI } from './friend-places.js';
import { PUBS } from './pub-places.js';

const KEY = 'palermoDrive.goals.v1';
const S = 10, M = 20, L = 40;   // the three prizes

export const CATS = [
  { id: 'work', name: ['Travagghiu', 'Work'], img: 'work' },
  { id: 'malu', name: ['Maluchiffari', 'Mischief'], img: 'malu' },
  { id: 'food', name: ['Manciari e pub', 'Food and pubs'], img: 'food' },
  { id: 'race', name: ['Corse', 'Races'], img: 'race' },
  { id: 'coll', name: ['Collezioni', 'Collections'], img: 'coll' },
  { id: 'town', name: ['In giro', 'Out and about'], img: 'town' },
  { id: 'gar', name: ['Garage', 'Garage'], img: 'gar' },
  { id: 'radio', name: ['Radio', 'Radio'], img: 'radio' },
  { id: 'net', name: ['Cumpagnìa', 'Company'], img: 'net' },
  { id: 'sec', name: ['Segreti', 'Secrets'], img: '' },
];

const keys = (o, pre) => Object.keys(o || {}).filter(k => k.startsWith(pre)).length;
const done = (id) => c => (c.ev.done?.[id] ? 1 : 0);
const count = k => c => c.n[k] || 0;
const setSize = k => c => Object.keys(c.s[k] || {}).length;
const kind = k => ({ missions: id => id.startsWith(k + ':') });
const phone = ['Arriva con una telefonata.', 'It comes as a phone call.'];
const BARBERA = [[38.1528194, 13.3420112]];
const STREET_FOOD = ['stigghiola', 'pollanche', 'granita', 'cornetto'];

const g = (cat, id, it, en, hit, hen, prize, of, now, go) => ({ cat, id, name: [it, en], hint: [hit, hen], prize, of, now, go });

export const GOALS = [
  g('work', 'fares', 'Tassista', 'Cabbie', 'Porta 25 passeggeri.', 'Carry 25 passengers.', L, 25, c => c.ev.fares || 0, kind('fare')),
  g('work', 'urgent', 'Corse urgenti', 'Urgent runs', 'Finisci le 4 corse urgenti.', 'Finish the 4 urgent runs.', M, 4, c => keys(c.ev.done, 'urgent:'), kind('urgent')),
  g('work', 'delivery', 'Tutte le botteghe', 'Every shop', 'Consegna per tutte le 22 botteghe.', 'Deliver for all 22 shops.', L, 22, c => keys(c.ev.done, 'delivery:'), null),
  g('work', 'tour', 'Tour della Morte', 'Tour of Death', 'Dalla tabaccheria di Piazza Olivella.', 'From the tobacconist in Piazza Olivella.', M, 1, done('tour:morte'), kind('tour')),
  g('work', 'festino', 'U Festino', 'The Festino', 'La sera, con il carro in strada.', 'In the evening, when the float is out.', M, 1, done('festino:1'), null),
  g('work', 'hit', 'Lavoretto', 'A little job', ...phone, S, 1, done('hit:1'), null),
  g('work', 'quiet', 'Mutu e araciu', 'Quiet and slow', 'Di notte. Arriva con una telefonata.', 'At night. It comes as a phone call.', M, 1, done('quiet:1'), null),
  g('work', 'wanderer', 'Wanderer', 'Wanderer', ...phone, S, 1, done('wanderer:garraffello'), null),
  g('work', 'uni', 'Cinque lavori all’università', 'Five campus jobs', 'Chiamate da Viale delle Scienze.', 'Calls from Viale delle Scienze.', M, 5, c => c.ev.done?.['uni:1']?.n || 0, { at: [[38.1046, 13.3475]] }),
  g('work', 'money', 'Pìcciuli veri', 'Real money', 'Guadagna 500 € lavorando.', 'Earn €500 on the job.', L, 500, c => Math.floor(c.n.money || 0), kind('fare')),

  g('malu', 'rave', 'Le casse al rave', 'Speakers to the rave', 'Di notte, dall’ex Karcere.', 'At night, from the ex Karcere.', M, 1, done('rave:karcere'), kind('rave')),
  g('malu', 'horns', 'I cuainna', 'The horns', 'Sotto l’Arco di Cutò.', 'Under the Cutò arch.', S, 1, done('horns:cuto'), kind('horns')),
  g('malu', 'dump', 'Bellolampo', 'Bellolampo', 'Un salto in discarica.', 'A jump into the landfill.', M, 1, done('dump:bellolampo'), kind('dump')),
  g('malu', 'penna', 'Senza penna', 'No pen', 'Scappa dai Fratelli La Penna.', 'Get away from the La Penna brothers.', S, 1, c => Math.min(1, keys(c.ev.done, 'penna:')), kind('penna')),

  g('food', 'lost', 'Cibo ritrovato', 'Lost food', 'Ritrova il cibo di 21 posti.', 'Find the food of 21 places.', L, 21, c => Object.keys(c.ev.food || {}).length, kind('food')),
  g('food', 'pubs', 'Giro ri pub', 'Pub round', 'Fai la commissione di ogni pub.', 'Run every pub’s errand.', L, c => c.pubs, c => Object.keys(c.ev.pubs || {}).length, { missions: id => PUBS.some(p => id === 'pub:' + p.id) }),
  g('food', 'stops', 'Tutti i pezzi', 'Every counter', 'Fermati nei 6 Manci.', 'Stop at the 6 Manci shops.', M, MANCI_SITES.length, setSize('manci'), { at: MANCI_SITES.map(p => [p.lat, p.lon]) }),
  g('food', 'street', 'Manciate pi strata', 'Street food', 'Stigghiola, pollanche, granita, cornetto.', 'Stigghiola, corn, granita, cornetto.', M, 4, c => STREET_FOOD.filter(k => c.s.street?.[k]).length, { at: CORNETTI.map(p => [p.lat, p.lon]), night: true }),
  g('food', 'drink', 'A prima bevuta', 'First drink', 'Alla porta di un pub, di sera.', 'At a pub door, after dark.', S, 1, count('drinks'), { at: PUBS.map(p => [p.lat, p.lon]), night: true }),
  g('food', 'passout', 'T’addurmiscisti', 'Passed out', 'Sei bicchieri di fila.', 'Six drinks in a row.', S, 1, count('passout'), { at: PUBS.map(p => [p.lat, p.lon]), night: true }),

  g('race', 'regione', 'Regione', 'Regione', 'Arriva tra i primi tre.', 'Finish in the top three.', M, 1, c => (c.ev.races?.regione === 1 ? 1 : 0), { missions: id => id === 'race:regione' }),
  g('race', 'scienze', 'Scienze', 'Scienze', 'Arriva tra i primi tre.', 'Finish in the top three.', M, 1, c => (c.ev.races?.scienze === 1 ? 1 : 0), { missions: id => id === 'race:scienze' }),
  g('race', 'olimpo', 'Olimpo', 'Olimpo', 'Arriva tra i primi tre.', 'Finish in the top three.', M, 1, c => (c.ev.races?.olimpo === 1 ? 1 : 0), { missions: id => id === 'race:olimpo' }),
  g('race', 'corse', 'Corsa di notte', 'Night race', 'Col calesse, di notte.', 'With the sulky, at night.', M, 1, c => (c.ev.races?.corse === 1 ? 1 : 0), { missions: id => id === 'race:corse' }),
  g('race', 'pedalo', 'Pedalò', 'Pedalo', 'Vinci a Mondello, di giorno.', 'Win at Mondello, by day.', M, 1, c => (c.ev.races?.pedalo === 1 ? 1 : 0), { at: [[38.206214, 13.324552]], day: true }),

  g('coll', 'suca', '800A', '800A', 'Trova tutte le scritte.', 'Find every tag.', L, 800, c => c.suca, null),
  g('coll', 'tapes', 'Cassette', 'Tapes', 'Trova tutte le cassette.', 'Find every tape.', L, 31, c => c.tapes, null),

  g('town', 'goals', 'Bomber', 'Striker', 'Fai 10 gol al Barbera.', 'Score 10 goals at the Barbera.', M, 10, count('goals'), { at: BARBERA }),
  g('town', 'best', 'Serie al Barbera', 'Barbera streak', 'Fai 50 punti in una partita.', 'Score 50 points in one go.', M, 50, c => c.best, { at: BARBERA }),
  g('town', 'fly', 'Vulari', 'Take off', 'Servono le ali, dal Garage.', 'You need wings, from the Garage.', S, 1, count('fly'), { garage: true }),
  g('town', 'sea', 'Sul mare', 'On the water', 'Servono i galleggianti, dal Garage.', 'You need floats, from the Garage.', S, 1, count('sea'), { garage: true }),
  g('town', 'pray', 'Santuzza mia', 'A prayer', 'Fermati a pregare la Santuzza.', 'Stop and pray to the Santuzza.', S, 1, count('pray'), { at: [[SANTUZZA.lat, SANTUZZA.lon], [CARRO.lat, CARRO.lon]] }),
  g('town', 'escape', 'Seminati', 'Lost them', 'Fatti inseguire e scappa.', 'Get chased and get away.', S, 1, count('escape'), null),
  g('town', 'quartieri', 'Tutti i quartieri', 'Every quarter', 'Passa da ogni quartiere.', 'Drive through every quarter.', L, c => c.quartieri.length, setSize('q'), { quartiere: true }),
  g('town', 'miracle', 'U miràculu', 'The miracle', 'Vicino al carro del Festino.', 'Next to the Festino float.', M, 1, count('miracle'), null),

  g('gar', 'vehicles', 'Tutti i mezzi', 'Every ride', 'Accatta tutti i mezzi.', 'Own every vehicle.', L, VEHICLES.length, () => VEHICLES.filter(v => garage.ownsVehicle(v.id)).length, { garage: true }),
  g('gar', 'parts', 'Tutti i pezzi di ricambio', 'Every part', 'Accatta tutti i pezzi.', 'Own every part.', L, PARTS.filter(p => !p.power).reduce((s, p) => s + p.opts.length, 0), () => PARTS.filter(p => !p.power).reduce((s, p) => s + p.opts.filter(o => garage.ownsPart(p.id, o.id)).length, 0), { garage: true }),
  g('gar', 'driver', 'U tò autista', 'Your driver', 'Crea il tuo autista.', 'Make your own driver.', S, 1, c => c.driver, { garage: true }),
  g('gar', 'paint', 'Verniciata', 'A new coat', 'Cambia colore a un mezzo.', 'Repaint a vehicle.', S, 1, c => (VEHICLES.some(v => garage.liveryOf(v.id) !== defaultLivery(v.id)) ? 1 : count('paint')(c)), { garage: true }),

  g('radio', 'abbanniata', 'Radio Abbanniata', 'Radio Abbanniata', 'Ascoltala per un minuto.', 'Listen for a minute.', S, 60, count('r:abbanniata'), null),
  g('radio', 'lamiera', 'Radio Lamiera', 'Radio Lamiera', 'Ascoltala per un minuto.', 'Listen for a minute.', S, 60, count('r:lamiera'), null),
  g('radio', 'palifornia', 'Radio Palifornia', 'Radio Palifornia', 'Ascoltala per un minuto.', 'Listen for a minute.', S, 60, count('r:palifornia'), null),

  g('net', 'online', 'Cumpagnìa', 'Company', 'Gioca online.', 'Play online.', S, 1, count('online'), null),
  g('net', 'say', 'Abbannìa', 'Shout', 'Di’ una frase a chi è vicino.', 'Say a phrase to someone nearby.', S, 1, count('say'), null),
  g('net', 'offer', 'Offro io', 'My round', 'Offri da bere a un giocatore.', 'Offer a player a drink.', S, 1, count('offer'), null),
  g('net', 'follow', 'Appresso', 'Tagging along', 'Segui un giocatore.', 'Follow a player.', S, 1, count('follow'), null),

  ...SECRETS.map((s, i) => ({ cat: 'sec', id: 's:' + s.id, secret: true, name: s.title, note: s.note, prize: M, of: 1, now: c => (c.secrets[s.id] ? 1 : 0), go: null,
    hint: [['La notte porta consiglio, e un bicchiere.', 'Night brings advice, and a glass.'], ['Chi salta dal ponte giusto.', 'For whoever jumps off the right bridge.'], ['Il pallone non è solo di chi ha i piedi.', 'Football is not only for feet.'], ['Passa a testa alta, se ci passi.', 'Hold your head high, if you fit.']][i] || ['???', '???'] })),
];

const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (e) { return d; } };

export function createGoals({ game, car, proj, quartieri }) {
  const first = rd(KEY, null) === null;
  const st = { v: 1, done: {}, n: {}, s: {}, seen: {}, ...(rd(KEY, {}) || {}) };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage unavailable */ } };
  const lang = () => (document.documentElement.lang === 'en' ? 1 : 0);
  const Q = quartieri.map(([name, lat, lon]) => { const [x, z] = proj(lat, lon); return { name, lat, lon, x, z }; });

  const ctx = () => ({ ev: rd('palermoDrive.events.v1', {}), secrets: rd('palermoDrive.secrets.v1', {}), suca: (rd('palermoDrive.suca', []) || []).length || 0, tapes: (rd('palermoDrive.tapes.v1', []) || []).length || 0,
    best: +rd('palermoDrive.stadium.best.v1', 0) || 0, driver: rd('pd.driver', null) ? 1 : 0, n: st.n, s: st.s, pubs: PUBS.length, quartieri: Q });
  const target = (goal, c) => (typeof goal.of === 'function' ? goal.of(c) : goal.of);

  // the prize, one goal at a time, on the game's own line at the top of the screen (src/event-hud.js)
  const queue = []; let busy = false;
  function tell() {
    const goal = queue.shift(); if (!goal) { busy = false; return; }
    busy = true;
    if (game.state !== 'play') { queue.unshift(goal); setTimeout(tell, 1000); return; }
    dispatchEvent(new CustomEvent('pd-toast', { detail: { text: goal.back ? goal.name[lang()] : (lang() ? 'Goal: ' : 'Obiettivo: ') + goal.name[lang()], sub: '+ ' + goal.prize + ' €', ms: goal.back ? 5200 : 3200 } }));
    setTimeout(tell, 3800);
  }
  // seed: the first load of a save from before the goals. What that save already proves is done is paid there and then, all at once and with one
  // line instead of one per goal (the owner, 4 Dec 2026: pay the prize at first load). done[] is written in the same save, so it is paid once.
  function check(seed) {
    const c = ctx(); let changed = false, back = 0, backN = 0;
    for (const goal of GOALS) {
      if (st.done[goal.id] || goal.now(c) < target(goal, c)) continue;
      st.done[goal.id] = Date.now(); changed = true;
      if (seed) { back += goal.prize; backN++; continue; }
      garage.credit(goal.prize); queue.push(goal);
    }
    if (back > 0) { garage.credit(back); queue.push({ back: true, prize: back, name: [backN + ' obiettivi già fatti', backN + ' goals already done'] }); }
    if (changed) { if (seed) for (const k of CATS) st.seen[k.id] = GOALS.filter(x => x.cat === k.id && st.done[x.id]).length; save(); }
    if (!busy && queue.length) tell();
  }

  // ---- the counters nobody else keeps
  const bump = (k, by = 1) => { st.n[k] = (st.n[k] || 0) + by; save(); };
  const once = (k, by) => { if (!st.n[k]) bump(k, by); };
  const mark = (set, key) => { const o = st.s[set] || (st.s[set] = {}); if (!o[key]) { o[key] = 1; save(); } };
  const on = (ev, fn) => addEventListener(ev, e => { fn(e.detail || {}); setTimeout(check, 50); });
  on('pd-fare', d => { if (d.amount > 0) bump('money', d.amount); });
  on('pd-food', d => { if (d.kind === 'manci') mark('manci', d.id); else mark('street', d.kind); });
  on('pd-drink', () => bump('drinks'));
  on('pd-pass-out', () => once('passout'));
  on('pd-stadium-goal', () => bump('goals'));
  on('pd-blessed', () => once('pray'));
  on('pd-escaped', e => { if (e.detail?.chased) once('escape'); });   // heat that cooled with no patrol ever seeing you is not a chase
  on('pd-miracle', () => once('miracle'));
  on('pd-online', () => once('online'));
  on('pd-said', () => once('say'));
  on('pd-offered', () => once('offer'));
  on('pd-followed', () => once('follow'));
  for (const ev of ['pd-event-end', 'pd-secret', 'pd-horns', 'pd-landmark', 'pd-pub-stop']) on(ev, () => {});   // saved by others: look again a moment later
  let radioOn = '';
  addEventListener('pd-radio', e => { radioOn = e.detail && e.detail.mode === 'on' ? e.detail.station : ''; });

  // once a second while driving: what the car is doing, where it is, which station is on
  let tick = 0;
  setInterval(() => {
    if (game.state !== 'play' || document.hidden) return;
    if (car.flying && car.agl > 3) once('fly');
    if (car.wet > 0.5 && car.floats && !car.flying) once('sea');
    for (const q of Q) if ((q.x - car.x) ** 2 + (q.z - car.z) ** 2 < 250 * 250) mark('q', q.name);
    if (radioOn && (st.n['r:' + radioOn] || 0) < 60) { st.n['r:' + radioOn] = (st.n['r:' + radioOn] || 0) + 1; if (st.n['r:' + radioOn] % 10 === 0) save(); }
    if (++tick % 2 === 0) check();
  }, 1000);

  check(first); if (first) save();

  // ---- for the screen
  function list() {
    check();
    const c = ctx();
    return GOALS.map(goal => { const of = target(goal, c), isDone = !!st.done[goal.id]; return { ...goal, of, have: isDone ? of : Math.min(of, goal.now(c)), done: isDone }; });
  }
  function summary() { const all = list(); return { done: all.filter(x => x.done).length, total: all.length }; }
  // "Novu": a category with goals done since it was last opened
  const isNew = (cat, n) => n > (st.seen[cat] || 0);
  const see = (cat, n) => { if ((st.seen[cat] || 0) !== n) { st.seen[cat] = n; save(); } };
  // the places of a "Truova" goal in world coordinates, the nearest to the car first
  function places(goal) {
    const go = goal.go; if (!go) return [];
    const pts = go.quartiere ? Q.filter(q => !st.s.q?.[q.name]).map(q => [q.x, q.z]) : (go.at || []).map(([lat, lon]) => proj(lat, lon));
    return pts.sort((a, b) => Math.hypot(a[0] - car.x, a[1] - car.z) - Math.hypot(b[0] - car.x, b[1] - car.z));
  }
  return { list, summary, isNew, see, places, check, state: st };
}
