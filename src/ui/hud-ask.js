// What asks the player something on the street lives on the row of round buttons top left (the owner, 7 Dec 2026: the call's telephone, then "the other popups too"): each kind of question has a
// round button of its own, there only while it asks. It rings and shakes, and the ring around it runs out with the time left. With nothing else open its card springs out of it, under the row;
// with the menu's card, the Online list or another question open it only rings, and a tap on it opens its card (the other folds back to its button). One card at a time; when one question is over,
// the next one waiting opens. The job's call (src/jobs/call-card.js) has its own telephone on the same row and plays by the same rules, through the same events.
//   const ask = createAsk({ id, icon });   icon: the inside of a 24 x 24 stroked svg
//   ask.show(card, label, ms)   card: the element that asks (it is given the class pd-askcard and put in the column under the row); ms: the time to answer, for the ring
//   ask.hide()                  the question is over (answered, refused, timed out)
//   chips() -> the row's own box for these buttons (the telephone is in it too);  busyElse(me) -> something other than the card `me` is open;  originOf(chip, card): the card grows out of its button
// Events on window: 'pd-ask-card' (detail: the card that opened; the others fold), 'pd-ask-ring' (a question began to ring), 'pd-ask-free' (a question ended), and the menu's 'pd-hud-card' and the list's 'pd-online-card' fold a card too.
import { zone } from './hud.js';

const BAR = ':root:has(#pd-ui[data-st=play] .pd-bar.hud-open)';
const CSS = `
.hz-social { --S: calc(50px * var(--ui-z, 1) / var(--tk, 1)); }
#pd-chips { position: absolute; top: 0; left: calc(var(--S) * 1.12 * var(--n, 1)); display: flex; align-items: flex-start; gap: calc(var(--S) * .12); pointer-events: none; transition: left .3s ease, top .3s ease, transform .46s cubic-bezier(.3, 1.45, .45, 1); }
.hz-social:has(.mpx.on) #pd-chips { --n: 2; }
.hz-social:has(.mpx.on:not(.t-wait, .t-full, .t-done, .t-off, .t-drop) .mpx-talk:not(.idle)) #pd-chips { --n: 3; }
.hz-social:has(.mpx.list) #pd-chips { left: calc(var(--S) * 2.36 + (var(--bar-w) - 56px * var(--ui-z, 1)) / var(--tk, 1)); }
${BAR} #pd-chips { transform: translateX(calc((var(--bar-w) - 50px * var(--ui-z, 1)) / var(--tk, 1))); }
:root:has(#pd-ui[data-st=play] .pd-bar.hud-open.open) #pd-chips { transform: translateX(calc((max(var(--bar-w), min(340px, calc(var(--vw, 1vw) * 50) - 14px) * var(--ui-z, 1) * var(--bk, 1)) - 50px * var(--ui-z, 1)) / var(--tk, 1))); }   /* the card opened wide: as the Online row (src/online/panel.js) */
@media (max-width: 600px) {   /* a phone held upright: no room beside an open card, the buttons ring under it. Wider, a phone on its side included, they stay on the row beside the Online button, which steps right of the card too (the owner, 10 Dec 2026) */
  ${BAR} #pd-chips { transform: none; left: 0; top: calc(118px * var(--ui-z, 1) / var(--tk, 1)); }
}
@media (max-width: 960px) {
  .hz-social:has(.mpx.list) #pd-chips { left: calc(var(--S) * 1.12); top: calc(var(--mpx-h, 200px) + 6px); }
}
.pd-chip { position: relative; flex: none; width: var(--S); height: var(--S); margin: 0; padding: 0; border: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: var(--capsule, rgba(13,7,10,.8)); box-shadow: 0 2px 10px rgba(0,0,0,.3); color: #fff; cursor: pointer; pointer-events: auto; touch-action: manipulation; -webkit-appearance: none; appearance: none; -webkit-tap-highlight-color: transparent;
  transition: transform .4s cubic-bezier(.3, 1.6, .5, 1), width .25s ease, margin .25s ease, visibility 0s, background .15s, color .15s; }
.pd-chip:not(.on), #pd-chips #pd-phone:not(.on) { width: 0; margin-right: calc(var(--S) * -.12); visibility: hidden; transform: scale(0); transition: transform .2s ease-in, width .2s ease .1s, margin .2s ease .1s, visibility 0s .3s; }
.pd-chip .ic { width: 44%; height: 44%; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; transform-origin: 50% 60%; }
.pd-chip .tm { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: #f5a9c9; stroke-width: 3; transform: rotate(-90deg); pointer-events: none; }
.pd-chip .tm.run circle { animation: pd-chipring linear forwards; }
@keyframes pd-chipring { to { stroke-dashoffset: 100; } }
.pd-chip.on:not(.open) .ic { animation: pd-phshake .9s ease-in-out infinite; }
.pd-chip.on:not(.open)::after { content: ''; position: absolute; inset: 0; border-radius: 50%; animation: pd-callring 1.1s ease-out infinite; }
.pd-chip.open { background: #e8559a; color: #0d0709; }
.pd-chip:focus { outline: none; }
html.pd-paused .pd-chip, html.pd-paused .pd-askcard { visibility: hidden !important; }
.hz-social .pd-askcard { position: absolute; top: auto; left: auto; right: auto; bottom: auto; margin: 0; width: 300px; max-width: 100%; box-sizing: border-box; pointer-events: auto; transform-origin: var(--ox, 50%) var(--oy, -30px); }
html.touch .hz-social .pd-askcard { width: 232px; }
.hz-social .pd-askcard:not(.open), .hz-social .pd-askcard:not(.on) { transform: scale(.1); opacity: 0; visibility: hidden; pointer-events: none; transition: transform .2s cubic-bezier(.5, 0, .8, .4), opacity .15s, visibility 0s .2s; }
.hz-social .pd-askcard.open { position: relative; }
.hz-social .pd-askcard.on.open { visibility: visible; transform: none; opacity: 1; transition: transform .5s cubic-bezier(.3, 1.5, .45, 1), opacity .15s, visibility 0s; }
.hz-social:has(.pd-askcard.on.open) :is(.mpx-feed, .mpx-msg) { display: none; }
@media (prefers-reduced-motion: reduce) { #pd-chips, .pd-chip, .hz-social .pd-askcard { transition: none !important; } .pd-chip .ic, .pd-chip::after { animation: none !important; } }
`;
let styled = false, box = null, watch = null;
const ready = new Set();   // the questions that are up

