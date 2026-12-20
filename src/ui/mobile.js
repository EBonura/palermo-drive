// Mobile support: quality tier, touch controls, landscape prompt. Owned by the mobile work.
// QUALITY is read by main.js while it sets up the renderer; setupMobile runs once input is ready.
//
// Controls (landscape): left thumb has two big adjacent steering pads (A / D) or the analogue stick, the right thumb has
// a tall accelerate pad (W), one brake pad that also reverses (S), and nitro (ShiftLeft) and horn above them; the space above the brake is for getting out. On foot the same spots
// hold walk forward and back, jump (Space), CAFUḌḌA and one button for the vehicle (get in, steal, call it): those are main.js's own buttons, taken in by adopt(). Every pad tracks
// its pointer by position, so a thumb can slide from one pad to its neighbour without lifting.
// The stick writes two independent axes on car. The pads write into the same `keys` map as the keyboard. Camera, back on the road, swap vehicle and fullscreen are in the in-game
// side menu (src/ui/ui.js), not on the screen. ?touch forces the touch UI on a desktop browser (for testing).
import { create as createStick } from './vendor/nipplejs.js';
import { T, onLang } from '../core/lang.js';   // one language at a time (src/core/lang.js)
import { setupSwipeFull } from './swipe-full.js';   // an iPhone tab: one swipe up and the browser's bar goes
const params = typeof location === 'object' ? new URLSearchParams(location.search) : new URLSearchParams();
const coarse = typeof matchMedia === 'function' && (matchMedia('(pointer: coarse)').matches ||
  (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches));
const touch = coarse || params.has('touch');

// Only the render scale follows the device (phones cap the pixel ratio lower). Everything else is one profile for every device: docs/PERF.md.
export const QUALITY = { mobile: touch, pixelRatio: 2 };

// Bulb-horn shape for the CLACSON pad.
const HORN_ICON = '<svg viewBox="0 0 24 24"><path d="M3 10v4h3l7 5V5L6 10H3z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>';
const AIR_BRAKE_ICON = '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="14" /><path d="M20 19v10m8-10v10M8 11a21 21 0 0 0 0 26M40 11a21 21 0 0 1 0 26"/></svg>';
const KEYS = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'ShiftLeft', 'KeyH', 'KeyF'];
const RUN = 'FootRun';   // the CURRI pad on foot: forward and Shift at once, so one thumb slides from walking (the forward pad) up to running

const ICON = {
  left: '<svg viewBox="0 0 48 48"><path d="M28 10 14 24l14 14" /></svg>',
  right: '<svg viewBox="0 0 48 48"><path d="M20 10l14 14-14 14" /></svg>',
  up: '<svg viewBox="0 0 48 48"><path d="M10 30l14-14 14 14M10 40l14-14 14 14" /></svg>',
  run: '<svg viewBox="0 0 48 48"><path d="M10 22l14-14 14 14M10 32l14-14 14 14M10 42l14-14 14 14" /></svg>',
  down: '<svg viewBox="0 0 48 48"><path d="M10 18l14 14 14-14" /></svg>',
  jump: '<svg viewBox="0 0 48 48"><path d="M24 34V9M13 20 24 9l11 11M12 41h24" /></svg>',
  nos: '<svg viewBox="0 0 48 48"><path d="M27 5 12 27h10l-3 16 17-24H26z" /></svg>',
  wing: '<svg viewBox="0 0 48 48"><path d="M6 30c4-1 8-5 10-10 2 3 3 6 3 9 2-2 4-6 4-10 3 3 4 7 3 11 4-1 7-4 9-9 1 5-1 11-5 14-5 3-14 3-24-5z" /></svg>',
};

function el(tag, cls, html, attrs) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
  return e;
}

// NippleJS gives us a unit vector. Keep small steering corrections gradual
// and let a walker push straight ahead without a few degrees of thumb drift.
function stickAxis(value, dead, steering) {
  const t = Math.min(1, (Math.abs(value) - dead) / (.98 - dead));
  return t <= 0 ? 0 : Math.sign(value) * (steering ? t * (.5 + .5 * t) : t);
}

