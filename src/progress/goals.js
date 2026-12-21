// Goals: everything there is to do in the game, in ten categories, each goal paying euro the first time it is met: about €5 a minute of the effort it takes beyond what its missions pay, at least €5, the big collections capped at €300 (the owner, 5 December 2026; it was €10, €20 or €40 for every goal). The Missioni screen (src/ui/ui.js) shows them.
//
// Progress is read from what the other modules already save (missions and events, secrets, SUCA tags, tapes, stadium best, Garage). What nobody saved gets a counter here, fed by window events
// and by a look at the car once a second, and starts from zero. Saved in localStorage 'palermoDrive.goals.v1' = { v: 1, done: { goalId: time }, n: { counter: number }, s: { set: { key: 1 } },
// seen: { category: count } }; src/services/cloud-save.js carries it. The first time this runs, goals the save already meets are paid once as a group.
//
// To add a goal, add ONE entry to GOALS:
//   id, cat, name [italiano, english], hint [italiano, english], prize, of (the target), now(ctx) -> how far
//   go: { missions: id => bool } ('Amunì': start one of those missions)  |  { at: [[lat, lon], ...] } ('Truova': the nearest of those places)  |  { garage: true }  |  absent
import { eventKey } from './mission-progress.js';
import { partTarget, ownedParts, ownedVehicles } from './garage-parts.js';
import { garage, VEHICLES, defaultLivery } from '../garage/garage.js';
import { URGENT, DELIVERY_SHOPS, HUNT_PLACES, PENNA } from '../events/event-places.js';
import { SECRETS } from './achievements.js';
import { MANCI_SITES, SANTUZZA, CARRO, CORNETTI } from '../events/friend-places.js';
import { PUBS } from '../streetlife/pub-places.js';

const KEY = 'palermoDrive.goals.v1';
const M = 20;   // the secrets' prize (every other goal names its own, see the header)

export const CATS = [
  { id: 'work', name: ['Travagghiu', 'Work'], img: 'work' },
  { id: 'malu', name: ['Maluchiffari', 'Mischief'], img: 'malu' },
  { id: 'food', name: ['Manciari e pub', 'Food and pubs'], img: 'food' },
  { id: 'race', name: ['Cuoisi', 'Races'], img: 'race' },
  { id: 'coll', name: ['Collezioni', 'Collections'], img: 'coll' },
  { id: 'town', name: ['Firriannu', 'Out and about'], img: 'town' },
  { id: 'gar', name: ['Garage', 'Garage'], img: 'gar' },
  { id: 'radio', name: ['Radio', 'Radio'], img: 'radio' },
  { id: 'net', name: ['Cumpagnìa', 'Company'], img: 'net' },
  { id: 'sec', name: ['Segreti', 'Secrets'], img: '' },
];

const completed = (ids, saved) => ids.reduce((n, id) => n + (saved?.[id] ? 1 : 0), 0);
const urgentIds = URGENT.map(u => 'urgent:' + u.id);
const deliveries = DELIVERY_SHOPS.map(id => 'delivery:' + id);
const hunts = [...HUNT_PLACES];
const pubIds = PUBS.map(p => 'pub:' + p.id);
const errands = PUBS.filter(p => p.errand?.window).map(p => 'pub:' + p.id);
const counters = MANCI_SITES.map(s => 'manci:' + s.id);
const podium = id => c => (c.ev.races?.[id] === 1 || c.ev.podiums?.[id] ? 1 : 0);
const done = (id) => c => (c.ev.done?.[id] ? 1 : 0);
const count = k => c => c.n[k] || 0;
const setSize = k => c => Object.keys(c.s[k] || {}).length;
const kind = k => ({ missions: id => id.startsWith(k + ':') });
const phone = ['Arriva cu na telefonata.', 'It comes as a phone call.'];
const BARBERA = [[38.1528194, 13.3420112]];
const STREET_FOOD = ['stigghiola', 'pollanche', 'granita', 'cornetto'];

const g = (cat, id, it, en, hit, hen, prize, of, now, go) => ({ cat, id, name: [it, en], hint: [hit, hen], prize, of, now, go });