export function chips() {
  const z = zone('social'); if (!z) return null;
  if (!styled) { styled = true; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  if (!box) { box = document.createElement('div'); box.id = 'pd-chips'; }
  if (box.parentNode !== z) z.appendChild(box);
  if (!watch) { const m = document.querySelector('.mpx-box'); if (m && typeof ResizeObserver === 'function') { watch = new ResizeObserver(() => z.style.setProperty('--mpx-h', m.offsetHeight + 'px')); watch.observe(m); } }   // (where the buttons go under an open list on a narrow screen)
  return box;
}
export function busyElse(me) {
  for (const e of document.querySelectorAll('#pd-ui[data-st=play] .pd-bar.hud-open, .mpx.list, #pd-call.on.open, .pd-askcard.on.open')) if (e !== me) return true;
  return false;
}
export function originOf(chip, card) {
  const b = chip.parentNode === box ? box : null;
  // Read both axes before changing either CSS variable.
  const x = chip.offsetLeft + (b ? b.offsetLeft : 0) + chip.offsetWidth / 2 - card.offsetLeft;
  const y = chip.offsetTop + (b ? b.offsetTop : 0) + chip.offsetHeight / 2 - card.offsetTop;
  card.style.setProperty('--ox', x + 'px');
  card.style.setProperty('--oy', y + 'px');
}

export function createAsk({ id, icon }) {
  const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'pd-chip'; chip.id = 'pd-chip-' + id;
  chip.innerHTML = `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><svg class="tm" viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="23.5" pathLength="100" stroke-dasharray="100"/></svg>`;
  const tm = chip.querySelector('.tm'), ring = tm.firstChild;
  let card = null, on = false, opened = false, openT = 0;
  function open(v) {
    if (!card) return; opened = v; card.classList.toggle('open', v); chip.classList.toggle('open', v); chip.setAttribute('aria-expanded', String(v));
    if (v) { originOf(chip, card); dispatchEvent(new CustomEvent('pd-ask-card', { detail: card })); }
  }
  const soon = ms => { clearTimeout(openT); openT = setTimeout(() => { if (on && !opened && !busyElse(card)) open(true); }, ms); };
  let downAt = -1e9;   // on PRESS, like the telephone (src/jobs/call-card.js): the click is for a keyboard Enter only
  const tap = () => { chip.blur(); if (on) { clearTimeout(openT); open(!opened); } };
  chip.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.button > 0) return; downAt = performance.now(); tap(); });
  chip.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - downAt > 700) tap(); });
  chip.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  for (const ev of ['pd-hud-card', 'pd-online-card']) addEventListener(ev, () => { if (on && opened) open(false); });
  addEventListener('pd-ask-card', e => { if (on && opened && e.detail !== card) open(false); });
  addEventListener('pd-ask-free', () => { if (on && !opened) soon(320); });
  function show(el, label, ms, immediate = false) {
    const c = chips(); if (!c) return;
    if (chip.parentNode !== c) c.appendChild(chip);
    card = el; el.classList.add('pd-askcard'); el.classList.remove('open'); if (el.parentNode !== c.parentNode) c.parentNode.prepend(el);
    // Start the chip transition and reset the countdown with one layout.
    tm.classList.remove('run');
    if (ms) ring.style.animationDuration = ms + 'ms';
    void chip.offsetWidth;
    on = true; opened = false; ready.add(chip); el.classList.add('on'); chip.classList.remove('open'); chip.classList.add('on'); chip.setAttribute('aria-label', label || '');
    if (ms) tm.classList.add('run');
    dispatchEvent(new Event('pd-ask-ring'));   // the menu's card and the Online list, if an outside tap has them counting down, close now to make room (src/ui/ui.js, src/online/online.js)
    if (immediate) { clearTimeout(openT); open(true); }
    else soon(380);   // it rings for a moment, then the card comes out of it
  }
  function hide() {
    if (!on) return; on = false; opened = false; clearTimeout(openT); ready.delete(chip); chip.classList.remove('on', 'open');
    const el = card; el.classList.remove('on'); setTimeout(() => { if (!on || card !== el) el.classList.remove('open'); }, 320);   // (the card keeps its place while it goes)
    dispatchEvent(new Event('pd-ask-free'));
  }
  return { chip, show, hide, get on() { return on; }, get opened() { return opened; } };
}