export function setupMobile({ keys, car }) {
  const root = document.documentElement;
  let enabled = false;

  // ---- viewport / gesture lockdown (applies once the touch UI is on) ----
  function lockPage() {
    let m = document.querySelector('meta[name=viewport]');
    if (!m) { m = el('meta'); m.name = 'viewport'; document.head.appendChild(m); }
    m.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content';
    const stop = e => e.preventDefault();
    for (const t of ['contextmenu', 'selectstart', 'dragstart']) document.addEventListener(t, stop);
    document.addEventListener('touchmove', stop, { passive: false });
    let lastEnd = 0;
    document.addEventListener('touchend', e => { // double-tap zoom
      const now = Date.now();
      if (now - lastEnd < 350) e.preventDefault();
      lastEnd = now;
    }, { passive: false });
  }

  // ---- orientation prompt + fullscreen ----
  const rotate = document.querySelector('.rot[data-early]') || el('div', 'rot', `
    <div class="rot-ring">
      <svg class="rot-arc" viewBox="0 0 120 120" aria-hidden="true"><path d="M24 40 A42 42 0 0 1 96 36" /><path class="rot-head" d="M97 20 L97 38 L79 36" /></svg>
      <svg class="rot-phone" viewBox="0 0 64 64" aria-hidden="true"><rect x="19" y="5" width="26" height="54" rx="6" /><path d="M28 10h8" /><circle cx="32" cy="53" r="1.8" /></svg>
    </div>
    <div class="rot-t"></div>
    <div class="rot-card"><i aria-hidden="true">i</i><p class="rot-it"></p></div>`);
  const rotateText = () => {   // in the language shown, and again when it changes
    rotate.querySelector('.rot-t').textContent = T('Gira u telèfunu ri latu', 'Turn your phone sideways');
    rotate.querySelector('.rot-it').textContent = T('Se la pagina non gira (succede aprendo il link da Instagram o Facebook), àprila nel browser del telefono: menu \u22ee o \u22ef, poi "Apri nel browser".', 'If the page doesn\'t rotate (it happens inside Instagram or Facebook), open it in your phone\'s browser: menu \u22ee or \u22ef, then "Open in browser".');
  };
  rotateText(); onLang(rotateText);
  rotate.hidden = true;

  // ---- touch controls ----
  const ui = el('div', 'tc');
  const pad = (cls, key, icon, label) => el('div', 'pad ' + cls, `<i>${icon}</i>${label ? `<b>${label}</b>` : ''}`, { 'data-key': key });
  const steer = el('div', 'tc-steer');
  steer.append(pad('p-left', 'KeyA', ICON.left), pad('p-right', 'KeyD', ICON.right));
  const stick = el('div', 'p-stick', `
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d="M17 43l-7 7 7 7M83 43l7 7-7 7" />
      <path class="stick-vertical" d="M43 17l7-7 7 7M43 83l7 7 7-7" />
    </svg><div class="stick-thumb"></div>`);
  const thumb = stick.querySelector('.stick-thumb');
  steer.appendChild(stick);
  const drive = el('div', 'tc-drive');
  drive.append(
    pad('p-jump', 'Space', ICON.jump, T('SAUTA', 'JUMP')),   // on foot only
    pad('p-run', RUN, ICON.run, T('CURRI', 'RUN')),   // on foot only, above the forward pad where the nitro is in a vehicle
    pad('p-brake', 'KeyS', ICON.down, 'FRENO'),
    pad('p-gas', 'KeyW', ICON.up, 'GAS'),
    pad('p-nos', 'ShiftLeft', ICON.nos, 'NOS'),
    pad('p-horn', 'KeyH', HORN_ICON, 'CLACSON'),
    pad('p-fly', 'KeyF', ICON.wing, 'ACCHIANA'));   // only shown with wings fitted (html.pd-wings, src/player/vehicle.js)
  ui.append(steer, drive);
  onLang(() => { drive.querySelector('.p-jump b').textContent = T('SAUTA', 'JUMP'); drive.querySelector('.p-run b').textContent = T('CURRI', 'RUN'); });

  // main.js's buttons for getting out, in, stealing, calling the vehicle and CAFUḌḌA stand among the pads while the touch UI is on. They stay buttons (a tap or a hold of their
  // own, not a finger sliding between pads); which of them shows is CSS (src/mobile.css, .tp).
  let own = null;
  function takeIn() { if (own && enabled) for (const [name, b] of Object.entries(own)) { b.classList.add('tp', 'tp-' + name); drive.appendChild(b); } }

  // pointerId -> key currently under that finger (null while it is over nothing)
  const fingers = new Map();
  const applied = {};
  let joystick = false, stickId = null, control = null;
  car.touchSteer = car.touchForward = 0;
  function grabStick(e) {
    // Grab the thumb anywhere on its surface without instantly steering.
    // Tapping the outer ring still gives an immediate turn or step.
    const r = stick.getBoundingClientRect();
    if (!r.width) return;
    const cx = r.left + r.width/2, cy = r.top + r.height/2;
    const travel = r.width*.36;
    // Blend the origin back to the centre between thumb and rim so a tap
    // just outside the thumb cannot suddenly give a third of full lock.
    const ox = e.clientX-cx, oy = e.clientY-cy;
    const grip = Math.max(0, Math.min(1, 2 - 2*Math.hypot(ox,oy)/travel));
    const walking = !!car.onFoot;
    stickId = e.pointerId;
    if (e.isTrusted) stick.setPointerCapture(stickId);
    // Create during window capture so the zone gets this same pointerdown.
    // NippleJS tracks only this finger. The other hand still owns the pads.
    control = createStick({
      zone: stick, dataOnly: true, mode: 'static', size: 2*travel, lockX: !walking,
      position: { x:cx+scrollX+ox*grip, y:cy+scrollY+oy*grip }
    });
    control.on('move', ({data:{vector:{x,y}}}) => {
      const wasMoving = !!car.touchForward;
      car.touchSteer = stickAxis(x, walking ? .07 + .10*Math.abs(y) : .06, !walking);
      car.touchForward = walking ? stickAxis(y, .07 + .10*Math.abs(x), false) : 0;
      thumb.style.transform = `translate3d(${x*travel}px,${-y*travel}px,0)`;
      if (wasMoving !== !!car.touchForward && fingers.size) sync();
    });
    stick.classList.add('on');
  }
  function releaseStick() {
    if (stickId === null) return;
    const id = stickId;
    stickId = null;
    // Detach document handlers even on a pause, orientation change or loss
    // of capture where the joystick never receives a normal pointerup.
    control.destroy();
    control = null;
    car.touchSteer = car.touchForward = 0;
    stick.classList.remove('on');
    thumb.style.transform = '';
    if (stick.hasPointerCapture(id)) stick.releasePointerCapture(id);
    if (fingers.size) sync();
  }
  function setJoystick(value) {
    if (joystick === !!value) return;
    releaseAll();
    joystick = !!value;
    ui.classList.toggle('joystick', joystick);
  }
  function sync() {
    const down = new Set(fingers.values()), run = down.has(RUN);
    for (const k of KEYS) {
      // CURRI runs forward on its own. While steering on foot the stick
      // controls the walking pace and direction, even with CURRI held.
      const want = down.has(k) || (run && ((k === 'KeyW' && !car.touchForward) || k === 'ShiftLeft'));
      if (!!applied[k] !== want) { applied[k] = want; keys[k] = want; }
    }
    for (const p of ui.querySelectorAll('.pad')) p.classList.toggle('on', down.has(p.dataset.key));
  }
  function padAt(x, y) {
    const e = document.elementFromPoint(x, y);
    const p = e && e.closest && e.closest('.pad');
    return p ? p.dataset.key : null;
  }
  function releaseAll() { fingers.clear(); releaseStick(); sync(); }

  function onDown(e) {
    if (!enabled) return;
    if (e.pointerType === 'mouse' && !params.has('touch')) return;
    if (joystick && e.target === stick) {
      e.preventDefault();
      if (stickId !== null || e.button > 0) return;
      grabStick(e);
      return;
    }
    const t = e.target.closest && e.target.closest('.pad');
    if (!t || !ui.contains(t)) return;
    e.preventDefault();
    fingers.set(e.pointerId, padAt(e.clientX, e.clientY) || t.dataset.key);
    sync();
  }
  function onMove(e) {
    if (!fingers.has(e.pointerId)) return;
    e.preventDefault();
    const k = padAt(e.clientX, e.clientY);
    if (fingers.get(e.pointerId) !== k) { fingers.set(e.pointerId, k); sync(); }
  }
  function onUp(e) {
    if (e.pointerId === stickId) releaseStick();
    else if (fingers.delete(e.pointerId)) sync();
  }

  // ---- no page zoom, on any device, from the first frame (players zoomed by accident mid-game) ----
  // Safari ignores user-scalable=no, so: pinch gestures cancelled, two-finger moves cancelled on the way down
  // (before the menus stop their touchmoves for list scrolling, so one finger still scrolls them), and on
  // desktop ctrl or cmd with + - 0 and ctrl+wheel (a trackpad pinch). The start map zooms itself on the wheel.
  // Browser menu zoom and the system's accessibility zoom are out of a page's reach.
  (function noZoom() {
    const stop = e => e.preventDefault();
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, stop, { passive: false });
    addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { capture: true, passive: false });
    addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && /^(Equal|Minus|Digit0|NumpadAdd|NumpadSubtract|Numpad0)$/.test(e.code)) e.preventDefault(); });
  })();

  // A button pressed with a second finger, the first still on the gas or the wheel: the browser sends that finger its pointer events but never a click, so one is made here for
  // any button on the page (the call card, get out, the arrival card, the menu...). Only a tap: down and up on the same button, nearly still, short. Should a browser send its own
  // click as well, the second one is dropped.
  function secondFingerClicks() {
    const taps = new Map();
    let made = null, madeAt = 0;
    const buttonOf = n => n && n.closest && n.closest('button');
    addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || e.isPrimary) return; const b = buttonOf(e.target); if (b) taps.set(e.pointerId, { b, x: e.clientX, y: e.clientY, t: performance.now() }); }, true);
    addEventListener('pointercancel', e => taps.delete(e.pointerId), true);
    addEventListener('pointerup', e => {
      const d = taps.get(e.pointerId); if (!d) return; taps.delete(e.pointerId);
      if (performance.now() - d.t > 700 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 20 || buttonOf(document.elementFromPoint(e.clientX, e.clientY)) !== d.b || d.b.disabled) return;
      setTimeout(() => { made = d.b; madeAt = performance.now(); d.b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1 })); }, 0);   // (after the button's own pointerup)
    }, true);
    addEventListener('click', e => { if (e.isTrusted && made && buttonOf(e.target) === made && performance.now() - madeAt < 700) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  function enable() {
    if (enabled) return;
    enabled = true;
    root.classList.add('touch');
    dispatchEvent(new Event('resize'));   // src/core/viewport.js scales a touch screen's UI down a little (TOUCH_K)
    rotate.removeAttribute('data-early');
    document.body.append(ui, rotate);
    takeIn();
    rotate.hidden = false;
    lockPage();
    setupSwipeFull(rotate);
    secondFingerClicks();
    addEventListener('pointerdown', onDown, { capture: true, passive: false });
    addEventListener('pointermove', onMove, { capture: true, passive: false });
    addEventListener('pointerup', onUp, true);
    addEventListener('pointercancel', onUp, true);
    stick.addEventListener('lostpointercapture', onUp);
    addEventListener('pd-padmode', releaseAll);
    addEventListener('pd-viewport', releaseAll);
    addEventListener('pagehide', releaseAll);
    addEventListener('blur', releaseAll);
    addEventListener('orientationchange', releaseAll);
    document.addEventListener('visibilitychange', releaseAll);

  }

  if (touch) enable();
  else addEventListener('pointerdown', e => { if (e.pointerType === 'touch') enable(); }, { once: false, capture: true, passive: true });
  // true while the "turn your phone" prompt covers the screen (touch UI on, portrait): src/main.js holds the game while it shows
  const portraitMQ = matchMedia('(orientation: portrait)');
  const brakeLabel = drive.querySelector('.p-brake b');
  const horn = drive.querySelector('.p-horn');
  let flying = false;
  const relabel = () => {
    const brake = T('FRENO', 'BRAKE');
    brakeLabel.textContent = flying ? T('SCINNI', 'DESCEND') : brake;
    horn.classList.toggle('air-brake', flying);
    brakeLabel.parentElement.classList.toggle('descend', flying);
    horn.querySelector('i').innerHTML = flying ? AIR_BRAKE_ICON : HORN_ICON;
    horn.querySelector('b').textContent = flying ? brake : T('CLACSON', 'HORN');
  };
  relabel(); onLang(relabel);
  return { setJoystick, releaseAll, setFlying(value) { if (flying !== !!value) { flying = !!value; relabel(); } }, adopt: buttons => { own = buttons; takeIn(); }, rotatePrompt: () => enabled && !rotate.hidden && portraitMQ.matches };
}
