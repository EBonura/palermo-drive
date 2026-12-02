// The neighbourhood in the map capsule (src/ui.css #pd-card, the words column #pd-info). Two parts, built here and appended by src/police.js, which owns the column:
//   #pd-hood  the area's name and its level as a small number
//   #pd-gang  under it, from the first damage in the area: the twin of the police row (#pd-wanted, src/police.js): an eye, the words of the stage, five eyes that open as the
//             area's score rises (src/danger.js) and a bar: the score, or in the hunt (five eyes) the countdown, in red
// createDangerHud(car) -> { els: [hood, gang], draw() }; draw() every frame (it only touches the page when something changed). Same on a phone and a desktop.
import { dangerAt, areaAt, covered, trouble, TUNE } from './danger.js';
import { townAt } from './districts.js';
import { createPipMeter } from './hud.js';


// the words of the gang row, by stage: DRAFT Palermitan for the owner to correct, then the English (one language at a time, src/lang.js)
const WORDS = {
  1: ['TI SINTIERU…', 'THEY HEARD YOU…'],
  2: ['TI STANNU TALIANNU…', 'THEY\'RE WATCHING YOU…'],
  3: ['TI STANNU CIRCANNU!', 'THEY\'RE HUNTING YOU!'],
  4: ['NIESCI RU QUAITTIARI!', 'GET OUT OF THE QUARTER!'],
  safe: ['TI SAIBBASTI!', 'YOU MADE IT!'],
};
const HOOD_C = ['#9fd39a', '#f2d36b', '#f0a04b', '#ef6a4b', '#ff3b5c'];   // quiet green to ZEN red
const EX_MS = 5000;   // "neighbourhood danger" is spelt out for this long after the area changes, then only the diamonds stay

export function createDangerHud(car) {
  const hood = document.createElement('div'); hood.id = 'pd-hood';
  hood.innerHTML = '<div class="ph-row"><div class="ph-n"></div><span class="ph-r"><span class="ph-lv"></span></span></div><div class="ph-t"></div>';
  const gang = document.createElement('div'); gang.id = 'pd-gang';
  gang.innerHTML = '<svg class="pg-ico" viewBox="0 0 24 24"><path d="M2 12c3-5 7-7 10-7s7 2 10 7c-3 5-7 7-10 7s-7-2-10-7z" fill="none" stroke="#ffc27a" stroke-width="1.8" stroke-linejoin="round"/><circle class="pu" cx="12" cy="12" r="3.2" fill="#ef6a4b"/></svg><div class="pg-t"></div><span class="pg-pips"><i></i><i></i><i></i><i></i><i></i></span><div class="pg-bar"><b></b></div>';
  const elN = hood.querySelector('.ph-n'), elLv = hood.querySelector('.ph-lv'), elT = hood.querySelector('.ph-t');
  const elG = gang.querySelector('.pg-t'), elBar = gang.querySelector('.pg-bar b'), pips = [...gang.querySelectorAll('.pg-pips i')];
  const fillPips = createPipMeter(pips, count => count >= 5 ? 'rgba(255,59,43,.6)' : 'rgba(255,150,60,.5)', 3);
  let on = null, name = '', lv = -1, lang = '', ex = 0, gOn = false, gKey = '', gBar = -1;
  function draw() {
    const shown = !covered();
    if (shown !== on) { on = shown; hood.classList.toggle('on', shown); }
    if (!shown) { if (gOn) { gOn = false; gang.classList.remove('on'); } return; }
    const n = townAt(car.x, car.z) || areaAt(car.x, car.z) || 'Palermo', l = dangerAt(car.x, car.z), tr = trouble();
    if (n !== name) { name = n; elN.textContent = n; ex = performance.now() + EX_MS; hood.classList.add('ex'); }
    else if (ex && performance.now() > ex) { ex = 0; hood.classList.remove('ex'); }
    const lg = document.documentElement.lang === 'en' ? 'en' : 'it';
    if (lg !== lang) { lang = lg; elT.textContent = lg === 'en' ? 'Neighbourhood danger' : 'Pericolosità quartiere'; }
    if (l !== lv) { lv = l; elLv.textContent = l; hood.style.setProperty('--hc', HOOD_C[l - 1] || HOOD_C[0]); }
    // the eyes: 20 points each, so the first one opens with the first damage; the row shows from there, as the police row does from the first siren
    const f = tr.score > 0 ? Math.min(5, Math.ceil(tr.score / (TUNE.max / 5) - 1e-6)) : 0;
    fillPips(f);
    const safe = tr.stage < 3 && tr.safe > 0, row = safe ? 'safe' : f > 0 ? tr.stage : 0;
    if ((row !== 0) !== gOn) { gOn = row !== 0; gang.classList.toggle('on', gOn); }
    if (!gOn) { gKey = ''; return; }
    const key = row + lg;
    if (key !== gKey) { gKey = key; elG.textContent = WORDS[row][lg === 'en' ? 1 : 0]; gang.classList.toggle('hunt', row === 3 || row === 4); gang.classList.toggle('out', row === 4); gang.classList.toggle('safe', row === 'safe'); }
    const bar = Math.round((row === 'safe' ? 1 : tr.stage >= 3 ? 1 - tr.bar : tr.score / TUNE.max) * 100);   // the score, like the police's heat; in the hunt how boxed in you are (full: the fermo)
    if (bar !== gBar) { gBar = bar; elBar.style.width = bar + '%'; }
  }
  return { els: [hood, gang], draw };
}