export const GOALS = [
  g('work', 'fares', 'Tassista', 'Cabbie', 'Puaitta 25 cristiani.', 'Carry 25 passengers.', 150, 25, c => c.ev.fares || 0, kind('fare')),
  g('work', 'urgent', 'Cuoisi ri prescia', 'Urgent runs', 'Finisci tutti i cuoisi ri prescia.', 'Finish every urgent run.', 75, urgentIds.length, c => completed(urgentIds, c.ev.done), kind('urgent')),
  g('work', 'delivery', 'Tutti i putìi', 'Every shop', 'Puaitta a roba ppì tutti i putìi.', 'Deliver for every shop.', 150, deliveries.length, c => completed(deliveries, c.ev.done), null),
  g('work', 'tour', 'Tour râ Morti', 'Tour of Death', 'Rû tabacchinu ri Piazza Olivella.', 'From the tobacconist in Piazza Olivella.', 20, 1, done('tour:morte'), kind('tour')),
  g('work', 'sciarpi', 'Sciaippi rosanero', 'Rosanero scarves', 'Rû Barbera, â Curva Nord.', 'From the Barbera, by the Curva Nord.', 20, 1, done('sciarpi:curva'), kind('sciarpi')),   // DRAFT hint
  g('work', 'festino', 'U Fistinu', 'The Festino', 'A sira, cû carru nta strata.', 'In the evening, when the float is out.', 20, 1, done('festino:1'), null),
  g('work', 'hit', 'Travagghieḍḍu', 'A little job', ...phone, 5, 1, done('hit:1'), null),
  g('work', 'quiet', 'Mutu e araciu', 'Quiet and slow', 'Ri notti. Arriva cu na telefonata.', 'At night. It comes as a phone call.', 15, 1, done('quiet:1'), null),
  g('work', 'wanderer', 'Wanderer', 'Wanderer', ...phone, 40, 1, done('wanderer:garraffello'), null),
  g('work', 'uni', 'Cincu travagghi a l’università', 'Five campus jobs', 'Ti chiàmanu ri Viale delle Scienze.', 'Calls from Viale delle Scienze.', 40, 5, c => c.ev.done?.['uni:1']?.n || 0, { at: [[38.1046, 13.3475]] }),
  g('work', 'money', 'Pìcciuli viari', 'Real money', 'Guadagna 500 € travagghiannu.', 'Earn €500 on the job.', 50, 500, c => Math.floor(c.n.money || 0), kind('fare')),

  g('malu', 'rave', 'I cassi ô rave', 'Speakers to the rave', 'Ri notti, ri l’ex Karcere.', 'At night, from the ex Karcere.', 40, 1, done('rave:karcere'), kind('rave')),
  g('malu', 'horns', 'I cuainna', 'The horns', 'Sutta l’Arcu ri Cutò.', 'Under the Cutò arch.', 10, 1, done('horns:cuto'), kind('horns')),
  g('malu', 'dump', 'Bellolampo', 'Bellolampo', 'Un sautu â discarica.', 'A jump into the landfill.', 10, 1, done('dump:bellolampo'), kind('dump')),
  // Senzu cìvicu and the fermo (src/jobs/job-civic.js, src/sciarra/sfida.js), the steamed-up cars (src/jobs/job-foot.js): DRAFT words for the owner
  g('malu', 'civ-munnizza', 'Munnizza ô mittenti', 'Return to sender', 'Unu ca jetta a munnizza pâ strata.', 'Someone throwing rubbish in the street.', 5, 1, count('civ:munnizza'), null),
  g('malu', 'civ-tripla', 'Tripla fila', 'Triple parking', 'Na màchina ferma ammenzu â strata.', 'A car stopped in the middle of the road.', 5, 1, count('civ:tripla'), null),
  g('malu', 'civ-monopattino', 'Fermata obbligatoria', 'Compulsory stop', 'Un monopattinu supra u marciapieri.', 'A scooter on the pavement.', 5, 1, count('civ:monopattino'), null),
  g('malu', 'civ-10', 'Senzu cìvicu', 'Civic duty', 'Metti a postu 10 maleducati.', 'Put 10 rude people right.', 40, 10, count('civic'), null),
  g('malu', 'civ-quaittiari', 'Senzu cìvicu ovunqui', 'Civic duty everywhere', 'Nta cincu quaittiari riversi.', 'In five different quarters.', 50, 5, setSize('civq'), null),
  g('malu', 'gang', 'U quaittiari ti rispetta', 'The quarter respects you', 'Ti fannu u fiaimmu e a Sciarra a vinci tu.', 'They stop you and you win the Sciarra.', 15, 1, count('beaten'), null),
  g('malu', 'knock', 'U guastafesti', 'The spoilsport', 'Ri notti, supra u Munti Pillirinu.', 'At night, up on Monte Pellegrino.', 30, 5, count('knock'), { at: [[38.157, 13.352]], night: true }),
  g('malu', 'penna', 'Sienza penna', 'No pen', 'Scappa ri Fratelli La Penna.', 'Get away from the La Penna brothers.', 10, 1, done('penna:' + PENNA.id), kind('penna')),

  g('food', 'lost', 'Manciari truvatu', 'Lost food', 'Truova u manciari ri tutti i puasti.', 'Find the food at every location.', 150, hunts.length, c => completed(hunts, c.ev.food), kind('food')),
  g('food', 'pubs', 'Giru ri pub', 'Pub round', 'Fai a commissioni ri ogni pub.', 'Run every pub’s errand.', 120, errands.length, c => completed(errands, c.ev.pubs), { missions: id => errands.includes(id) }),
  g('food', 'stops', 'Tutti i pezzi', 'Every counter', 'Fèrmati nta tutti i Manci.', 'Stop at every Manci shop.', 30, counters.length, c => completed(counters, c.s.manci), { at: MANCI_SITES.map(p => [p.lat, p.lon]) }),
  g('food', 'street', 'Manciate ppì strata', 'Street food', 'Stigghiola, pollanche, granita, cornetto.', 'Stigghiola, corn, granita, cornetto.', 25, STREET_FOOD.length, c => completed(STREET_FOOD, c.s.street), { at: CORNETTI.map(p => [p.lat, p.lon]), night: true }),
  g('food', 'drink', 'A prima bevuta', 'First drink', 'Â puaitta ri un pub, ri sira.', 'At a pub door, after dark.', 5, 1, count('drinks'), { at: PUBS.map(p => [p.lat, p.lon]), night: true }),
  g('food', 'pubfoot', 'Giru ri pub a piari', 'Pub crawl on foot', 'Na birra a piari nta ogni pub.', 'A pint on foot at every pub.', 60, pubIds.length, c => completed(pubIds, c.s.pubfoot), { at: PUBS.map(p => [p.lat, p.lon]), night: true }),
  g('food', 'passout', 'T’addurmiscisti', 'Passed out', 'Sei bicchieri unu appriessu a l’avutru.', 'Six drinks in a row.', 10, 1, count('passout'), { at: PUBS.map(p => [p.lat, p.lon]), night: true }),

  g('race', 'regione', 'Regione', 'Regione', 'Arriva nta primi tri.', 'Finish in the top three.', 20, 1, podium('regione'), { missions: id => id === 'race:regione' }),
  g('race', 'scienze', 'Scienze', 'Scienze', 'Arriva nta primi tri.', 'Finish in the top three.', 20, 1, podium('scienze'), { missions: id => id === 'race:scienze' }),
  g('race', 'olimpo', 'Olimpo', 'Olimpo', 'Arriva nta primi tri.', 'Finish in the top three.', 30, 1, podium('olimpo'), { missions: id => id === 'race:olimpo' }),
  g('race', 'corse', 'Cuoissa ri notti', 'Night race', 'Cû calessi, ri notti.', 'With the sulky, at night.', 20, 1, c => (c.ev.races?.corse === 1 ? 1 : 0), { missions: id => id === 'race:corse' }),
  g('race', 'pedalo', 'Pedalò', 'Pedalo', 'Vinci a Mondello, ri jornu.', 'Win at Mondello, by day.', 20, 1, c => (c.ev.races?.pedalo === 1 ? 1 : 0), { at: [[38.206214, 13.324552]], day: true }),

  g('coll', 'suca', '800A', '800A', 'Truova tutti i scritti.', 'Find every tag.', 300, c => c.suca.total, c => c.suca.found, null),
  g('coll', 'tapes', 'Cassetti', 'Tapes', 'Truova tutti i cassetti.', 'Find every tape.', 200, c => c.tapes.total, c => c.tapes.found, null),

  g('town', 'goals', 'Bomber', 'Striker', 'Fai 10 gol ô Barbera.', 'Score 10 goals at the Barbera.', 20, 10, count('goals'), { at: BARBERA }),
  g('town', 'footgoals', 'Bomber a piari', 'Striker on foot', 'Fai 5 gol a piari ô Barbera.', 'Score 5 goals on foot at the Barbera.', 20, 5, count('footgoals'), { at: BARBERA }),
  g('town', 'best', 'Serie ô Barbera', 'Barbera streak', 'Fai 50 punti nta na paittita.', 'Score 50 points in one go.', 30, 50, c => c.best, { at: BARBERA }),
  g('town', 'fly', 'Vulari', 'Take off', 'Ci vonnu i ali, rû Garage.', 'You need wings, from the Garage.', 10, 1, count('fly'), { garage: true }),
  g('town', 'sea', 'Supra u mari', 'On the water', 'Ci vonnu i galleggianti, rû Garage.', 'You need floats, from the Garage.', 10, 1, count('sea'), { garage: true }),
  g('town', 'pray', 'Santuzza mia', 'A prayer', 'Fèrmati a prigari a Santuzza.', 'Stop and pray to the Santuzza.', 5, 1, count('pray'), { at: [[SANTUZZA.lat, SANTUZZA.lon], [CARRO.lat, CARRO.lon]] }),
  g('town', 'escape', 'Siminati', 'Lost them', 'Fatti assicutari e scappa.', 'Get chased and get away.', 10, 1, count('escape'), null),
  g('town', 'quartieri', 'Tutti i quaittiari', 'Every quarter', 'Passa ri ogni quaittiari.', 'Drive through every quarter.', 150, c => c.quartieri.length, c => c.quartieri.filter(q => c.s.q?.[q.name]).length, { quartiere: true }),
  g('town', 'miracle', 'U miràculu', 'The miracle', 'Vicinu ô carru rû Fistinu.', 'Next to the Festino float.', 15, 1, count('miracle'), null),

  g('gar', 'vehicles', 'Tutti i mezzi', 'Every ride', 'Accatta tutti i mezzi.', 'Own every vehicle.', 100, VEHICLES.length, () => ownedVehicles(garage), { garage: true }),
  g('gar', 'parts', 'Tutti i pezzi ri ricambiu', 'Every part', 'Accatta tutti i pezzi.', 'Own every part.', 150, partTarget, () => ownedParts(garage), { garage: true }),
  g('gar', 'driver', 'U tò autista', 'Your driver', 'Fatti u tò autista.', 'Make your own driver.', 5, 1, c => c.driver, { garage: true }),
  g('gar', 'paint', 'Na manu ri vernici', 'A new coat', 'Cancia culuri a un mezzu.', 'Repaint a vehicle.', 5, 1, c => (VEHICLES.some(v => garage.liveryOf(v.id) !== defaultLivery(v.id)) ? 1 : count('paint')(c)), { garage: true }),

  g('radio', 'abbanniata', 'Radio Abbanniata', 'Radio Abbanniata', 'Sèntila ppì un minutu.', 'Listen for a minute.', 5, 60, count('r:abbanniata'), null),
  g('radio', 'lamiera', 'Radio Lamiera', 'Radio Lamiera', 'Sèntila ppì un minutu.', 'Listen for a minute.', 5, 60, count('r:lamiera'), null),
  g('radio', 'palifornia', 'Radio Palifornia', 'Radio Palifornia', 'Sèntila ppì un minutu.', 'Listen for a minute.', 5, 60, count('r:palifornia'), null),

  g('net', 'online', 'Cumpagnìa', 'Company', 'Ghiuoca online.', 'Play online.', 5, 1, count('online'), null),
  g('net', 'say', 'Abbannìa', 'Shout', 'Rici na cosa a cu è vicinu.', 'Say a phrase to someone nearby.', 5, 1, count('say'), null),
  g('net', 'offer', 'Offru iu', 'My round', 'Offri ri vìviri a unu ca ghiuoca.', 'Offer a player a drink.', 5, 1, count('offer'), null),
  g('net', 'follow', 'Appriessu', 'Tagging along', 'Vai appriessu a unu ca ghiuoca.', 'Follow a player.', 5, 1, count('follow'), null),

  ...SECRETS.map((s, i) => ({ cat: 'sec', id: 's:' + s.id, secret: true, name: s.title, note: s.note, prize: M, of: 1, now: c => (c.secrets[s.id] ? 1 : 0), go: null,
    hint: [['A notti puaitta cunsigghiu, e un bicchieri.', 'Night brings advice, and a glass.'], ['Cu sauta rû ponti giustu.', 'For whoever jumps off the right bridge.'], ['U palluni unn’è sulu ri cu avi i pieri.', 'Football is not only for feet.'], ['Passa a testa avuta, si ci passi.', 'Hold your head high, if you fit.']][i] || ['???', '???'] })),
];

