// University jobs (a job module of the director, docs/missions-director.md): calls from the campus of Viale delle Scienze, most of them finished on foot (E gets out, Q gets back in).
// ONE card in the director's deck for all of them, so the campus does not crowd out the other job types; which of the five it is comes from a shuffled deck of its own.
// A job is a list of steps: a place, and what it takes there (drive: stop in the ring; foot: stand in the ring out of the vehicle). One clock for each step, started when the step starts;
// pay is final euro. Offered only within NEAR metres of the campus. Nothing is built or drawn but the missions' own beacon.
// The words are DRAFTS, not yet passed by the owner.
// setup(X): called once by src/jobs/jobs.js. Test link: ?call=uni, &uni=tesi|caffe|appello|parcheggio|pacco
const CAMPUS = [-1180, 1300], NEAR = 900, LEASH_R = 900, HOLD = 0.8, FOOT_R = 4.5, CAR_R = 9;
const FOOT_V = 2.6, CAR_V = 2.8, CAR_MIN = 180, SLACK = 35;   // m/s along the straight line for the clock: the campus one-ways make a drive much longer than that line
const COL = '#9fd36b', DONE_T = 4.2;
// places (game metres): doors and counters are 2.5 m outside the mapped footprints
const P = {
  bar: [-1274.6, 1410.6], copisteria: [-1278, 1351.5], lettere: [-1301.7, 1437.8], arch: [-1262, 1506], ing: [-1090.9, 1200.8], ing10: [-1333.2, 1310],
  ingresso: [-815, 1000], jet: [-1122, 1204],
};

