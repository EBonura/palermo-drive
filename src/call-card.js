// The call card: how every job reaches the lapa (src/mission-director.js). Always the same shape and the same place, the right edge of the screen under the map (the left edge on
// a touch screen). It is a capsule like the rest of the HUD (src/ui.css: the map capsule, the mission card, the gauges): the same dark ground, the same type, the same pink for
// its small words and its bar. The mission's own colour is one thing only: a small pill in the corner that names the type (the owner, 23 Nov 2026: "the mission colour is too
// prominent, it should be in a coloured pill in a corner describing the mission type"). Under it: the face of who is calling, their name, one line of what they say, where it
// is, and what it pays in the wallet's gold, with a bar that runs out. One tap on it (or Q, or X on a pad) answers; left alone it slides away and nothing is lost.
// Away means not drawn: once it has slid out it is hidden, so no edge of it shows on a phone whose notch pushes the HUD in (the owner saw a sliver of it, 23 Nov 2026).
// The face is the caller's own sprite, cut from the crowd atlas (assets/peds/lpc: atlas.png and index.json): the head, in a round frame like the minimap, drawn large and pixelated.
// createCallCard({ T, eur }) -> { show(o), hide(), update(dt) -> 'yes' | 'gone' | null, on() }
//   show({ ped (a cast id of assets/peds/sprites.js, or the number of one person of the cast), tag (the type's name, for the pill), who, line, where, pay (euro), note (small words beside the pay), col (the kind's colour), secs })
import { sfx } from './sfx.js';
import { zone } from './hud.js';
import { createElement, setText } from './ui/components.js';

const FACE_PX = 27, FACE_TOP = 7, FACE_LEFT = 5.5, CELL_W = 38;   // the face: a square of the top of the front idle cell (the cell is CELL_W wide, the head in its middle)
const PHONE = '<svg viewBox="0 0 24 24"><path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>';

export function createCallCard({ T, eur }) {
  const el = createElement('button'); el.id = 'pd-call'; el.type = 'button';
  el.innerHTML = `<span class="pc-top"><span class="pc-tag"></span><span class="pc-lab">${PHONE}<span></span></span></span><span class="pc-body"><span class="pc-face"></span><span class="pc-txt"><span class="pc-who"></span><span class="pc-line"></span><span class="pc-where"></span></span></span><span class="pc-pay"></span><span class="pc-bar"><i></i></span>`;
  // where it stands: on a touch screen in the HUD's left column (zone 'social'; that zone is laid out bottom up, so the first child is the lowest: under the players pill and the
  // talk), else on the HUD itself, at the right edge. Looked at each time it rings: the touch class may come after this is made.
  const hudEl = document.getElementById('hud') || document.body;
  function place() { const z = document.documentElement.classList.contains('touch') ? zone('social') : null, to = z || hudEl; if (el.parentNode !== to || (z && z.firstChild !== el)) { if (z) z.prepend(el); else to.appendChild(el); } }
  place();
  const q = c => el.querySelector(c), face = q('.pc-face'), bar = q('.pc-bar i');
  let left = 0, secs = 1, on = false, said = null;
  const touch = document.documentElement.classList.contains('touch') || !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  const lab = q('.pc-lab'), labText = lab.querySelector('span'), shortcut = touch ? null : createElement('b');
  if (shortcut) lab.appendChild(shortcut);
  const pay = q('.pc-pay'), payAmount = document.createTextNode(''), note = createElement('small');
  pay.appendChild(payAmount);
  const answer = () => { if (on && !said) said = 'yes'; };
  const lifetime = new AbortController();
  const { signal } = lifetime;
  el.addEventListener('click', e => { e.stopPropagation(); answer(); }, { signal });
  addEventListener('keydown', e => { if (on && e.code === 'KeyQ' && !e.defaultPrevented && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|TEXTAREA/.test(e.target?.tagName || '')) answer(); }, { signal });

  // the faces: the atlas index, fetched once, the first time a call rings
  let index = null, asked = false, wantPed = null;
  const base = new URL('../assets/peds/lpc/', import.meta.url).href;
  function paint(ped) {
    wantPed = ped;
    if (!index) { if (!asked) { asked = true; fetch(base + 'index.json', { signal }).then(r => r.json()).then(j => { if (!signal.aborted) { index = j; paint(wantPed); } }).catch(() => {}); } face.style.backgroundImage = 'none'; return; }
    const e = (typeof ped === 'number' ? index.entries[ped] : index.entries.find(x => x.id === ped)) || index.entries.find(x => x.id === 'suit'), cell = e && e.cells[0];   // a number: that very person of the cast (the entries are in the cast's order)
    if (cell === undefined) { face.style.backgroundImage = 'none'; return; }
    const k = face.offsetWidth / FACE_PX || 2, cx = (cell % index.cols) * index.cell[0] + FACE_LEFT * index.cell[0] / CELL_W, cy = Math.floor(cell / index.cols) * index.cell[1] + FACE_TOP;
    face.style.backgroundImage = `url(${base}atlas.png)`; face.style.backgroundSize = `${index.atlas[0] * k}px ${index.atlas[1] * k}px`; face.style.backgroundPosition = `${-cx * k}px ${-cy * k}px`;
  }

  function show(o) {
    place(); void el.offsetWidth;   // (in its place before it slides in)
    el.style.setProperty('--k', o.col || '#ff3d9a'); el.classList.remove('yes');
    setText(labText, T('Arrispunni', 'Answer'));
    if (shortcut) setText(shortcut, document.documentElement.classList.contains('pd-gp') ? 'X' : 'Q');
    setText(q('.pc-tag'), o.tag || ''); setText(q('.pc-who'), o.who || ''); setText(q('.pc-line'), o.line || ''); setText(q('.pc-where'), o.where || '');
    setText(payAmount, eur(o.pay));
    if (o.note) { setText(note, o.note); if (note.parentNode !== pay) pay.appendChild(note); }
    else note.remove();
    el.setAttribute('aria-label', `${o.who}: ${o.line} ${eur(o.pay)}`);
    paint(o.ped);
    secs = left = o.secs || 9; said = null; on = true; el.classList.add('on'); sfx('ring');
  }
  function hide() { on = false; el.classList.remove('on'); }
  // -> 'yes' once when answered, 'gone' once when the bar ran out, else null
  function update(dt) {
    if (!on) return null;
    if (said) { on = false; el.classList.add('yes'); el.classList.remove('on'); sfx('tick'); return 'yes'; }
    left -= dt; bar.style.transform = `scaleX(${Math.max(0, left / secs)})`;
    if (left <= 0) { hide(); return 'gone'; }
    return null;
  }
  return { show, hide, update, on: () => on, dispose() { hide(); lifetime.abort(); el.remove(); } };
}
