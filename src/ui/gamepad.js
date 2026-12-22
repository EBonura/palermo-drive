import { readPad } from './read-pad.js';
import { menuPad } from './menu-feedback.js';
// A game controller, everywhere: driving, the menus, the map picker, the Garage, the list of players and the talk wheel (Gamepad API, standard mapping).
//   setupGamepad({ game })   called once, after setupUI (src/main.js)
// The pad does not have a second set of controls: it presses the keys of the keyboard (a KeyboardEvent on the window), so that every screen that
// answers a key answers the pad too, and a new key later reaches the pad for free. The left stick feeds physics directly so a small correction stays small. Held keys (gas, handbrake, horn, nitro, fly) are held as
// long as the button is. The few screens that are not driven by keys (the list of players, the talk wheel, the name card) get a small mover here.
//
// Driving                          Menus and screens                    Talk wheel / list / cards
//   left stick, steer               stick or d-pad  move                 stick or d-pad  choose (wheel), move (list, card)
//   RT gas        LT brake, reverse A  confirm      B  back              A confirm, B back
//   A nitro       and handbrake     Start  close the menu                offer card: A accept, B refuse
//   B horn        Y camera          Y  map or list (the picker)          X / D-pad down accept / refuse a call or a tape          arrival card: A yes, B no
//   In flight: LB climb, LT descend, B air brake (takes priority over a drink invitation).
//   On foot: LS walk, RS look, RT run, A jump, LB steal, RB get in, B call ride.
//   X answers or joins. LT is the only slap button, including inside the join ring.
//   LB fly, RB exit   Select big map    X  events on the map
//                                   LB RB  the menu's tabs (everywhere)   LT RT  the screen's own tabs (on the map the triggers zoom)
//   X doors (kept down: bonnet)      right stick: up lights, left / right indicators, down hazards      kept down: d-pad right station, L3 next vehicle
//   Start menu    L3 reset car      The map: left stick pans, right stick moves a pointer, A clicks, LT / RT zoom
//   R3 players    In menus: LB / RB turn the menu's tabs, LT / RT a screen's own (Garage band, driver); in the Garage X explains the next stat, Y is Casuale. d-pad up talk, down drink, left radio on or off, right next song
// The first press of a button on a page is what makes the browser announce a pad ('gamepadconnected'): the popup says so, and says so again when it goes.
import { vp } from '../core/viewport.js';
import { T } from '../core/lang.js';
import { answerUp, pickAnswer } from './answer.js';
import { padFamily } from './pad-icons.js';
import { padText } from './pad-text.js';

