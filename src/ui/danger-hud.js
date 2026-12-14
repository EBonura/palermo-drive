// The neighbourhood in the map capsule (src/ui.css #pd-card, the words column #pd-info). Built here and appended by src/police/police.js, which owns the column:
//   #pd-hood  the area's name and its level as a small number
// createDangerHud(car) -> { els: [hood], draw() }; draw() every frame (it only touches the page when something changed). Same on a phone and a desktop.
import { dangerAt, areaAt, covered } from '../city/danger.js';
import { DISTRICTS } from '../sciarra/sfida-rules.js';
import { perks, winPay } from '../sciarra/skills.js';
import { townAt } from '../city/districts.js';

const CSS = `
  /* one more eye or siren lit (the owner, 22 Nov 2026): the new pip pops and the screen's edge flashes in the row's colour */
  @keyframes pd-pip-pop { 0% { transform: scale(2.4); filter: brightness(2); } 60% { transform: scale(.85); } 100% { transform: scale(1); filter: none; } }
  .pd-pop { animation: pd-pip-pop .55s cubic-bezier(.2,1.6,.4,1) both; }
  #pd-pips-flash { position: fixed; inset: 0; pointer-events: none; z-index: 5; opacity: 0; box-shadow: inset 0 0 0 0 transparent; }
  #pd-pips-flash.on { animation: pd-edge .8s ease-out both; }
  @keyframes pd-edge { 0% { opacity: 0; } 15% { opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pd-pop, #pd-pips-flash.on { animation: none; } }
  /* the area with its danger diamonds (row 2, plus for a few seconds after the area changes the words "neighbourhood danger") are parts of the map capsule, src/ui.css */
  #pd-hood { display: none; flex-direction: column; font-family: 'Racing Sans One','Barlow Condensed',Impact,sans-serif; }
  #pd-hood.on { display: flex; }
  #pd-hood .ph-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-top: 1px; }
  #pd-hood .ph-n { min-width: 0; font-size: 12.5px; letter-spacing: .05em; line-height: 1.2; color: #ffb3d4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #pd-hood .ph-t { display: none; margin-top: 1px; font: 600 10px/1.1 'Barlow Condensed', system-ui, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #d9c3cd; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #pd-hood.walk .ph-t { display: block; white-space: pre-line; font-size: 11px; letter-spacing: .02em; color: var(--hc); }
  #pd-hood.ex .ph-t { display: block; }
  #pd-hood .ph-r { display: flex; align-items: center; gap: 5px; flex: 0 0 auto; }
  #pd-hood .ph-k { font: 600 10px/1 'Barlow Condensed', system-ui, sans-serif; letter-spacing: .04em; color: #d9c3cd; }   /* the number's name stays beside it after the long label fades */
  #pd-hood .ph-lv { min-width: 11px; padding: 0 3px; border-radius: 5px; font: 700 9px/12px 'Barlow Condensed', system-ui, sans-serif; text-align: center; color: var(--hc, #f5a9c9); box-shadow: inset 0 0 0 1px rgba(255,255,255,.3); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--hc, #f5a9c9) 55%, transparent); }   /* the area's level, 1..5: a quiet outlined number in the area's tint, the diamonds beside it carry the colour */
    font-family: 'Racing Sans One','Barlow Condensed',Impact,sans-serif; color: #fff; }   /* the same shape as the police row under it; no rule above it, its own bar is the line */
  @media (max-height: 460px) { #pd-wanted .pw-ico { width: 13px; height: 13px; } #pd-wanted { margin-top: 4px; } #pd-wanted .pw-bar { margin-top: 2px; } }   /* a phone on its side: the rows are a little tighter so that the capsule stays about as tall as the map */
`;

const HOOD_C = ['#9fd39a', '#f2d36b', '#f0a04b', '#ef6a4b', '#ff3b5c'];   // quiet green to ZEN red
const EX_MS = 5000;   // "neighbourhood danger" is spelt out for this long after the area changes, then only the diamonds stay

// the pop and the edge flash, shared with the police row (src/police/police.js)
let flashEl = null;
export function popPips(pips, from, to, color) {   // one forced reflow for all the pips and the flash (each had its own: 10 to 50 ms at a 4x CPU slowdown with the HUD's :has() rules)
  if (!flashEl) { flashEl = document.createElement('div'); flashEl.id = 'pd-pips-flash'; document.body.appendChild(flashEl); }
  for (let i = Math.max(0, from); i < to; i++) { const p = pips[i]; if (p) p.classList.remove('pd-pop'); }
  flashEl.style.boxShadow = `inset 0 0 70px 14px ${color}`; flashEl.classList.remove('on');
  void flashEl.offsetWidth;
  for (let i = Math.max(0, from); i < to; i++) { const p = pips[i]; if (p) p.classList.add('pd-pop'); }
  flashEl.classList.add('on');
}
export function createDangerHud(car) {
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const hood = document.createElement('div'); hood.id = 'pd-hood';
  hood.innerHTML = '<div class="ph-row"><div class="ph-n"></div><span class="ph-r"><small class="ph-k"></small><span class="ph-lv"></span></span></div><div class="ph-t"></div>';
  const elK = hood.querySelector('.ph-k'), elN = hood.querySelector('.ph-n'), elLv = hood.querySelector('.ph-lv'), elT = hood.querySelector('.ph-t');
  let on = null, name = '', lv = -1, lang = '', ex = 0;
  let foot = false, refresh = 0;
  function draw() {
    const shown = !covered();
    if (shown !== on) { on = shown; hood.classList.toggle('on', shown); }
    if (!shown) return;
    const n = townAt(car.x, car.z) || areaAt(car.x, car.z) || 'Palermo', l = dangerAt(car.x, car.z);
    if (n !== name) { name = n; elN.textContent = n; ex = performance.now() + EX_MS; hood.classList.add('ex'); }
    else if (ex && performance.now() > ex) { ex = 0; hood.classList.remove('ex'); }
    const lg = document.documentElement.lang === 'en' ? 'en' : 'it';
    const walking = !!car.onFoot;
    if (walking !== foot || lg !== lang || l !== lv || (walking && performance.now() >= refresh)) {
      foot = walking;
      hood.classList.toggle('walk', foot);
      let text = lg === 'en' ? 'Neighbourhood danger' : 'Pericolosità quartiere';
      if (foot) {
        refresh = performance.now() + 1500;
        const rec = DISTRICTS[l - 1]?.recommended || 1, own = perks().lv;
        const bonus = winPay(1, l) - winPay(1);
        const warn = own < rec ? (lg === 'en' ? 'Bring a cousin!' : 'Chiama tò cucì!') : (lg === 'en' ? 'Ready!' : 'Fatti sutta!');
        text = (lg === 'en' ? 'You ' : 'Tu ') + own.toFixed(1) + (lg === 'en' ? ' · Suggested ' : ' · Liv. cuns. ') + rec + '\n' + warn + (bonus ? ' +€' + bonus : '');
      }
      if (elT.textContent !== text) elT.textContent = text;
    }
    if (lg !== lang) { lang = lg; elK.textContent = lg === 'en' ? 'Danger' : 'Pirìculu'; }
    if (l !== lv) { lv = l; elLv.textContent = l; hood.style.setProperty('--hc', HOOD_C[l - 1] || HOOD_C[0]); }
  }
  return { els: [hood], draw };
}
