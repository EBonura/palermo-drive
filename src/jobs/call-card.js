// The call card: how every job reaches the lapa (src/jobs/mission-director.js). Always the same shape and the same place, the right edge of the screen under the map (the left edge on
// a touch screen). It is a capsule like the rest of the HUD (src/ui.css: the map capsule, the mission card, the gauges): the same dark ground, the same type, the same pink for
// its small words and its bar. The mission's own colour is one thing only: a small pill in the corner that names the type (the owner, 23 Nov 2026: "the mission colour is too
// prominent, it should be in a coloured pill in a corner describing the mission type"). Under it: the face of who is calling, their name, one line of what they say, where it
// is, and what it pays in the wallet's gold, with the two buttons at the bottom. The two buttons under it (src/ui/answer.js) say yes or no; left alone the bar on the refuse button runs out and the card slides away, and nothing is lost.
// Away means not drawn: once it has slid out it is hidden, so no edge of it shows on a phone whose notch pushes the HUD in (the owner saw a sliver of it, 23 Nov 2026).
// The face is the caller's own sprite, cut from the crowd atlas (assets/peds/lpc: atlas.png and index.json): the head, in a round frame like the minimap, drawn large and pixelated.
// createCallCard({ T, eur }) -> { show(o), hide(), update(dt) -> 'yes' | 'gone' | null, on(), picked(), onPick }   ('gone': refused or not answered)
//   show({ ped (a cast id of assets/peds/sprites.js, or the number of one person of the cast), tag (the type's name, for the pill), who, line, where, pay (euro), note (small words beside the pay), col (the kind's colour), secs })
import { esc } from '../core/esc.js';
import { sfx } from '../audio/sfx.js';
import { zone } from '../ui/hud.js';
import { createAnswer } from '../ui/answer.js';
import { chips, busyElse as otherOpen, originOf } from '../ui/hud-ask.js';
import { assetUrl } from '../core/asset-url.js';