const root = document.documentElement;
const KEYNAME = { Enter: 'Enter', Escape: 'Escape', Backspace: 'Backspace', Tab: 'Tab', Space: ' ', Equal: '=', Minus: '-', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', ShiftLeft: 'Shift' };
const keyName = code => KEYNAME[code] || (code.startsWith('Key') ? code.slice(3).toLowerCase() : code.startsWith('Digit') ? code.slice(5) : code);
const fire = (type, code, shift = false) => dispatchEvent(new KeyboardEvent(type, { code, key: keyName(code), shiftKey: shift, bubbles: true, cancelable: true }));
const heldKeys = new Set();
function hold(code, on) { if (on === heldKeys.has(code)) return; if (on) heldKeys.add(code); else heldKeys.delete(code); fire(on ? 'keydown' : 'keyup', code); }
function tap(code, shift = false) { fire('keydown', code, shift); fire('keyup', code, shift); }
function releaseAll() { for (const c of [...heldKeys]) hold(c, false); }

const CSS = `
.pd-gp-pop { position: fixed; left: 50%; top: max(14px, env(safe-area-inset-top)); transform: translate(-50%, -14px); z-index: 700; display: flex; align-items: center; gap: 10px; box-sizing: border-box; max-width: calc(100vw - 24px);
  padding: 9px 18px 9px 12px; border-radius: 99px; background: rgba(13,7,10,.94); box-shadow: 0 8px 24px rgba(0,0,0,.45), inset 0 0 0 1.5px rgba(245,169,201,.55); color: #fff; opacity: 0; pointer-events: none;
  font: 700 15px/1.2 var(--pd-cond, system-ui, sans-serif); letter-spacing: .02em; transition: opacity .25s ease, transform .25s ease; }
.pd-gp-pop.on { opacity: 1; transform: translate(-50%, 0); }
.pd-gp-pop svg { flex: none; width: 28px; height: 28px; fill: none; stroke: #ff6fae; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.pd-gp-pop.off svg { stroke: #9a8b92; }
.pd-gp-pop small { display: block; margin-top: 1px; font: 500 11px/1.2 var(--pd-sans, system-ui, sans-serif); letter-spacing: 0; opacity: .72; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 60vw; }
html.pd-gp .tc { display: none !important; }
.pd-gp-cur { position: fixed; left: 0; top: 0; z-index: 650; width: 26px; height: 26px; margin: -13px 0 0 -13px; border-radius: 50%; box-sizing: border-box; border: 3px solid #fff; background: rgba(232,85,154,.55);
  box-shadow: 0 0 0 2px rgba(13,7,10,.8), 0 2px 10px rgba(0,0,0,.5); pointer-events: none; display: none; will-change: transform; }
.pd-gp-cur.on { display: block; }
.pd-gp-cur.press { background: #fff; }
.mpx-go:focus { outline: 2px solid #fff; outline-offset: 2px; }
[aria-modal="true"] button:focus, [aria-modal="true"] input:focus { outline: 3px solid #fff; outline-offset: 2px; }
.pd-p2p g[role=menuitem].gp-sel path { fill: rgba(232,85,154,.6) !important; stroke: #fff !important; }
@media (prefers-reduced-motion: reduce) { .pd-gp-pop { transition: none; } }
`;
const ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9.5 9h13a5 5 0 0 1 4.9 4l1.5 8a3.2 3.2 0 0 1-5.6 2.4L20 20.5h-8L8.2 23.4A3.2 3.2 0 0 1 2.6 21l1.5-8a5 5 0 0 1 4.9-4z"/><path d="M9 13v4M7 15h4"/><circle cx="21" cy="13.5" r=".8"/><circle cx="23.5" cy="16" r=".8"/></svg>';

export function setupGamepad({ game, car, useOwnVehicle, stealNearbyCar, turnFootView }) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);

  // ---- the popup: a pad came, a pad went ----
  // Wording to be corrected by the owner (Palermitan).
  const TXT = {
    on: [['Manetta attaccata', 'Controller connected'], ['Uara si guida cu a manetta', 'Drive with the controller']],
    off: [['Manetta staccata', 'Controller disconnected'], ['Ripigghia a tastiera o u tocco', 'Back to keyboard or touch']],
  };
  const pop = document.createElement('div'); pop.className = 'pd-gp-pop'; pop.setAttribute('role', 'status'); pop.setAttribute('aria-live', 'polite');
  const popT = document.createElement('div'); pop.innerHTML = ICON; pop.append(popT);
  document.body.appendChild(pop);
  let popTimer = 0;
  const shortName = gp => String(gp.id || '').replace(/\s*\(.*$/, '').replace(/\s*Vendor:.*$/i, '').trim();
  function say(kind, gp) {
    const [a, b] = TXT[kind], li = T(0, 1);
    popT.textContent = '';
    popT.append(document.createTextNode(a[li]));
    const sm = document.createElement('small'); sm.textContent = kind === 'on' && shortName(gp) ? shortName(gp) : b[li]; popT.append(sm);
    pop.classList.toggle('off', kind === 'off'); pop.classList.add('on');
    clearTimeout(popTimer); popTimer = setTimeout(() => pop.classList.remove('on'), 3200);
  }
  // Reconcile the sampled state even when the connection event was missed
  // during loading, a tab switch or a wireless reconnect.
  let nextProbe = 0, activeId, activeIndex;
  function status(value) {
    if (root.dataset.padStatus === value) return;
    root.dataset.padStatus = value;
    dispatchEvent(new Event('pd-padfamily'));
  }
  function resetPad() {
    releaseInput();
    for (const state of [prev, rep, held]) for (const k in state) delete state[k];
    menuSteer = false;
    cur.classList.remove('on');
  }
  function disconnected(value, unplugged = false) {
    if (activeId !== undefined) {
      const was = padMode;
      resetPad();
      setPadMode(false);
      activeId = activeIndex = undefined;
      menuPad(-1);
      say('off');
      if (unplugged && was && context() === 'drive' && !game.inSfida?.()) tap('KeyP');
    }
    status(value);
  }
  function connected(gp) {
    if (activeId === gp.id && activeIndex === gp.index) return;
    const first = activeId === undefined;
    if (!first) resetPad();
    activeId = gp.id;
    activeIndex = gp.index;
    root.classList.add('pd-gp-seen');
    root.dataset.pad = padFamily(gp.id);
    menuPad(gp.index);
    if (first) { status('connected'); say('on', gp); }
    else dispatchEvent(new Event('pd-padfamily'));
  }
  addEventListener('gamepadconnected', () => { nextProbe = 0; });
  addEventListener('gamepaddisconnected', e => {
    nextProbe = 0;
    if (activeIndex !== e.gamepad.index) return;
    const other = readPad();
    if (other && other.index !== activeIndex) connected(other);
    else disconnected(other === undefined ? 'blocked' : 'waiting', true);
  });

  // while the pad is in use the touch pads are out of the way; a touch or a click brings them back
  let padMode = false;
  function setPadMode(on) { if (on === padMode) return; padMode = on; root.classList.toggle('pd-gp', on); dispatchEvent(new Event('pd-padmode')); }
  // a finger or the mouse puts the pad's signs away, but only once its tap is over: the signs take room, and a button that moved between the press and the lift lost the tap or gave it to its neighbour
  let tapOver = 0;
  const pointerDone = () => { clearTimeout(tapOver); tapOver = setTimeout(() => setPadMode(false), 80); };
  addEventListener('pointerdown', () => clearTimeout(tapOver), true);
  addEventListener('pointerup', pointerDone, true); addEventListener('pointercancel', pointerDone, true);
  addEventListener('keydown', e => { if (e.isTrusted) setPadMode(false); }, true);   // a real key, not one the pad presses: back to the keyboard's own signs
  let blurred = false;
  function releaseInput() {
    if (car) car.padSteer = car.footStick = car.footFwd = 0;
    releaseAll();
    airBraking = false;
    wasMode = '';
  }
  addEventListener('blur', () => { blurred = true; releaseInput(); });
  function wake() { blurred = false; nextProbe = 0; }
  addEventListener('focus', wake);
  addEventListener('pageshow', wake);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseInput();
    else if (document.hasFocus()) wake();
  });

  // ---- what the pad is talking to right now ----
  const wheelEl = () => { for (const s of document.querySelectorAll('svg[role=menu]')) { const w = s.closest('.pd-p2p'); if (w && w.style.display === 'block') return s; } return null; };
  let ctxAt = -Infinity, ctxVal = 'menu', ctxState;
  function context(t = performance.now()) {
    if (game.state === ctxState && t - ctxAt < 90) return ctxVal;
    ctxState = game.state;
    ctxAt = t;
    ctxVal = document.querySelector('[aria-modal="true"]') ? 'dialog'
      : game.state !== 'play' && document.querySelector('.pd-online-bar') ? 'offer'
      : game.state === 'play' && document.querySelector('.pd-mcard.on') ? 'arrive'
      : wheelEl() ? 'wheel'
      : document.querySelector('.mpx.list:not(.auto-list)') ? 'list'
      : mapOn() ? 'map'
      : game.state === 'play' ? 'drive' : 'menu';
    return ctxVal;
  }

  // ---- small movers for the screens that are not driven by keys ----
  function walk(list, d) {   // the card and the list read in order: up and left go back one, down and right forward
    const a = list.indexOf(document.activeElement), n = list[Math.max(0, Math.min(list.length - 1, a < 0 ? 0 : a + (d === 'up' || d === 'left' ? -1 : 1)))];
    if (n) { n.focus({ preventScroll: true }); n.scrollIntoView?.({ block: 'nearest' }); }
  }
  const dlgItems = () => { const d = document.querySelector('[aria-modal="true"]'); return d ? [...d.querySelectorAll('button, input')].filter(e => e.offsetParent !== null && !e.disabled) : []; };
  const listItems = () => [...document.querySelectorAll('.mpx-list .mpx-go')].filter(e => e.offsetParent !== null && !e.disabled);
  let wheelSel = -1;
  function wheelMark(i) {
    const s = wheelEl(); if (!s) { wheelSel = -1; return; }
    const gs = [...s.querySelectorAll('g[role=menuitem]')];
    gs.forEach((g, k) => g.classList.toggle('gp-sel', k === i));
  }

  // ---- the map: the left stick pans, the right stick moves a pointer, the triggers zoom, A clicks ----
  const cur = document.createElement('div'); cur.className = 'pd-gp-cur'; cur.setAttribute('aria-hidden', 'true'); document.body.appendChild(cur);
  let cx = vp.w / 2, cy = vp.h / 2;
  const mapOn = () => { const sc = document.querySelector('[data-name=start].on'); return !!sc && sc.dataset.view === 'map' && !!sc.querySelector('.pd-mp-cv')?.offsetParent; };
  const curve = v => Math.sign(v) * Math.pow(Math.max(0, (Math.abs(v) - 0.12) / 0.88), 1.6);   // a dead zone, then a gentle start: small pushes are slow and precise
  function clickAt(x, y) {
    cur.classList.add('press'); setTimeout(() => cur.classList.remove('press'), 120);
    const el = document.elementFromPoint(x, y); if (!el) return;
    if (el.tagName === 'CANVAS') { dispatchEvent(new CustomEvent('pd-map-drive', { detail: { x, y, click: true } })); return; }
    (el.closest('button, [data-map], [role=button]') || el).click();
  }

  // ---- the poll ----
  const prev = {}, rep = {};
  const edge = (k, on) => { const was = !!prev[k]; prev[k] = on; return on && !was; };
  function repeat(k, on, t, fn) {   // fires at once, then again after a pause and then quickly, while held
    const r = rep[k] || (rep[k] = { on: false, t0: 0, t1: 0 });
    if (!on) { r.on = false; return; }
    if (!r.on) { r.on = true; r.t0 = r.t1 = t; fn(); } else if (t - r.t0 > 380 && t - r.t1 > 120) { r.t1 = t; fn(); }
  }
  let lastCtx = '', lastT = 0, eatA = false, eatB = false, eatLB = false, wasMode = '';
  let airBraking = false, menuSteer = false;
  const held = {};   // a button with two uses: let go soon and it is the first, kept down it is the second
  function shortLong(k, on, t, short, long) {
    const h = held[k];
    if (on && !h) held[k] = { t0: t, done: false };
    else if (on && !h.done && t - h.t0 > 600) { h.done = true; tap(long); }
    else if (!on && h) { delete held[k]; if (!h.done) tap(short); }
  }
  function frame(t) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (t - lastT) / 1000)); lastT = t;
    if (car) car.padSteer = car.footStick = car.footFwd = 0;
    if (blurred || document.hidden) return;
    // The connection event wakes the very next frame. Also probe at
    // 10 Hz while empty for controllers exposed without an event.
    if (t < nextProbe) return;
    const gp = readPad(activeIndex);
    if (!gp) {
      disconnected(gp === undefined ? 'blocked' : 'waiting');
      nextProbe = t + (gp === undefined ? 1000 : 100);
      return;
    }
    nextProbe = 0;
    connected(gp);
    const b = i => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    if (Math.abs(ax) > .18 || gp.buttons.some(x => x && (x.pressed || x.value > 0.4)) || gp.axes.some(v => Math.abs(v) > 0.5)) {
      setPadMode(true);
    }
    // Sciarra polls the pad directly. Consume edges while it owns input so
    // closing the result with A cannot also jump back on the street.
    const c = game.spisaUI?.isOpen() ? 'spisa' : game.state === 'play' && game.inSfida?.() ? 'fight' : context(t);
    cur.classList.toggle('on', c === 'map' && padMode);
    if (c !== 'drive') {
      airBraking = false;
      wasMode = '';
      menuSteer = Math.abs(ax) > .12;
    } else if (Math.abs(ax) <= .12) menuSteer = false;
    if (c !== lastCtx) { delete rep.bagdown; for (const k in held) delete held[k]; if (c !== 'drive') releaseAll(); if (c !== 'wheel') { wheelSel = -1; wheelMark(-1); } lastCtx = c; }
    const dir = { up: b(12) || ay < -0.6, down: b(13) || ay > 0.6, left: b(14) || ax < -0.6, right: b(15) || ax > 0.6 };
    const A = edge('a', b(0)), B = edge('b', b(1)), X = edge('x', b(2)), Y = edge('y', b(3)), LB = edge('lb', b(4)), RB = edge('rb', b(5)), SEL = edge('sel', b(8)), START = edge('start', b(9)), R3 = edge('r3', b(11)), LT = edge('lt', b(6)), RT = edge('rt', b(7));   // LT, RT: read every frame, so a trigger held from the road is not a fresh press in the menu
    const dUp = edge('du', b(12)), dDown = edge('dd', b(13)), dLeft = edge('dl', b(14)), dRight = edge('dr', b(15));

    if (padText.on()) {   // a name being written (src/ui/pad-text.js): the pad turns letters and nothing else hears it
      for (const d in dir) repeat('t' + d, dir[d], t, () => padText.key(d));
      if (A) padText.key('ok'); else if (B) padText.key('back');
      return;
    }
    if (game.interior?.active) {
      releaseAll();
      car.footStick = curve(ax) || Number(b(15)) - Number(b(14));
      car.footFwd = -curve(ay) || Number(b(12)) - Number(b(13));
      if (B) game.interior.leave();
      else if (LT) game.interior.slap();
      else if (A) game.interior.interact();
      else if (X) game.interior.nextSong();
      return;
    }
    if (c === 'spisa') {
      const ui=game.spisaUI;
      if (ui.inTab() && (LB || RB)) return hubStep(LB ? -1 : 1);
      if (ui.inTab() && START) return document.querySelector('.pd-hubbar.on [data-do=resume]')?.click();
      ctxAt=-1;
      // Do not scroll past the first row while the opening D-pad press is held.
      for(const k in dir) repeat('bag'+k,dir[k] && (k!=='down'||!b(13)||dDown||rep.bagdown?.on),t,()=>ui.action(k));
      if (B) ui.action('back');
      else if (START) ui.close();
      else if (RT) ui.action('find');
      else if (LT) ui.action('sort');
      else if (A) ui.action('ok');
      else if (X) ui.action('pay');
      return;
    }
    if (c === 'fight') { if (START) tap('KeyP'); return; }
    // The nearby players list can open automatically on approach. It has no X
    // binding. Give the ring action priority there too, without throwing a slap.
    const answering = answerUp();
    const ring = (c === 'drive' || c === 'list') && car?.onFoot && X && !answering && document.querySelector('#pd-join.on.near button');
    if (ring) ring.click();
    if (answering && (c === 'drive' || c === 'list')) {
      if (X) pickAnswer('yes');
      else if (dDown) pickAnswer('no');
    }
    if (c === 'drive') {
      // A accepts a drink, B refuses on the ground. A brake started in flight
      // stays held through landing until release, even if a drink arrives.
      const brakePriority = !car?.onFoot && (car?.flying || airBraking);
      const offer = (b(0) || (!brakePriority && b(1))) && !!document.querySelector('.pd-online-bar');
      if (offer && A) tap('KeyY'); else if (!brakePriority && offer && B) tap('KeyN');
      // a button still down from the screen before (B that closed the menu, LB that took a vehicle) does nothing until let go: no horn, nitro or take-off by itself
      const bustOk = A && !offer && document.querySelector('#pd-busted.on button');   // the police card: A sends it away
      if (bustOk) bustOk.click();
      const mode = car?.onFoot ? 'foot' : 'car';
      if (mode !== wasMode) {
        wasMode = mode;
        // Only suppress a carried hold. A fresh press can wake the pad.
        eatA = b(0) && !A; eatB = b(1) && !B; eatLB = b(4) && !LB;
        delete held.x; delete held.l3;
      }
      if (offer || bustOk) { if (b(0)) eatA = true; if (!brakePriority && b(1)) eatB = true; }
      if (!b(0)) eatA = false; if (!b(1)) eatB = false; if (!b(4)) eatLB = false;
      const a0 = b(0) && !offer && !eatA, b1 = b(1) && (brakePriority || !offer) && !eatB;
      airBraking = brakePriority && b1;
      if (car?.onFoot) {
        const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
        const lookX = Math.abs(rx) > 0.18 ? rx : 0, lookY = Math.abs(ry) > 0.18 ? ry : 0;
        if (lookX || lookY) turnFootView?.(-lookX * dt * 2.7, lookY * dt * 1.5);   // a positive view turn is to the left
        car.footStick = curve(ax); car.footFwd = Math.max(0, -ay);
      } else if (car && !menuSteer) {
        // Negative to the left. Suppress a menu deflection until the stick centres.
        car.padSteer = curve(ax);
      }
      hold('KeyW', car?.onFoot ? ay < -0.3 : b(7)); hold('KeyS', car?.onFoot ? ay > 0.3 : b(6));
      // LT is the brake, reverse from a stop, and the handbrake: held while turning hard at speed it slides the corner. That rule now lives in src/player/vehicle.js for every
      // controller (the one brake, brakeKey there), so here LT only holds S, and Space is A's jump on foot
      hold('Space', !!car?.onFoot && a0);
      hold('ShiftLeft', car?.onFoot ? b(7) : a0); hold('KeyH', b1 && !car?.onFoot); hold('KeyF', !!car?.wings && !car.flightLocked && !car.onFoot && b(4) && !eatLB);   // RT runs on foot; A jumps
      if (car?.onFoot && LT && !ring) tap('KeyF');
      if (car?.onFoot || answering) delete held.x;
      else if (X || held.x) shortLong('x', b(2), t, 'KeyO', 'KeyJ');
      // Keep vehicle buttons independent of call and tape prompts.
      if (game.state === 'play') {
        if (RB) useOwnVehicle();
        else if (LB && car?.onFoot) stealNearbyCar();
      }
      if (B && car?.onFoot && !offer) tap('KeyR');   // on foot: call your vehicle to the road beside you
      if (Y) tap('KeyC'); if (SEL) tap('KeyG'); if (START) tap('KeyP');
      if (!car?.onFoot) shortLong('l3', b(10), t, 'KeyR', 'KeyV');   // reset; kept down, the next vehicle owned
      if (R3) tap('KeyU');
      if (dUp) tap('KeyT');
      if (answering) delete held.bag;
      else if (dDown || held.bag) {
        const keys = held.bag?.keys || game.spisaButton?.();
        if (keys) {
          if (keys[0]===keys[1]) tap(keys[0]);
          else {
            shortLong('bag',b(13),t,...keys);
            if (held.bag) held.bag.keys=keys;
          }
        }
      }
      if (dLeft) tap('KeyN');
      shortLong('right', b(15), t, 'KeyM', 'KeyK');   // next song; kept down, the next station
      // the right stick in the car (on foot it looks around): a push up turns the lights, left and right the indicators, down the hazards
      const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
      const flick = car?.onFoot || Math.max(Math.abs(rx), Math.abs(ry)) < (prev.rs ? 0.35 : 0.75) ? '' : Math.abs(rx) > Math.abs(ry) ? (rx < 0 ? 'BracketLeft' : 'BracketRight') : ry < 0 ? 'KeyL' : 'KeyX';
      if (flick && !prev.rs) tap(flick); prev.rs = !!flick;
      return;
    }
    if (c === 'offer') { if (A) tap('KeyY'); if (B) tap('KeyN'); return; }
    if (c === 'arrive') { if (A) tap('Enter'); if (B) tap('Escape'); return; }
    if (c === 'wheel') {
      const s = wheelEl(), n = s ? s.querySelectorAll('g[role=menuitem]').length : 0;
      const vx = (dir.right ? 1 : 0) - (dir.left ? 1 : 0) || (Math.abs(ax) > 0.5 ? ax : 0), vy = (dir.down ? 1 : 0) - (dir.up ? 1 : 0) || (Math.abs(ay) > 0.5 ? ay : 0);
      if (n && (vx || vy)) { const ang = (Math.atan2(vx, -vy) + 2 * Math.PI) % (2 * Math.PI); const i = Math.round(ang / (2 * Math.PI / n)) % n; if (i !== wheelSel) { wheelSel = i; wheelMark(i); } }
      if (A && wheelSel >= 0) { tap('Digit' + (wheelSel + 1)); wheelSel = -1; setTimeout(() => wheelMark(-1), 0); }
      if (B) tap('Backspace'); if (START) tap('Escape');
      if (LB) tap('Comma'); if (RB) tap('Period');   // the categories' ring
      return;
    }
    if (c === 'list' || c === 'dialog') {
      if (c === 'list' && R3) { tap('KeyU'); return; }
      if (c === 'list' && !ring && car?.onFoot && LT) tap('KeyF');
      const items = c === 'list' ? listItems() : dlgItems();
      if (!items.includes(document.activeElement) && items.length && (dir.up || dir.down || dir.left || dir.right || A)) {   // the first touch lands on the first one
        items[0].focus({ preventScroll: true }); for (const d in dir) repeat('n' + d, dir[d], t, () => {}); return;
      }
      for (const d of ['up', 'down', 'left', 'right']) repeat('n' + d, dir[d], t, () => { walk(items, d); });
      if (A) { const a = document.activeElement; if (items.includes(a)) { if (a.tagName === 'INPUT') padText.start(a); else a.click(); } }
      if (B || START) tap('Escape');
      return;
    }
    if (c === 'map') {
      const rx = gp.axes[2] || 0, rpy = gp.axes[3] || 0;
      cx = Math.max(0, Math.min(vp.w, cx + curve(rx) * 1100 * dt)); cy = Math.max(0, Math.min(vp.h, cy + curve(rpy) * 1100 * dt));
      cur.style.transform = `translate(${cx}px, ${cy}px)`;
      const px = curve(ax) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), py = curve(ay) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
      const zin = gp.buttons[7] ? gp.buttons[7].value : 0, zout = gp.buttons[6] ? gp.buttons[6].value : 0;
      const zoom = Math.exp((zin - zout) * 1.4 * dt);
      if (px || py || Math.abs(zoom - 1) > 1e-4) dispatchEvent(new CustomEvent('pd-map-drive', { detail: { dx: px * 900 * dt, dy: py * 900 * dt, zoom, x: cx, y: cy } }));
      if (A) clickAt(cx, cy);
      if (B || START) tap('Escape'); if (R3) tap('KeyP'); if (Y) tap('KeyL'); if (X) tap('KeyE');
      if (LB) hubStep(-1); if (RB) hubStep(1);   // the triggers zoom here, so the bumpers turn the menu's tabs
      return;
    }
    // the menus, the Garage, the title: the keys of the keyboard
    const K = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
    for (const d in K) repeat('m' + d, dir[d], t, () => tap(K[d]));
    if (A) {   // on a vehicle in the Garage, A is the green button under the list (Personalizza, buy), as the focus has already chosen the vehicle
      const go = (document.activeElement?.dataset?.gx || '').startsWith('base:') && document.querySelector('[data-name=garage].on .gx-go, [data-name=garage].on .gx-need');   // (the "Servono altri" box answers with a no)
      const box = document.activeElement?.matches?.('input[type=text]:not([readonly])') && document.activeElement;
      if (go) go.click(); else if (box) padText.start(box); else tap('Enter');
    }
    if (B) tap('Escape'); if (START) tap('KeyP');
    if (X) { const sn = document.querySelector('[data-name=garage].on [data-gx=statnext]'); if (sn) sn.click(); else tap('KeyE'); }   // in the Garage, X explains the next stat
    if (Y) { const rnd = document.querySelector('[data-name=garage].on [data-gx=rndlook], [data-name=garage].on [data-gx=drrnd]'); if (rnd) rnd.click(); else if (!document.querySelector('[data-name=garage].on')) tap('KeyL'); }   // in the Garage, Y is Casuale
    if (LB) hubStep(-1); if (RB) hubStep(1);   // LB and RB always turn the tabs of the menu itself (Missioni, Garage, Autista, Mappa, Opzioni), from any screen and any focus (the owner, 5 Dec 2026)
    if (LT) tabStep(-1); if (RT) tabStep(1);   // LT and RT turn a screen's own second-level tabs (the Garage band's, the driver's sections)
  }
  // The bar of tabs the main menu and the pause share (src/ui/ui.js, [data-hub]): one step left or right, from any control of the screen
  function hubStep(d) {
    const tabs = [...document.querySelectorAll('.pd-hubbar.on [data-hub]')].filter(e => e.offsetParent !== null);
    if (tabs.length < 2) return;
    const at = tabs.findIndex(e => e.getAttribute('aria-selected') === 'true'), n = tabs[(Math.max(0, at) + d + tabs.length) % tabs.length];   // past the last tab comes the first, as with LT and RT
    if (n && n !== tabs[at]) n.click();
  }
  // LT and RT turn the tabs of a screen (the Garage band's, the driver's sections; the tabs of Options), as on a console
  function tabStep(d) {
    const sc = document.querySelector('.pd-screen.on'); if (!sc) return;
    // the Garage's column layout (Design A): the bumpers turn the band's underlined tabs, from anywhere on the screen; Mezzi and Puteri have none
    const rail = [...sc.querySelectorAll('[data-gx^="rail:"]')].filter(e => e.offsetParent !== null);
    if (rail.length >= 2) { const at = rail.findIndex(e => e.getAttribute('aria-pressed') === 'true'), n = rail[(Math.max(0, at) + d + rail.length) % rail.length]; n.focus({ preventScroll: true }); n.click(); return; }
    if (sc.querySelector('.gx-root.side')) return;
    const tabs = [...sc.querySelectorAll('[data-gx^="tab:"], [data-gx^="dtab:"], .pd-otab')].filter(e => e.offsetParent !== null);
    if (tabs.length < 2) return;
    const at = tabs.findIndex(e => e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-selected') === 'true');
    const n = tabs[(Math.max(0, at) + d + tabs.length) % tabs.length];
    n.focus({ preventScroll: true });   // the Garage's tabs open on focus
    if (n.classList.contains('pd-otab')) n.click();   // the tabs of Options on a click
  }
  requestAnimationFrame(frame);
}
