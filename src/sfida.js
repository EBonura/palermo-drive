// A Sfida on the street (design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r). Step 1 of the build: the rules (src/sfida-rules.js) played in one test ring, with a plain panel.
// Not reachable in normal play yet: only the test link ?sfida=picciottu (src/main.js) opens one. Step 2 adds the timed taps, the real panel and the camera work; step 3 the ring
// placement, the crowd and the slap-back hook with Living streets.
//   createSfida(env) -> { start(type, { x, z, a }), active(), camOn(), camera(cam, dt, chase), lean(), update(dt) }
//   env: { scene, camera, car, pedestrians, groundY, floorY (the walking surface: kerbs and raised beds included), shout, sfx, shake(k), swing(contact) -> bool (the player's own slap, src/slap.js via main.js), game }
// While one is open the player stands on their mark (main.js skips walkPhysics and the on-foot keys), the camera is ours, the street HUD steps aside (html.pd-sfida), and
// the opponent is a scripted person of the crowd (pedestrians.spawnScripted), so nothing new is drawn but the chalk ring and this module's DOM.
import * as THREE from 'three';
import { createSlap } from './slap.js';
import { T } from './lang.js';
import { createDuel, act, flee, intent, canUse, MOVES, TYPES, STYLE_NAME, SCIATU_MAX } from './sfida-rules.js';

const MARK = 2.2;        // metres from the ring's centre to each fighter's mark
const RING_R = 4.2;        // the chalk circle's radius
const CAM_BACK = 6, CAM_UP = 2.1, LOOK_UP = 0.95, GLIDE_IN = 1.5, GLIDE_OUT = 1.1;   // the side-on battle camera, metres and seconds
const DEBUG = location.search.includes('debug');
const HOLD_FLEE = 1;     // seconds Scappa must be held
const TICKS = 15;        // a Pacienza bar is drawn in ticks, like the Garage's stat bars
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nm = o => T(o.it, o.en);
const styleName = s => T(STYLE_NAME[s][0], STYLE_NAME[s][1]);

