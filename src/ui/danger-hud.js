// The neighbourhood in the map capsule (src/ui.css #pd-card, the words column #pd-info). Built here and appended by src/police/police.js, which owns the column:
//   #pd-hood  the area's name and its level as a small number
// createDangerHud(car) -> { els: [hood], draw() }; draw() every frame (it only touches the page when something changed). Same on a phone and a desktop.
import { dangerAt, areaAt, covered } from '../city/danger.js';
import { districtGuide } from '../sciarra/district-guide.js';
import { townAt } from '../city/districts.js';

const CSS = `
  /* one more eye or siren lit (the owner, 22 Nov 2026): the new pip pops and the screen's edge flashes in the row's colour */
  @keyframes pd-pip-pop { 0% { transform: scale(2.4); filter: brightness(2); } 60% { transform: scale(.85); } 100% { transform: scale(1); filter: none; } }
  .pd-pop { animation: pd-pip-pop .55s cubic-bezier(.2,1.6,.4,1) both; }
  #pd-pips-flash { position: fixed; inset: 0; pointer-events: none; z-index: 5; opacity: 0; box-shadow: inset 0 0 0 0 transparent; }
  #pd-pips-flash.on { animation: pd-edge .8s ease-out both; }
  @keyframes pd-edge { 0% { opacity: 0; } 15% { opacity: 1; } 100% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .pd-pop, #pd-pips-flash.on { animation: none; } }
  #pd-hood { display:none; font-family:'Racing Sans One','Barlow Condensed',sans-serif }
  #pd-hood.on { display:block }
  #pd-hood .ph-row { display:flex; align-items:center; justify-content:space-between; gap:6px; margin-top:1px }
  #pd-hood .ph-n { min-width:0; font-size:12.5px; line-height:1.2; color:#ffb3d4; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
  #pd-hood .ph-r { display:flex; gap:3px; align-items:center; flex:none; color:var(--hc) }
  #pd-hood .ph-r i { width:6px; height:6px; border-radius:50%; background:#ffffff35 }
  #pd-hood .ph-r i.lit { background:currentColor }
  #pd-hood .ph-t { display:none; margin-top:3px; font:600 12px/1.15 'Barlow Condensed',sans-serif; color:var(--risk) }
  #pd-hood.ex .ph-t { display:block }
  #pd-hood .ph-t small { display:block; color:#fff; font:inherit }
  @media (max-height: 460px) { #pd-wanted .pw-ico { width: 13px; height: 13px; } #pd-wanted { margin-top: 4px; } #pd-wanted .pw-bar { margin-top: 2px; } }   /* a phone on its side: the rows are a little tighter so that the capsule stays about as tall as the map */
`;

const HOOD_C = ['#9fd39a', '#f2d36b', '#f0a04b', '#ef6a4b', '#ff3b5c'];   // quiet green to ZEN red
const EX_MS = 3000;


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
  hood.innerHTML = `<div class="ph-row"><div class="ph-n"></div><span class="ph-r" role="img">
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M8 1 16 15H0ZM7.2 5h1.6v5H7.2Zm0 6h1.6v1.8H7.2Z"/></svg>
    ${'<i></i>'.repeat(5)}</span></div><div class="ph-t" role="status"><span></span><small></small></div>`;
  const area = hood.querySelector('.ph-n'), scale = hood.querySelector('.ph-r'), dots = scale.querySelectorAll('i');
  const line = hood.querySelector('.ph-t span'), pay = hood.querySelector('small');
  let on = false, name = '', level = 0, english, threat = false, until = 0;
  function draw() {
    const shown = !covered();
    if (shown !== on) { on = shown; hood.classList.toggle('on', shown); }
    if (!shown) return;
    const n = townAt(car.x, car.z) || areaAt(car.x, car.z) || 'Palermo', l = dangerAt(car.x, car.z);
    const en = document.documentElement.lang === 'en';
    const chased = !!(car.onFoot && car.sciarraThreat);
    if (n !== name || l !== level || chased !== threat || en !== english) {
      if (chased || threat) until = 0;
      else if (n !== name || l !== level) until = performance.now() + EX_MS;
      area.textContent = name = n;
      level = l; threat = chased; english = en;
      scale.setAttribute('aria-label', (en ? 'Danger ' : 'Pericolo ') + l + (en ? ' of 5' : ' su 5'));
      dots.forEach((dot,i) => dot.classList.toggle('lit', i < l));
      hood.style.setProperty('--hc', HOOD_C[l-1]);
      const guide = districtGuide(l,en);
      hood.style.setProperty('--risk', guide.colour);
      line.textContent = guide.fight;
      pay.textContent = chased ? guide.reward : '';
      hood.classList.toggle('ex', chased || !!until);
    }
    if (until && performance.now() >= until) {
      until = 0;
      hood.classList.remove('ex');
    }
  }
  return { els: [hood], draw };
}
