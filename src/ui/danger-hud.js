// The neighbourhood in the map capsule (src/ui.css #pd-card, the words column #pd-info). Built here and appended by src/police/police.js, which owns the column:
//   #pd-hood  the area's name and, during a chase, its level and the encounter reward
// createDangerHud(car) -> { els: [hood], draw() }; draw() every frame (it only touches the page when something changed). Same on a phone and a desktop.
import { areaAt, covered, dangerAt } from '../city/danger.js';
import { opponentGuide } from '../sciarra/opponent.js';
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
  #pd-hood .ph-n { min-width:0; font-size:12.5px; line-height:1.2; color:#ffb3d4; white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
  #pd-hood .ph-t { display:none; margin-top:3px; font:600 12px/1.15 'Barlow Condensed',sans-serif; color:#ffe09a }
  #pd-hood.ex .ph-t { display:block }
  #pd-hood .ph-t small { display:block; color:#fff; font:inherit }
  @media (max-height: 460px) { #pd-wanted .pw-ico { width: 13px; height: 13px; } #pd-wanted { margin-top: 4px; } #pd-wanted .pw-bar { margin-top: 2px; } }   /* a phone on its side: the rows are a little tighter so that the capsule stays about as tall as the map */
`;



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
  hood.innerHTML = '<div class="ph-n"></div><div class="ph-t" role="status"><span></span><small></small></div>';
  const area = hood.querySelector('.ph-n'), line = hood.querySelector('.ph-t span'), pay = hood.querySelector('small');
  let on = false, name = '', threat = 0, district = 0, english;
  function draw() {
    const shown = !covered();
    if (shown !== on) { on = shown; hood.classList.toggle('on', shown); }
    if (!shown) return;
    const n = townAt(car.x, car.z) || areaAt(car.x, car.z) || 'Palermo';
    if (n !== name) area.textContent = name = n;
    const level = car.onFoot && car.sciarraThreat || 0;
    const localLevel = level ? dangerAt(car.x, car.z) : 0;
    const en = document.documentElement.lang === 'en';
    if (level === threat && localLevel === district && en === english) return;
    threat = level; district = localLevel; english = en;
    hood.classList.toggle('ex', !!level);
    if (!level) { line.textContent = pay.textContent = ''; return; }
    line.textContent = (en ? 'District level ' : 'Livello quartiere ') + localLevel;
    pay.textContent = opponentGuide(level, en).reward;
  }
  return { els: [hood], draw };
}