const CSS = `
html.pd-sfida #hud :is(.hz-top, .hz-map, .hz-social, .hz-bottom), html.pd-sfida .tc, html.pd-sfida .pd-act, html.pd-sfida #pd-wallet { display: none !important; }
.sf-root { position: fixed; inset: 0; pointer-events: none; z-index: 45; font-family: var(--pd-sans); color: #fff; -webkit-user-select: none; user-select: none; }
.sf-root[hidden] { display: none; }
.sf-plate { position: absolute; top: max(10px, env(safe-area-inset-top)); width: min(300px, 36vw); padding: 8px 10px 9px; background: rgba(11,7,9,.82); border-radius: 10px; }
.sf-plate.you { left: max(12px, env(safe-area-inset-left)); top: calc(max(10px, env(safe-area-inset-top)) + 54px); }   /* under the slim radio bar, which keeps the pause button */ .sf-plate.them { right: max(12px, env(safe-area-inset-right)); }
.sf-plate .row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.sf-plate b { font: 700 18px/1 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; }
.sf-plate small { font: 600 12px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; opacity: .75; white-space: nowrap; }
.sf-ticks { display: grid; grid-template-columns: repeat(${TICKS}, 1fr); gap: 2px; margin-top: 7px; }
.sf-ticks i { height: 8px; border-radius: 2px; background: rgba(255,255,255,.14); transition: background .25s; }
.sf-ticks i.on { background: var(--pd-pink); }
.sf-int { position: absolute; left: 0; top: 0; padding: 4px 9px 5px; background: rgba(255,255,255,.92); color: #120a0e; border: 2px solid rgba(18,10,14,.85); border-radius: 12px;
  font: 800 13px/1.15 system-ui, sans-serif; text-align: center; box-shadow: 2px 2px 0 rgba(232,85,154,.7); white-space: nowrap; transform: translate(-50%, -100%); }
.sf-int::after { content: ''; position: absolute; left: 50%; margin-left: -5px; bottom: -9px; border: 5px solid transparent; border-top: 8px solid rgba(18,10,14,.85); border-bottom: 0; }
.sf-int[hidden] { display: none; }
.sf-int em { font-style: normal; font-weight: 600; opacity: .7; margin-right: 4px; }
.sf-pop { position: absolute; left: 0; top: 0; font: 700 26px/1 var(--pd-cond); color: #fff; -webkit-text-stroke: 1px #120a0e; paint-order: stroke fill; transform: translate(-50%, -50%); white-space: nowrap; }
.sf-pop small { display: block; font-size: 15px; text-align: center; color: var(--pd-amber); }
.sf-panel { position: absolute; right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom)); display: flex; gap: 8px; align-items: flex-end; pointer-events: auto; }
.sf-moves { display: grid; grid-template-columns: repeat(2, minmax(120px, 15vw)); gap: 8px; }
.sf-card, .sf-flee, .sf-end button { font: inherit; color: #fff; text-align: left; background: rgba(11,7,9,.86); border: 1.5px solid rgba(255,255,255,.22); border-radius: 10px; padding: 8px 10px 9px; cursor: pointer; touch-action: manipulation; }
.sf-card b { display: block; font: 700 17px/1.05 var(--pd-cond); letter-spacing: .03em; text-transform: uppercase; }
.sf-card span { display: block; margin-top: 3px; font: 600 12px/1.1 var(--pd-cond); letter-spacing: .08em; text-transform: uppercase; opacity: .78; }
.sf-card:disabled { opacity: .38; cursor: default; }
.sf-card.focus:not(:disabled), .sf-card:not(:disabled):hover { border-color: var(--pd-pink); background: rgba(232,85,154,.32); }
.sf-flee { position: relative; overflow: hidden; align-self: stretch; display: flex; align-items: center; font: 700 14px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; }
.sf-flee i { position: absolute; left: 0; bottom: 0; height: 3px; width: 0; background: var(--pd-pink); }
.sf-panel.wait .sf-card { opacity: .38; pointer-events: none; }
.sf-breath { position: absolute; left: max(14px, env(safe-area-inset-left)); bottom: max(14px, env(safe-area-inset-bottom)); padding: 8px 10px; background: rgba(11,7,9,.7); border-radius: 10px; }
.sf-breath small { font: 600 12px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; opacity: .8; }
.sf-pips { display: flex; gap: 4px; margin-top: 6px; } .sf-pips i { width: 11px; height: 11px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.3); }
.sf-pips i.on { background: var(--pd-pink); border-color: var(--pd-pink); }
.sf-help { position: absolute; left: 50%; top: max(12px, env(safe-area-inset-top)); transform: translateX(-50%); font: 600 13px/1.2 var(--pd-cond); letter-spacing: .08em; text-transform: uppercase; text-shadow: 0 1px 4px #000; white-space: nowrap; }
.sf-end { position: absolute; left: 50%; top: 42%; transform: translate(-50%, -50%); min-width: min(360px, 80vw); padding: 18px 20px; background: rgba(11,7,9,.9); border-radius: 14px; text-align: center; pointer-events: auto; }
.sf-end h2 { margin: 0 0 6px; font: 400 44px/1 var(--pd-script); color: #fff; -webkit-text-stroke: 1px var(--pd-pink); paint-order: stroke fill; }
.sf-end p { margin: 0 0 14px; font: 600 15px/1.3 var(--pd-sans); opacity: .85; }
.sf-end div { display: flex; gap: 10px; justify-content: center; }
.sf-end button { font: 700 15px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; padding: 10px 16px; }
.sf-end button.focus, .sf-end button:hover { border-color: var(--pd-pink); background: rgba(232,85,154,.32); }
@media (max-height: 420px) { .sf-moves { grid-template-columns: repeat(2, minmax(104px, 17vw)); } .sf-card b { font-size: 15px; } .sf-plate b { font-size: 15px; } }
`;

