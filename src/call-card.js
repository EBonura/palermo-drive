// The call card: how every job reaches the lapa (src/mission-director.js). Always the same shape and the same place, the right edge of the screen under the map (the left edge on
// a touch screen). It is a capsule like the rest of the HUD (src/ui.css: the map capsule, the mission card, the gauges): the same dark ground, the same type, the same pink for
// its small words and its bar. The mission's own colour is one thing only: a small pill in the corner that names the type (the owner, 23 Nov 2026: "the mission colour is too
// prominent, it should be in a coloured pill in a corner describing the mission type"). Under it: the face of who is calling, their name, one line of what they say, where it
// is, and what it pays in the wallet's gold, with the two buttons at the bottom. The two buttons under it (src/answer.js) say yes or no; left alone the bar on the refuse button runs out and the card slides away, and nothing is lost.
// Away means not drawn: once it has slid out it is hidden, so no edge of it shows on a phone whose notch pushes the HUD in (the owner saw a sliver of it, 23 Nov 2026).
// The face is the caller's own sprite, cut from the crowd atlas (assets/peds/lpc: atlas.png and index.json): the head, in a round frame like the minimap, drawn large and pixelated.
// createCallCard({ T, eur }) -> { show(o), hide(), update(dt) -> 'yes' | 'gone' | null, on() }   ('gone': refused or not answered)
//   show({ ped (a cast id of assets/peds/sprites.js, or the number of one person of the cast), tag (the type's name, for the pill), who, line, where, pay (euro), note (small words beside the pay), col (the kind's colour), secs })
import { esc } from './esc.js';
import { sfx } from './sfx.js';
import { zone } from './hud.js';
import { createAnswer } from './answer.js';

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
.pc-line { font-weight: 500; font-size: 13px; line-height: 1.15; opacity: .9; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pc-where { font-weight: 600; font-size: 11px; line-height: 1.15; letter-spacing: .1em; text-transform: uppercase; opacity: .82; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pc-where:empty { display: none; }
.pc-pay { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 7px; padding-left: ${FACE_PX * 2 + 11}px; font: 400 24px/1 'Racing Sans One','Barlow Condensed',Impact,sans-serif; letter-spacing: .02em; color: #f5d27a; white-space: nowrap; font-variant-numeric: tabular-nums; }
.pc-pay small { font: 600 10px/1 ${COND}; letter-spacing: .14em; text-transform: uppercase; color: #f5a9c9; }
/* on a touch screen the right edge under the map holds the horn, the nitro and the pedals: the card comes in from the left. It stands in the HUD's own left column (the zone
   under the radio bar, where the multiplayer pill and the last things said are, src/hud.js): a part of that column, under whatever is in it, so it can never lie over them. */
html.touch #pd-call { position: relative; right: auto; left: auto; top: auto; margin-top: 6px; width: 232px; max-width: none; padding: 6px 10px 8px; gap: 3px; border-radius: 16px; transform: translateX(calc(-100% - 20px - var(--sl, 10px))); }   /* out past the edge by the column's own inset (--sl holds the notch, src/ui.css) */
html.touch #pd-call.on { transform: none; }
html.touch #pd-call.yes { transform: scale(1.05); }
/* on a computer it is on the right, under the map capsule however tall that is on a short window */
html:not(.touch) #pd-call { top: max(34%, calc(var(--mini, 128px) + 96px)); }
/* the phone's card is short, so that a tape offer under the bar (src/tapes.js) fits above the steering pads as well: what it pays stands on the pill's row */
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
/* an answered card stays for the buttons' own animation (src/answer.js), then goes: a yes fades up, a no slides back out */
#pd-call.yes:has(.pa.pick-yes) { transition: transform .3s ease-in .45s, opacity .3s .45s, visibility 0s .8s; }
#pd-call:not(.on):has(.pa.pick-no) { transition: transform .28s ease-in .42s, visibility 0s .72s; }
@media (prefers-reduced-motion: reduce) { #pd-call.on { animation: none; } }
`;

export function createCallCard({ T, eur }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'pd-call'; el.setAttribute('role', 'group');
  el.innerHTML = `<span class="pc-top"><span class="pc-tag"></span></span><span class="pc-body"><span class="pc-face"></span><span class="pc-txt"><span class="pc-who"></span><span class="pc-line"></span><span class="pc-where"></span></span></span><span class="pc-pay"></span>`;
  // where it stands: on a touch screen in the HUD's left column (zone 'social'; that zone is laid out bottom up, so the first child is the lowest: under the players pill and the
  // talk), else on the HUD itself, at the right edge. Looked at each time it rings: the touch class may come after this is made.
  const hudEl = document.getElementById('hud') || document.body;
  function place() { const z = document.documentElement.classList.contains('touch') ? zone('social') : null, to = z || hudEl; if (el.parentNode !== to || (z && z.firstChild !== el)) { if (z) z.prepend(el); else to.appendChild(el); } }
  place();
  const q = c => el.querySelector(c), face = q('.pc-face');
  const ans = createAnswer({ T, rank: 2 }); el.appendChild(ans.el);   // the jobs' call has the keys when a tape offer is up as well (src/tapes.js)
  let on = false;

  // the faces: the atlas index, fetched once, the first time a call rings
  let index = null, asked = false, wantPed = null;
  const base = new URL('../assets/peds/lpc/', import.meta.url).href;
  function paint(ped) {
    wantPed = ped;
    if (!index) { if (!asked) { asked = true; fetch(base + 'index.json').then(r => r.json()).then(j => { index = j; paint(wantPed); }).catch(() => {}); } face.style.backgroundImage = 'none'; return; }
    const e = (typeof ped === 'number' ? index.entries[ped] : index.entries.find(x => x.id === ped)) || index.entries.find(x => x.id === 'suit'), cell = e && e.cells[0];   // a number: that very person of the cast (the entries are in the cast's order)
    if (cell === undefined) { face.style.backgroundImage = 'none'; return; }
    const k = face.offsetWidth / FACE_PX || 2, cx = (cell % index.cols) * index.cell[0] + FACE_LEFT * index.cell[0] / CELL_W, cy = Math.floor(cell / index.cols) * index.cell[1] + FACE_TOP;
    face.style.backgroundImage = `url(${base}atlas.png)`; face.style.backgroundSize = `${index.atlas[0] * k}px ${index.atlas[1] * k}px`; face.style.backgroundPosition = `${-cx * k}px ${-cy * k}px`;
  }

  function show(o) {
    place(); void el.offsetWidth;   // (in its place before it slides in)
    el.style.setProperty('--k', o.col || '#ff3d9a'); el.classList.remove('yes');
    q('.pc-tag').textContent = o.tag || ''; q('.pc-who').textContent = o.who || ''; q('.pc-line').textContent = o.line || ''; q('.pc-where').textContent = o.where || '';
    q('.pc-pay').innerHTML = o.pay == null ? '' : esc(eur(o.pay)) + (o.note ? `<small>${esc(o.note)}</small>` : '');   // (a circle's card tells no pay)
    el.setAttribute('aria-label', `${o.who}: ${o.line}${o.pay == null ? '' : ' ' + eur(o.pay)}`);
    paint(o.ped);
    ans.show({ yes: T('Arrispunni', 'Answer'), no: T('No mi siḍḍia', 'Not now'), secs: o.secs || 9 }); on = true; el.classList.add('on'); sfx('ring');
  }
  function hide() { on = false; ans.hide(); el.classList.remove('on'); }
  // -> 'yes' once when answered, 'gone' once when refused or the time ran out, else null
  function update(dt) {
    if (!on) return null;
    const r = ans.update(dt);
    if (r === 'yes') { on = false; el.classList.add('yes'); el.classList.remove('on'); return 'yes'; }
    if (r) { hide(); return 'gone'; }
    return null;
  }
  return { show, hide, update, on: () => on };
}