const FACE_PX = 27, FACE_TOP = 7, FACE_LEFT = 5.5, CELL_W = 38;   // the face: a square of the top of the front idle cell (the cell is CELL_W wide, the head in its middle)
const COND = "'Barlow Condensed','Arial Narrow',system-ui,sans-serif";
const CSS = `
#pd-call { position: absolute; right: max(10px, env(safe-area-inset-right)); top: 34%; z-index: 6; display: flex; flex-direction: column; gap: 6px; box-sizing: border-box; width: 300px; max-width: 46vw; padding: 9px 14px 14px 12px;
  border: 0; border-radius: 20px; background: var(--capsule, rgba(13,7,10,.8)); box-shadow: 0 2px 10px rgba(0,0,0,.3); color: #fff; text-align: left;
  font-family: ${COND}; pointer-events: auto; visibility: hidden; transform: translateX(calc(100% + 30px + env(safe-area-inset-right, 0px))); transition: transform .28s cubic-bezier(.2,1.2,.4,1), visibility 0s .3s; -webkit-tap-highlight-color: transparent; }
#pd-call.on { visibility: visible; transform: none; transition: transform .28s cubic-bezier(.2,1.2,.4,1), visibility 0s; animation: pd-callring 1.1s ease-out infinite; }
#pd-call.yes { transition: transform .35s ease-in, opacity .35s, visibility 0s .4s; opacity: 0; transform: scale(1.05); animation: none; }
@keyframes pd-callring { 0% { box-shadow: 0 0 0 0 rgba(245,169,201,.7), 0 2px 10px rgba(0,0,0,.3); } 100% { box-shadow: 0 0 0 12px rgba(245,169,201,0), 0 2px 10px rgba(0,0,0,.3); } }
.pc-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 16px; }
.pc-tag { flex: 0 1 auto; min-width: 0; padding: 2px 9px; border-radius: 999px; background: var(--k, #ff3d9a); color: #14090e; font: 700 10px/1.25 ${COND}; letter-spacing: .14em; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pc-tag:empty { display: none; }
.pc-body { display: flex; align-items: center; gap: 11px; }
.pc-face { flex: none; width: ${FACE_PX * 2}px; height: ${FACE_PX * 2}px; border-radius: 50%; background-color: #2a1a22; background-repeat: no-repeat; image-rendering: pixelated; box-shadow: 0 0 0 2px rgba(255,255,255,.16); }
.pc-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.pc-who { font-weight: 700; font-size: 16px; line-height: 1.1; letter-spacing: .05em; text-transform: uppercase; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pc-line { font-weight: 500; font-size: 13px; line-height: 1.15; opacity: .9; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
.pc-where { font-weight: 600; font-size: 11px; line-height: 1.15; letter-spacing: .1em; text-transform: uppercase; opacity: .82; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pc-where:empty { display: none; }
.pc-pay { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 7px; padding-left: ${FACE_PX * 2 + 11}px; font: 400 24px/1 'Racing Sans One','Barlow Condensed',Impact,sans-serif; letter-spacing: .02em; color: #f5d27a; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pc-pay small { font: 600 10px/1 ${COND}; letter-spacing: .14em; text-transform: uppercase; color: #f5a9c9; }
/* on a touch screen the right edge under the map holds the horn, the nitro and the pedals: the card comes in from the left. It stands in the HUD's own left column (the zone
   under the radio bar, where the multiplayer pill and the last things said are, src/ui/hud.js): a part of that column, under whatever is in it, so it can never lie over them. */
html.touch #pd-call { position: relative; right: auto; left: auto; top: auto; margin-top: 6px; width: 232px; max-width: none; padding: 6px 10px 8px; gap: 3px; border-radius: 16px; transform: translateX(calc(-100% - 20px - var(--sl, 10px))); }   /* out past the edge by the column's own inset (--sl holds the notch, src/ui.css) */
html.touch #pd-call.on { transform: none; }
html.touch #pd-call.yes { transform: scale(1.05); }
/* on a computer it is on the right, under the map capsule however tall that is on a short window */
html:not(.touch) #pd-call { top: max(34%, calc(var(--mini, 128px) + 96px)); }
/* the phone's card is short, so that a tape offer under the bar (src/progress/tapes.js) fits above the steering pads as well: what it pays stands on the pill's row */
html.touch #pd-call { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px 8px; align-items: center; }
html.touch .pc-top { grid-area: 1 / 1; } html.touch .pc-pay { grid-area: 1 / 2; }
html.touch .pc-body, html.touch .pa { grid-column: 1 / -1; }
html.touch #pd-call .pa button { min-height: 38px; }
html.touch .pc-face { width: 44px; height: 44px; } html.touch .pc-body { gap: 9px; }
html.touch .pc-who { font-size: 14px; } html.touch .pc-line { font-size: 11px; } html.touch .pc-where { font-size: 10px; } html.touch .pc-pay { font-size: 18px; padding-left: 0; justify-content: flex-end; }
/* the pill keeps its whole word and the small \"cchiù i manci\" goes under the amount, so neither is cut (the owner, 5 Dec 2026) */
html.touch .pc-tag { flex: none; max-width: none; overflow: visible; }
html.touch .pc-pay { flex-direction: column; flex-wrap: nowrap; align-items: flex-end; gap: 2px; }
html.touch .pc-pay small { font-size: 9px; }
/* the caller's name and the place line take a second line on a phone instead of being cut ("Stazione Notarbartolo · 200…", review of 12 Dec 2026) */
html.touch .pc-who, html.touch .pc-where { white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
html.touch .pc-where:empty { display: none; }
@media (max-height: 340px) { html.touch .pc-who { -webkit-line-clamp: 1; } html.touch .pc-line { -webkit-line-clamp: 2; } }   /* a 320 px tall phone has room for one extra line above the steering pads, and the place line gets it */
/* an answered card stays for the buttons' own animation (src/ui/answer.js), then goes: a yes fades up, a no slides back out */
#pd-call.yes:has(.pa.pick-yes) { transition: transform .3s ease-in .45s, opacity .3s .45s, visibility 0s .8s; }
#pd-call:not(.on):has(.pa.pick-no) { transition: transform .28s ease-in .42s, visibility 0s .72s; }
@media (prefers-reduced-motion: reduce) { #pd-call.on { animation: none; } }
/* The call is a telephone (the owner, 7 Dec 2026): a round button of the family top left (the menu's, Online's, the megaphone), there only while somebody calls. It rings and shakes, and the ring
   around it runs out with the time left to answer. With nothing else open the card springs out of it, under the row of buttons, on a computer as on a phone (it used to stand at the right edge);
   with the menu's card or the Online list open the telephone only rings, and a tap on it opens the call. One card at a time. */
.hz-social { --S: calc(50px * var(--ui-z, 1) / var(--tk, 1)); }
#pd-phone { position: relative; flex: none; width: var(--S); height: var(--S); margin: 0; padding: 0; border: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: var(--capsule, rgba(13,7,10,.8)); box-shadow: 0 2px 10px rgba(0,0,0,.3); color: #fff; cursor: pointer; pointer-events: auto; touch-action: manipulation; -webkit-appearance: none; appearance: none; -webkit-tap-highlight-color: transparent;
  visibility: hidden; transform: scale(0); transition: transform .2s ease-in, visibility 0s .2s, left .3s ease, top .3s ease; }
#pd-phone.on { visibility: visible; transform: none; transition: transform .4s cubic-bezier(.3, 1.6, .5, 1), visibility 0s, left .3s ease, top .3s ease, background .15s, color .15s; }
#pd-phone .ph { width: 44%; height: 44%; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; transform-origin: 50% 60%; }
#pd-phone .tm { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke: #f5a9c9; stroke-width: 3; transform: rotate(-90deg); pointer-events: none; }
#pd-phone.on:not(.open) .ph { animation: pd-phshake .9s ease-in-out infinite; }
@keyframes pd-phshake { 0%, 50%, 100% { transform: rotate(0); } 8%, 24%, 40% { transform: rotate(-18deg); } 16%, 32% { transform: rotate(18deg); } }
#pd-phone.on:not(.open)::after { content: ''; position: absolute; inset: 0; border-radius: 50%; animation: pd-callring 1.1s ease-out infinite; }
#pd-phone.open { background: #e8559a; color: #0d0709; }
#pd-phone:focus { outline: none; }
html.pd-paused #pd-phone { visibility: hidden !important; }
@media (max-width: 960px) {   /* no room beside an open card: the telephone rings under it */
  /* (the telephone is on the row's box of buttons, src/ui/hud-ask.js, which goes under the card) */
}
.hz-social #pd-call, html.touch .hz-social #pd-call { position: absolute; right: auto; left: auto; top: auto !important; margin: 0; max-width: 100%; transform-origin: var(--ox, 50%) var(--oy, -30px); transform: scale(.1); opacity: 0; visibility: hidden; animation: none;
  transition: transform .2s cubic-bezier(.5, 0, .8, .4), opacity .15s, visibility 0s .2s; }
.hz-social #pd-call.open, html.touch .hz-social #pd-call.open { position: relative; }
.hz-social #pd-call:not(.on.open) { pointer-events: none; }   /* folding into the telephone, its buttons pass under the finger that folded it: they take no press then */
.hz-social #pd-call.on.open, html.touch .hz-social #pd-call.on.open { visibility: visible; transform: none; opacity: 1; transition: transform .5s cubic-bezier(.3, 1.5, .45, 1), opacity .15s, visibility 0s; }
.hz-social #pd-call.yes.open { visibility: visible; transition: transform .3s ease-in .45s, opacity .3s .45s, visibility 0s .8s; }
.hz-social #pd-call.open:not(.on):not(.yes):has(.pa.pick-no) { visibility: visible; transition: transform .25s ease-in .42s, opacity .2s .47s, visibility 0s .7s; }   /* a no shakes its head first, then the card goes back into the telephone (it vanished at once: the owner, 8 Dec 2026) */
.hz-social:has(#pd-call.on.open) :is(.mpx-feed, .mpx-msg) { display: none; }
@media (prefers-reduced-motion: reduce) { #pd-phone, .hz-social #pd-call { transition: none !important; } #pd-phone .ph, #pd-phone::after { animation: none !important; } }
`;