export function createSfida({ scene, camera, car, pedestrians, groundY, floorY = groundY, shout, sfx, shake, swing, game }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.className = 'sf-root'; root.hidden = true; document.body.appendChild(root);
  const theirHand = createSlap({ scene, camera });

  // the chalk circle: one flat ring on the ground, made when a Sfida opens and thrown away when it closes
  let ring = null;
  function makeRing(x, z) {
    const g = new THREE.RingGeometry(RING_R - 0.09, RING_R + 0.09, 72); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xf4efe6, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.position.set(x, floorY(x, z) + 0.04, z); m.renderOrder = 1; scene.add(m); return m;
  }
  const dropRing = () => { if (!ring) return; scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); ring = null; };

  let S = null;   // the open Sfida, or null
  const timers = [];   // [{ t, fn }]: the show's steps, run by update() in game time
  const later = (t, fn) => timers.push({ t, fn });

  // ---------------------------------------------------------------- the DOM
  function build() {
    const t = TYPES[S.type];
    root.innerHTML = `
      <div class="sf-plate you"><div class="row"><b>${esc(T('Tu', 'You'))}</b><small data-n="you"></small></div><div class="sf-ticks" data-t="you">${'<i></i>'.repeat(TICKS)}</div></div>
      <div class="sf-plate them"><div class="row"><b>${esc(nm(t))}</b><small data-n="them"></small></div><div class="sf-ticks" data-t="them">${'<i></i>'.repeat(TICKS)}</div></div>
      <div class="sf-help"></div>
      <div class="sf-int" hidden></div>
      <div class="sf-breath"><small>${esc(T('Sciatu', 'Breath'))}</small><div class="sf-pips">${'<i></i>'.repeat(SCIATU_MAX)}</div></div>
      <div class="sf-panel wait"><div class="sf-moves">${S.duel.you.moves.map((id, i) => { const m = MOVES[id]; return `<button class="sf-card" type="button" data-i="${i}"><b>${esc(nm(m))}</b><span>${esc(styleName(m.style))} · ${m.cost ? esc(T('sciatu ', 'breath ')) + m.cost : esc(T('gratis', 'free'))}</span></button>`; }).join('')}</div>
        <button class="sf-flee" type="button">${esc(T('Scappa', 'Run'))}<i></i></button></div>`;
    S.el = {
      you: root.querySelector('[data-t=you]'), them: root.querySelector('[data-t=them]'), nYou: root.querySelector('[data-n=you]'), nThem: root.querySelector('[data-n=them]'),
      help: root.querySelector('.sf-help'), int: root.querySelector('.sf-int'), pips: root.querySelector('.sf-pips'), panel: root.querySelector('.sf-panel'),
      cards: [...root.querySelectorAll('.sf-card')], flee: root.querySelector('.sf-flee'), fleeBar: root.querySelector('.sf-flee i'),
    };
    S.el.cards.forEach((b, i) => {
      b.addEventListener('click', () => choose(i));
      b.addEventListener('pointerenter', () => { S && (S.focus = i, paintFocus()); });
    });
    const f = S.el.flee;
    f.addEventListener('pointerdown', e => { e.preventDefault(); S && (S.fleeHeld.pointer = true); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) f.addEventListener(ev, () => { if (S) S.fleeHeld.pointer = false; });
    f.addEventListener('contextmenu', e => e.preventDefault());
    S.shown = { you: S.duel.you.pac, them: S.duel.them.pac };
    paintBars(); paintPanel();
  }
  function paintBars() {
    if (!S?.el) return;
    for (const side of ['you', 'them']) {
      const f = S.duel[side], n = S.shown[side], on = Math.ceil(n / f.max * TICKS);
      [...S.el[side].children].forEach((i, k) => i.classList.toggle('on', k < on));
      S.el[side === 'you' ? 'nYou' : 'nThem'].textContent = `${T('Pacienza', 'Patience')} ${n} / ${f.max}`;
    }
  }
  function paintPanel() {
    if (!S?.el) return;
    const d = S.duel, mine = S.phase === 'choose';
    S.el.panel.classList.toggle('wait', !mine);
    S.el.cards.forEach((b, i) => { b.disabled = !canUse(d, d.you.moves[i]); });
    [...S.el.pips.children].forEach((i, k) => i.classList.toggle('on', k < d.you.sciatu));
    paintFocus();
    const it = !d.over && intent(d), mv = it && MOVES[it.move];
    S.el.int.hidden = !it || S.phase === 'enter';
    if (it) S.el.int.innerHTML = `<em>${esc(T('Appressu', 'Next'))}</em>${esc(nm(mv))} · ${esc(styleName(mv.style))} ${it.total}`;
    S.el.help.textContent = S.phase === 'choose' ? (S.duel.bis ? T('Bis! N’autra mossa', 'Bis! One more move') : T('Scegghi na mossa', 'Pick a move')) : '';
  }
  function paintFocus() { if (!S?.el) return; S.el.cards.forEach((b, i) => b.classList.toggle('focus', S.padSeen && i === S.focus)); }

  const _v = new THREE.Vector3();
  function toScreen(x, y, z) { _v.set(x, y, z).project(camera); return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight, ok: _v.z < 1 }; }
  // a number that rises from a head and fades
  const pops = [];
  function pop(x, y, z, text, sub) {
    const el = document.createElement('div'); el.className = 'sf-pop'; el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); root.appendChild(el);
    pops.push({ el, x, y, z, t: 0 });
  }
  function updatePops(dt) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i]; p.t += dt; const s = toScreen(p.x, p.y + p.t * 0.9, p.z);
      p.el.style.left = s.x + 'px'; p.el.style.top = s.y + 'px'; p.el.style.opacity = String(Math.max(0, 1 - Math.max(0, p.t - 0.6) / 0.5));
      if (p.t > 1.1) { p.el.remove(); pops.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- opening and closing
  function start(type, { x, z, a = 0 } = {}) {
    if (S || !TYPES[type]) return false;
    const t = TYPES[type], ux = Math.sin(a), uz = Math.cos(a);
    const you = { x: x - ux * MARK, z: z - uz * MARK }, them = { x: x + ux * MARK, z: z + uz * MARK };
    const id = pedestrians.spawnScripted(t.variants[(Math.random() * t.variants.length) | 0], x + ux * (MARK + 7), z + uz * (MARK + 7));
    if (id < 0) return false;
    S = { type, duel: createDuel(type, { youFirst: true }), id, c: pedestrians.puppet(id), cx: x, cz: z, a, you, them, phase: 'enter', t: 0, focus: 0, padSeen: false,
      fleeHeld: { pointer: false, key: false, pad: false }, fleeT: 0, lean: 0, flinch: 0, camFrom: null, cam: null, leaving: 0, pad: {} };
    car.x = you.x; car.z = you.z; car.vx = car.vz = car.vf = 0; car.th = Math.atan2(them.x - you.x, them.z - you.z);
    pedestrians.walkTo(id, them.x, them.z, 2.6);
    ring = makeRing(x, z);
    S.cam = battleCam(x, z, a);
    S.camFrom = { p: camera.position.clone(), q: camera.quaternion.clone() };
    document.documentElement.classList.add('pd-sfida');
    root.hidden = false; build();
    shout(them.x, floorY(them.x, them.z) + 1.9, them.z, T(t.hello[0], t.hello[1]));
    return true;
  }
  // the battle camera: side-on, on whichever side has more room (a ray from the ring to each candidate, against the city's solid meshes, once)
  function battleCam(x, z, a) {
    const nx = Math.cos(a), nz = -Math.sin(a), y0 = floorY(x, z), look = new THREE.Vector3(x, y0 + LOOK_UP, z);
    const ray = new THREE.Raycaster(), best = { d: -1, p: null };
    for (const side of [1, -1]) {
      const dir = new THREE.Vector3(nx * side * CAM_BACK, CAM_UP - LOOK_UP, nz * side * CAM_BACK), len = dir.length(); dir.normalize();
      ray.set(look, dir); ray.far = len;
      let free = len, hitName = '';
      try { for (const h of ray.intersectObjects(scene.children, true)) { const o = h.object; if (!o.visible || o === ring || o.material?.transparent || /crowd|shadow|sky/i.test(o.name || '')) continue; free = h.distance - 0.6; hitName = o.name || o.type; break; } } catch (e) { /* a mesh that cannot be ray-cast: take the full distance */ }
      if (DEBUG) console.log('[sfida] camera side', side, 'free', free.toFixed(1), 'of', len.toFixed(1), hitName);
      if (free > best.d) { best.d = free; best.p = look.clone().addScaledVector(dir, Math.max(3.5, free)); }
      if (free >= len) break;
    }
    return { p: best.p, look };
  }
  function close() {
    if (!S) return;
    const s = S; S = null; timers.length = 0;
    for (const p of pops) p.el.remove(); pops.length = 0;
    root.hidden = true; root.innerHTML = ''; theirHand.cancel();
    document.documentElement.classList.remove('pd-sfida');
    dropRing();
    leaving = { t: 0, p: camera.position.clone(), q: camera.quaternion.clone() };
    const c = s.c;
    if (c) { c.lift = 0; c.roll = 0; const ax = c.x - s.cx, az = c.z - s.cz, d = Math.hypot(ax, az) || 1; pedestrians.walkTo(s.id, c.x + ax / d * 25, c.z + az / d * 25, 1.3, () => pedestrians.remove(s.id)); }
    setTimeout(() => pedestrians.remove(s.id), 20000);
  }
  let leaving = null;   // the camera's glide back to the chase view after a Sfida

  // ---------------------------------------------------------------- the turns
  function choose(i) {
    if (!S || S.phase !== 'choose') return;
    const id = S.duel.you.moves[i]; if (!canUse(S.duel, id)) return;
    const ev = act(S.duel, 'you', id); if (!ev) return;
    S.phase = 'act'; paintPanel(); show(ev);
  }
  function theirTurn() {
    if (!S || S.duel.over || S.duel.turn !== 'them') return;
    S.phase = 'act'; paintPanel();
    const c = S.c; S.wind = 0.4;   // he leans back first
    later(0.45, () => { if (S) show(act(S.duel, 'them')); });
    void c;
  }
  // play one action: swings, numbers, then the next turn
  function show(ev) {
    if (!S || !ev) return;
    const mv = MOVES[ev.move], mine = ev.side === 'you', c = S.c;
    const head = mine ? { x: c.x, y: c.y + 1.6, z: c.z } : { x: car.x, y: floorY(car.x, car.z) + 1.6, z: car.z };
    let after = 0.9;
    const land = (k, last) => {
      if (!S) return;
      const n = ev.hits[k];
      if (mine) { S.shown.them = Math.max(S.duel.them.pac, S.shown.them - n); S.flinch = 0.35; } else { S.shown.you = Math.max(S.duel.you.pac, S.shown.you - n); S.lean = 0.45; shake(0.35); }
      const sub = !last ? '' : ev.m > 1 ? T('Forti!', 'Strong!') + (ev.bis ? ' · Bis' : '') : ev.m < 1 ? T('Picca effettu', 'Not much') : ev.drained ? T('−1 sciatu', '−1 breath') : '';
      pop(head.x, head.y, head.z, `−${n}`, sub);
      sfx(mv.kind === 'shout' ? 'boing' : 'slap', 0.8);
      paintBars();
    };
    const contact = k => () => { land(k, k === ev.hits.length - 1); return head; };
    if (mine) {
      if (mv.kind === 'trick') {   // a feint: a step aside, and he stumbles past
        S.dodge = 0.5; shout(car.x, floorY(car.x, car.z) + 1.9, car.z, T('Ccà sugnu!', 'Over here!'));
        later(0.45, () => { if (S) { S.stumble = 0.6; land(0, true); } }); after = 1.2;
      } else {
        ev.hits.forEach((_, k) => later(k * 0.45, () => { if (S && swing(contact(k))) sfx('swish', 0.8); else if (S) land(k, k === ev.hits.length - 1); }));
        after = 0.45 * (ev.hits.length - 1) + 0.95;
      }
    } else if (mv.kind === 'shout') {
      shout(c.x, c.y + 1.9, c.z, T('Ma cu ti cunusci?!', 'Who even are you?!'));
      later(0.35, () => land(0, true)); after = 1.1;
    } else {
      if (theirHand.start(contact(0))) sfx('swish', 0.8);
      after = 0.95;
    }
    later(after, () => next(ev));
  }
  function next(ev) {
    if (!S) return;
    S.shown.you = S.duel.you.pac; S.shown.them = S.duel.them.pac; paintBars();
    if (S.duel.over) return finish();
    if (S.duel.turn === 'you') { S.phase = 'choose'; paintPanel(); }
    else { S.phase = 'act'; paintPanel(); later(0.35, theirTurn); }
  }
  function finish() {
    const d = S.duel, t = TYPES[S.type], won = d.over === 'you', fled = d.over === 'fled', c = S.c;
    S.phase = 'end'; paintPanel(); S.el.int.hidden = true;
    const line = won ? t.lost : t.won;
    later(0.3, () => S && shout(c.x, c.y + 1.9, c.z, fled ? T('Scappa, scappa!', 'Off you run!') : T(line[0], line[1])));
    if (won) { S.c.roll = Math.PI * 0.08; }
    later(0.9, () => {
      if (!S) return;
      const el = document.createElement('div'); el.className = 'sf-end';
      el.innerHTML = `<h2>${esc(won ? T('Vincisti!', 'You won!') : fled ? T('Scappasti', 'You ran') : T('Persi', 'You lost'))}</h2>
        <p>${esc(won ? T('Ci finìu a pacienza e si nni iu.', 'He ran out of patience and walked off.') : fled ? T('A prossima vota.', 'Next time.') : T('Ti finìu a pacienza. Nun ti costa nenti.', 'You ran out of patience. It costs you nothing.'))}</p>
        <div><button type="button" data-do="again">${esc(T('N’autra vota', 'Again'))}</button><button type="button" data-do="out">${esc(T('Nesci', 'Leave'))}</button></div>`;
      root.appendChild(el); S.endEl = el; S.endFocus = 0; paintEnd();
      el.querySelector('[data-do=again]').addEventListener('click', again);
      el.querySelector('[data-do=out]').addEventListener('click', close);
    });
  }
  function paintEnd() { if (!S?.endEl) return; [...S.endEl.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('focus', S.padSeen && i === S.endFocus)); }
  function again() { if (!S) return; const { type, cx, cz, a } = S; const id = S.id; close(); leaving = null; pedestrians.remove(id); start(type, { x: cx, z: cz, a }); }

  // ---------------------------------------------------------------- input: keys and the pad (the touch screen uses the buttons themselves)
  addEventListener('keydown', e => {
    if (!S || game.state !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!/^(Escape|KeyP|Tab|F\d+)$/.test(e.code)) e.stopImmediatePropagation();   // nothing else of the street hears the keys (walk, jump, slap, call, the digits' teleports); the pause still does
    if (S.endEl) {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); (S.endFocus ? close : again)(); }
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { S.padSeen = true; S.endFocus ^= 1; paintEnd(); }
      return;
    }
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[e.code];
    if (n !== undefined && !e.repeat) { e.preventDefault(); choose(n); return; }
    if (e.code === 'KeyR') { S.fleeHeld.key = true; e.preventDefault(); return; }
    const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.code];
    if (mv) { e.preventDefault(); S.padSeen = true; S.focus = (S.focus + mv + 4) % 4; paintFocus(); return; }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); choose(S.focus); }
  }, true);
  addEventListener('keyup', e => { if (S && e.code === 'KeyR') S.fleeHeld.key = false; });
  function pollPad() {
    const gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected); if (!gp) return;
    const b = i => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4), ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const now = { a: b(0), bb: b(1), l: b(14) || ax < -0.5, r: b(15) || ax > 0.5, u: b(12) || ay < -0.5, d: b(13) || ay > 0.5 };
    const was = S.pad, edge = k => now[k] && !was[k]; S.pad = now;
    if (Object.values(now).some(Boolean)) S.padSeen = true;
    if (S.endEl) { if (edge('l') || edge('r')) { S.endFocus ^= 1; paintEnd(); } if (edge('a')) (S.endFocus ? close : again)(); return; }
    S.fleeHeld.pad = now.bb;
    const mv = edge('l') ? -1 : edge('r') ? 1 : edge('u') ? -2 : edge('d') ? 2 : 0;
    if (mv) { S.focus = (S.focus + mv + 4) % 4; paintFocus(); }
    if (edge('a')) choose(S.focus);
  }

  // ---------------------------------------------------------------- every frame
  function update(dt) {
    if (leaving) leaving.t += dt;
    if (!S) return;
    const paused = game.state !== 'play';
    root.hidden = paused;
    if (paused) return;
    S.t += dt;
    pollPad();
    for (let i = 0; i < timers.length; i++) { const k = timers[i]; k.t -= dt; if (k.t <= 0) { timers.splice(i--, 1); k.fn(); if (!S) return; } }
    const c = S.c, y = floorY(car.x, car.z);
    // the player holds the mark, facing him
    car.x = S.you.x; car.z = S.you.z; car.vx = car.vz = car.vf = 0;
    if (S.dodge > 0) { S.dodge -= dt; const k = Math.sin((1 - S.dodge / 0.5) * Math.PI); car.x += Math.cos(S.a) * 0.9 * k; car.z -= Math.sin(S.a) * 0.9 * k; }
    if (c) {
      car.th = Math.atan2(c.x - car.x, c.z - car.z);
      if (S.phase === 'enter') {
        if (Math.hypot(c.x - S.them.x, c.z - S.them.z) < 0.3 || S.t > 4) { c.x = S.them.x; c.z = S.them.z; c.state = 'stand'; if (S.t > GLIDE_IN) { S.phase = S.duel.turn === 'you' ? 'choose' : 'act'; paintPanel(); if (S.phase === 'act') later(0.3, theirTurn); } }
      } else { c.state = 'stand'; c.x = S.them.x; c.z = S.them.z; c.th = Math.atan2(car.x - c.x, car.z - c.z); }
      // his wind-up, a flinch when hit, a stumble past a feint, leaning back after losing
      let lift = 0, roll = S.phase === 'end' && S.duel.over === 'you' ? c.roll : 0;
      if (S.wind > 0) { S.wind -= dt; lift = 0.12 * Math.sin((1 - S.wind / 0.4) * Math.PI); }
      if (S.flinch > 0) { S.flinch -= dt; roll = 0.35 * Math.sin(S.flinch / 0.35 * Math.PI); lift = 0.18 * Math.sin(S.flinch / 0.35 * Math.PI); }
      if (S.stumble > 0) { S.stumble -= dt; const k = Math.sin((1 - S.stumble / 0.6) * Math.PI); c.x -= Math.sin(S.a) * 1.2 * k; c.z -= Math.cos(S.a) * 1.2 * k; roll = -0.5 * k; }
      c.lift = lift; c.roll = roll;
      theirHand.update(dt, c.x, c.y, c.z, c.th);
      // the balloon over his head
      if (!S.el.int.hidden) { const s = toScreen(c.x, c.y + 2.25, c.z); S.el.int.style.left = s.x + 'px'; S.el.int.style.top = s.y + 'px'; S.el.int.style.visibility = s.ok ? '' : 'hidden'; }
    }
    if (S.lean > 0) S.lean = Math.max(0, S.lean - dt);
    // Scappa: held for HOLD_FLEE
    const held = S.phase === 'choose' && (S.fleeHeld.pointer || S.fleeHeld.key || S.fleeHeld.pad);
    S.fleeT = held ? S.fleeT + dt : 0;
    S.el.fleeBar.style.width = Math.min(100, S.fleeT / HOLD_FLEE * 100) + '%';
    if (S.fleeT >= HOLD_FLEE) { S.fleeT = 0; if (flee(S.duel)) finish(); }
    updatePops(dt);
    void y;
  }

  // the camera: glide in from wherever it was, hold the side view, glide back out to the chase view (chase() places the camera where main.js would)
  const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
  function camera_(cam, dt, chase) {
    if (S) {
      _m.lookAt(S.cam.p, S.cam.look, _up); _q.setFromRotationMatrix(_m);
      const k = Math.min(1, S.t / GLIDE_IN), e = k * k * (3 - 2 * k);
      cam.position.lerpVectors(S.camFrom.p, S.cam.p, e); cam.quaternion.slerpQuaternions(S.camFrom.q, _q, e);
      return;
    }
    if (leaving) {
      chase(); _p.copy(cam.position); _q.copy(cam.quaternion);
      const k = Math.min(1, leaving.t / GLIDE_OUT), e = k * k * (3 - 2 * k);
      cam.position.lerpVectors(leaving.p, _p, e); cam.quaternion.slerpQuaternions(leaving.q, _q, e);
      if (k >= 1) leaving = null;
    }
  }

  return {
    start, close,
    active: () => !!S,
    debug: () => S && { phase: S.phase, t: +S.t.toFixed(2), c: S.c && [S.c.x, S.c.z, S.c.state], them: S.them, you: S.you, duel: S.duel },
    camOn: () => !!S || !!leaving,
    camera: camera_,
    lean: () => (S && S.lean > 0 ? Math.sin(S.lean / 0.45 * Math.PI) * 0.5 : 0),
    update,
  };
}