export default function setup(X) {
  const { car, T, hud, eur, speed } = X;
  const slot = { id: 'uni:1', kind: 'uni', sub: 'uni', name: 'Università', x: 0, z: 0, dx: 0, dz: 1, w: 6, callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null,
    leash: () => ({ a: CAMPUS, b: [slot.ox, slot.oz], r: LEASH_R }), ox: CAMPUS[0], oz: CAMPUS[1] };
  const d = (at, label, en) => ({ at, foot: false, it: label, en });
  const f = (at, label, en) => ({ at, foot: true, it: label, en });
  // a point of the road net near a place a car is sent to
  const road = at => { const G = X.traffic && X.traffic.graph, n = G ? G.nearestNode(at[0], at[1], 60, true) : -1; return n >= 0 ? G.nodePos(n) : at; };
  const JOBS = {
    tesi: () => ({ who: 'Giulia', ped: 'nightboy', pay: 35, name: ['A tesi', 'The thesis'],
      line: ['Pìgghiami a tesi nnô copista e puàittala a Lettere. Chiùrinu!', 'Pick up my thesis at the copy shop and take it to the Letters building. They are closing!'],
      steps: [d(road(P.copisteria), 'Vai nnô copista', 'To the copy shop'), f(P.lettere, 'Scinni e puaittala a Lettere', 'Get out and take it to Letters')],
      win: ['Cunsignata. Cientu e lode!', 'Handed in. Top marks!'] }),
    caffe: () => ({ who: 'U prufissuri', ped: 'suit', pay: 40, name: ['U giru ri cafè', 'The coffee round'],
      line: ['Tri cafè dû bar, a piari. Si s’arrifrìddanu un ti pagu.', 'Three coffees from the bar, on foot. If they go cold I do not pay.'],
      steps: [f(P.bar, 'Scinni e pigghia i cafè ô bar', 'Get out and collect the coffees'), f(P.lettere, 'Primu cafè: Lettere', 'First coffee: Letters'), f(P.copisteria, 'Secunnu: u copista', 'Second: the copy shop'), f(P.arch, 'Uìttimu: Architettura', 'Last: Architecture')],
      win: ['Cavuri cavuri!', 'Still piping hot!'] }),
    appello: () => ({ who: 'Totò', ped: 'nightboy', pay: 30, name: ['L’appello', 'Roll call'],
      line: ['Stannu facennu l’appello a Ingegneria! Viènimi a pigghiari a l’ingresso.', 'They are calling the roll at Engineering! Pick me up at the gate.'],
      steps: [d(road(P.ingresso), 'Pigghia a Totò a l’ingresso', 'Pick Totò up at the gate'), d(road(P.ing), 'A Ingegneria, curri!', 'To Engineering, fast!')],
      win: ['«Presente!» Appena in tiempu.', '"Present!" Just in time.'] }),
    parcheggio: () => ({ who: 'Marta', ped: 'suit', pay: 30, name: ['U parcheggiu', 'Parking'],
      line: ['Aju lezione e un c’è un puostu. Lassa a màchina vicinu l’aerio e puàittami l’appunti rintra.', 'I have a lecture and nowhere to park. Leave the car by the aircraft and bring my notes in.'],
      steps: [d(road(P.jet), 'Posteggia vicinu l’aerio', 'Park by the aircraft'), f(P.ing, 'Scinni e curri in aula', 'Get out and run to class')],
      win: ['Appunti cunsignati.', 'Notes delivered.'] }),
    pacco: () => { const places = [[P.lettere, 'Lettere'], [P.ing10, 'Ingegneria, edificio 10'], [P.arch, 'Architettura'], [P.bar, 'ô bar']].sort(() => Math.random() - 0.5).slice(0, 3);
      return { who: 'A mamma', ped: 'suit', pay: 35, name: ['U paccu ri giù', 'The parcel from home'],
        line: ['Me figghiu un rispunni. Puàittaci stu paccu cû mangiari, ciaiccalo pâ facoltà.', 'My son does not answer. Take him this food parcel, look for him round the faculties.'],
        steps: places.map(([at, n], i) => f(at, (i ? 'Un c’è. Prova: ' : 'Ciaicca: ') + n, (i ? 'Not there. Try: ' : 'Look: ') + n)),
        win: ['Truvatu! Arancine e sasizza, è cuntientu.', 'Found him! Arancine and sausage, he is happy.'] }; },
  };
  let deck = [], force = X.params.get('uni'), pending = null, e = null;
  const hudO = { label: '', title: '', sub: '', time: '', low: false, frac: 0, target: { x: 0, z: 0 } };

  X.director.add('uni', () => {
    if (Math.hypot(car.x - CAMPUS[0], car.z - CAMPUS[1]) > NEAR) return null;
    if (!deck.length) deck = Object.keys(JOBS).sort(() => Math.random() - 0.5);
    const key = JOBS[force] ? force : deck.pop(), j = pending = JOBS[key]();
    slot.x = car.x; slot.z = car.z; slot.name = j.name[0];
    return { slot, instant: true, ped: j.ped, col: COL, tag: T('Università', 'University'), pay: j.pay, who: j.who, line: T(...j.line), note: T('a piari', 'on foot'), where: 'Viale delle Scienze', drop: () => { pending = null; } };
  });

  if (X.params.has('debug')) window.__uniStep = () => e && { i: e.i, at: e.job.steps[e.i < e.job.steps.length ? e.i : e.job.steps.length - 1].at, foot: e.job.steps[Math.min(e.i, e.job.steps.length - 1)].foot, done: e.done, ok: e.ok, limit: e.limit, left: e.left };   // for the tests
  // a step starts: the beacon, the route (driving only), the clock
  function begin() {
    const s = e.job.steps[e.i], dist = Math.hypot(car.x - s.at[0], car.z - s.at[1]);
    e.limit = Math.ceil(s.foot ? SLACK + dist / FOOT_V : Math.max(CAR_MIN, SLACK + dist / CAR_V)); e.left = e.limit; e.still = 0; e.shown = '';
    X.destBeacon.set(s.at[0], s.at[1]); X.destBeacon.show(true);
    if (s.foot) X.guide.off(); else X.guide.to(s.at[0], s.at[1]);
    hudO.target.x = s.at[0]; hudO.target.z = s.at[1];
    hud.toast(T(s.it, s.en), s.foot ? T('A piari', 'On foot') : '');
  }
  const finish = ok => {
    e.done = ok ? DONE_T : 3.4; e.ok = ok; X.setPhase('done'); X.destBeacon.show(false); X.guide.off(); X.aim(0, 0, false);
    if (ok) {
      X.addFare(e.job.pay);
      hud.result(`<h3>${T(...e.job.win)}</h3><div class="row tot"><span>${T('Pìcciuli', 'Pay')}</span><span>${eur(e.job.pay)}</span></div>`, DONE_T);
      hud.burst();
    } else hud.result(`<h3>${T('Truappu taiddu', 'Too late')}</h3>`, 3.4);
  };

  X.kinds.uni = {
    start(s) {
      const job = pending; pending = null; if (!job) { X.endEvent(false); return; }
      s.ox = car.x; s.oz = car.z;
      e = { job, i: 0, done: 0 };
      X.setPhase('run'); begin();
    },
    update(dt) {
      if (!e) return;
      if (e.done > 0) { if ((e.done -= dt) <= 0) { const ok = e.ok; e = null; X.endEvent(ok); } return; }
      const s = e.job.steps[e.i], dist = Math.hypot(car.x - s.at[0], car.z - s.at[1]);
      const there = s.foot ? !!car.onFoot && dist < FOOT_R : !car.onFoot && dist < CAR_R && speed() < 1.2;
      e.still = there ? e.still + dt : 0;
      e.left -= dt;
      X.aim(s.at[0], s.at[1], true);
      if (e.still >= HOLD) { if (++e.i >= e.job.steps.length) finish(true); else begin(); return; }
      if (e.left <= 0) { finish(false); return; }
      const secs = Math.ceil(e.left), m = Math.round(dist / 5) * 5, wrong = s.foot !== !!car.onFoot, key = secs + ':' + m + ':' + wrong;
      if (key !== e.shown) {
        e.shown = key;
        hudO.label = T(...e.job.name); hudO.title = T(s.it, s.en);
        hudO.sub = `${m} m  ·  ${eur(e.job.pay)}` + (wrong ? '  ·  ' + (s.foot ? T('scinni', 'get out') : T('acchiana', 'get in')) : '');
        hudO.time = secs + ' s'; hudO.low = secs <= 10; hudO.frac = e.left / e.limit;
      }
      hud.set(hudO);
    },
    stop() { e = null; },
  };
}