export function createCallCard({ T, eur }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'pd-call'; el.setAttribute('role', 'group');
  el.innerHTML = `<span class="pc-top"><span class="pc-tag"></span></span><span class="pc-body"><span class="pc-face"></span><span class="pc-txt"><span class="pc-who"></span><span class="pc-line"></span><span class="pc-where"></span></span></span><span class="pc-pay"></span>`;
  // where it stands: on a touch screen in the HUD's left column (zone 'social'; that zone is laid out bottom up, so the first child is the lowest: under the players pill and the
  // talk), else on the HUD itself, at the right edge. Looked at each time it rings: the touch class may come after this is made.
  const hudEl = document.getElementById('hud') || document.body;
  // (7 Dec 2026: on a computer too it is in that column, under the row of round buttons, and its telephone is on that row)
  const phone = document.createElement('button'); phone.id = 'pd-phone'; phone.type = 'button';
  phone.innerHTML = '<svg class="ph" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/></svg><svg class="tm" viewBox="0 0 50 50" aria-hidden="true"><circle cx="25" cy="25" r="23.5" pathLength="100" stroke-dasharray="100"/></svg>';
  const ringLeft = phone.querySelector('circle');
  function place() { const to = zone('social') || hudEl; if (el.parentNode !== to || to.firstChild !== el) to.prepend(el); const row = chips() || to; if (phone.parentNode !== row) row.prepend(phone); }   // (the telephone first on the row's box, src/ui/hud-ask.js)
  place();
  // open: the card is out; else only the telephone rings. Something else open (the menu's card, a tape's offer, the Online list) keeps it to the telephone until a tap on it.
  let opened = false, openT = 0, total = 9, spent = 0, boxH = -1;
  const busyElse = () => otherOpen(el);
  function open(v) {
    opened = v; el.classList.toggle('open', v); phone.classList.toggle('open', v); phone.setAttribute('aria-expanded', String(v));
    if (v) { originOf(phone, el); dispatchEvent(new CustomEvent('pd-ask-card', { detail: el })); }
  }
  // The telephone answers on PRESS, like the answer's buttons (src/ui/answer.js): a click can go missing on a phone (another finger on a steering pad, the double-tap guard of
  // src/ui/mobile.js), and then a card once folded could not be opened again while it still rang (the owner, 10 Dec 2026). The click stays for a keyboard Enter only.
  let downAt = -1e9;
  const tap = () => { phone.blur(); if (on) { clearTimeout(openT); open(!opened); } };
  phone.addEventListener('pointerdown', e => { e.stopPropagation(); if (e.button > 0) return; downAt = performance.now(); tap(); });
  phone.addEventListener('click', e => { e.stopPropagation(); if (performance.now() - downAt > 700) tap(); });
  phone.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  for (const ev of ['pd-hud-card', 'pd-online-card']) addEventListener(ev, () => { if (on && opened) open(false); });
  addEventListener('pd-ask-card', e => { if (on && opened && e.detail !== el) open(false); });   // another question's card opened (src/ui/hud-ask.js)
  addEventListener('pd-ask-free', () => { if (on && !opened) { clearTimeout(openT); openT = setTimeout(() => { if (on && !opened && !busyElse()) open(true); }, 320); } });   // the question that was open is over: this one's turn   // another card opened: back to the telephone
  const q = c => el.querySelector(c), face = q('.pc-face');
  const ans = createAnswer({ T, rank: 2, onPick: () => api.onPick?.() }); el.appendChild(ans.el);   // the jobs' call has the keys when a tape offer is up as well (src/progress/tapes.js)
  let on = false;

  // the faces: the atlas index, fetched once, the first time a call rings
  let index = null, asked = false, wantPed = null;
  const base = assetUrl('peds/lpc/');
  function paint(ped) {
    wantPed = ped;
    if (!index) { if (!asked) { asked = true; fetch(base + 'index.json').then(r => r.json()).then(j => { index = j; paint(wantPed); }).catch(() => {}); } face.style.backgroundImage = 'none'; return; }
    const e = (typeof ped === 'number' ? index.entries[ped] : index.entries.find(x => x.id === ped)) || index.entries.find(x => x.id === 'suit'), cell = e && e.cells[0];   // a number: that very person of the cast (the entries are in the cast's order)
    if (cell === undefined) { face.style.backgroundImage = 'none'; return; }
    const k = face.offsetWidth / FACE_PX || 2, cx = (cell % index.cols) * index.cell[0] + FACE_LEFT * index.cell[0] / CELL_W, cy = Math.floor(cell / index.cols) * index.cell[1] + FACE_TOP;
    face.style.backgroundImage = `url(${base}${typeof __PD_ATLAS__ === 'undefined' ? 'atlas.png' : __PD_ATLAS__})`; face.style.backgroundSize = `${index.atlas[0] * k}px ${index.atlas[1] * k}px`; face.style.backgroundPosition = `${-cx * k}px ${-cy * k}px`;
  }

  function show(o) {
    place(); void el.offsetWidth;   // (in its place before it slides in)
    el.style.setProperty('--k', o.col || '#ff3d9a'); el.classList.remove('yes');
    q('.pc-tag').textContent = o.tag || ''; q('.pc-who').textContent = o.who || ''; q('.pc-line').textContent = o.line || ''; q('.pc-where').textContent = o.where || '';
    q('.pc-pay').innerHTML = o.pay == null ? '' : esc(eur(o.pay)) + (o.note ? `<small>${esc(o.note)}</small>` : '');   // (a circle's card tells no pay)
    el.setAttribute('aria-label', `${o.who}: ${o.line}${o.pay == null ? '' : ' ' + eur(o.pay)}`);
    paint(o.ped);
    ans.show({ yes: T('Arrispunni', 'Answer'), no: T('No mi siḍḍia', 'Not now'), secs: o.secs || 9 }); on = true; el.classList.add('on'); sfx('ring');
    total = o.secs || 9; spent = 0; ringLeft.style.strokeDashoffset = '0'; phone.setAttribute('aria-label', el.getAttribute('aria-label')); el.classList.remove('open'); open(false); phone.classList.add('on');
    dispatchEvent(new Event('pd-ask-ring'));   // the menu's card and the Online list, if an outside tap has them counting down, close now to make room (src/ui/ui.js, src/online/online.js)
    clearTimeout(openT); openT = setTimeout(() => { if (on && !opened && !busyElse()) open(true); }, 380);   // it rings for a moment, then the card comes out of it
  }
  function hide() { on = false; ans.hide(); el.classList.remove('on'); phoneOff(); }
  function phoneOff() { clearTimeout(openT); opened = false; phone.classList.remove('on', 'open'); setTimeout(() => dispatchEvent(new Event('pd-ask-free')), 0); setTimeout(() => { if (!on) el.classList.remove('open'); }, 900); }   // (the card keeps its place while it goes)
  // -> 'yes' once when answered, 'gone' once when refused or the time ran out, else null
  function update(dt) {
    if (!on) return null;
    const r = ans.update(dt);
    spent += dt; ringLeft.style.strokeDashoffset = String(Math.min(100, 100 * spent / total));
    { const b = document.querySelector('.mpx.list .mpx-box'), h = b ? b.offsetHeight : 0; if (h !== boxH) { boxH = h; el.parentNode?.style?.setProperty('--mpx-h', h + 'px'); } }   // (where the telephone goes under an open list on a narrow screen)
    if (r === 'yes') { on = false; el.classList.add('yes'); el.classList.remove('on'); phoneOff(); return 'yes'; }
    if (r) { hide(); return 'gone'; }
    return null;
  }
  const api = { show, hide, update, on: () => on, picked: () => ans.picked(), onPick: null };   // onPick: set by the director, told when a button is pressed (src/jobs/mission-director.js)
  return api;
}