const rd = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v ?? d; } catch (e) { return d; } };

export function createGoals({ game, car, proj, quartieri, suca, tapes }) {
  const first = rd(KEY, null) === null;
  const st = { v: 1, done: {}, n: {}, s: {}, seen: {}, ...(rd(KEY, {}) || {}) };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage unavailable */ } };
  const lang = () => (document.documentElement.lang === 'en' ? 1 : 0);
  const Q = quartieri.map(([name, lat, lon]) => { const [x, z] = proj(lat, lon); return { name, lat, lon, x, z }; });

  const ctx = () => ({ ev: rd(eventKey, {}), secrets: rd('palermoDrive.secrets.v1', {}), suca: suca.progress(), tapes: tapes.progress(),
    best: +rd('palermoDrive.stadium.best.v1', 0) || 0, driver: rd('pd.driver', null) ? 1 : 0, n: st.n, s: st.s, quartieri: Q });
  const target = (goal, c) => (typeof goal.of === 'function' ? goal.of(c) : goal.of);

  // the prize, one goal at a time, on the game's own line at the top of the screen (src/events/event-hud.js)
  const queue = []; let busy = false;
  function tell() {
    const goal = queue.shift(); if (!goal) { busy = false; return; }
    busy = true;
    if (game.state !== 'play') { queue.unshift(goal); setTimeout(tell, 1000); return; }
    dispatchEvent(new CustomEvent('pd-toast', { detail: { text: goal.back ? goal.name[lang()] : (lang() ? 'Goal: ' : 'Fattu: ') + goal.name[lang()], sub: '+ ' + goal.prize + ' €', ms: goal.back ? 5200 : 3200 } }));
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
    if (back > 0) { garage.credit(back); queue.push({ back: true, prize: back, name: [backN + ' cosi già fatti', backN + ' goals already done'] }); }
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
  on('pd-drink', d => { bump('drinks'); if (d.foot && d.id && d.id.startsWith('pub:')) mark('pubfoot', d.id); });
  on('pd-pass-out', () => once('passout'));
  on('pd-stadium-goal', d => { bump('goals'); if (d.foot) bump('footgoals'); });
  on('pd-civic', d => { bump('civic'); bump('civ:' + d.type); if (d.area) mark('civq', d.area); });
  on('pd-fermo-won', () => bump('beaten'));   // a Sciarra that began as a fermo, won (src/sciarra/sfida.js)
  on('pd-pellegrino-knock', () => bump('knock'));
  on('pd-blessed', () => once('pray'));
  on('pd-escaped', d => { if (d.chased) once('escape'); });   // heat that cooled with no patrol ever seeing you is not a chase
  on('pd-miracle', () => once('miracle'));
  on('pd-online', () => once('online'));
  on('pd-said', () => once('say'));
  on('pd-offered', () => once('offer'));
  on('pd-followed', () => once('follow'));
  for (const ev of ['pd-event-end', 'pd-secret', 'pd-horns', 'pd-landmark', 'pd-pub-stop']) on(ev, () => {});   // saved by others: look again a moment later
  let radioOn = '';
  addEventListener('pd-radio', e => { radioOn = e.detail?.mode === 'on' && !e.detail.isTape && !e.detail.loading ? e.detail.station : ''; });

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
