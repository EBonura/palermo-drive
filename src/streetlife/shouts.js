// Comic speech balloons for people and drivers yelling at the player. Owned by the core.
// Other modules call env.shout(x, y, z, text?, follow?) when the lapa hits someone. (x, y, z) is the
// speaker's head; the balloon's tail points at it. follow, if given, returns the current head position
// ({x, y, z} or null once the speaker is gone) so the balloon stays on someone who dodges or goes flying.
// opts.crowd: a fan in the stands of the Barbera (src/stadium/stadium.js): a smaller balloon with its own cap and a pool of elements, so a stand full of them never pushes the street's out.
import * as THREE from 'three';
import { vp } from '../core/viewport.js';
import { areaAt } from '../city/danger.js';
import { MARKETS } from './markets-data.js';
import { nearAlbero } from '../landmarks/albero-falcone.js';

// Supplied by the owner, born in Palermo: keep them exactly as written.
export const INSULTS = [
  'Figghipulla!',
  'Cuinnutu!',
  'Ou ma sì cretino',
  'Tò matri è pulla',
  "Cuinnut’i to patri!",
  "Talè chi c’è ccà!",
  "Pizz’i fagnu!",
  'Chi ffa un ci viri?',
  'A patente nni patatini attruvasti?',
  "Si t’annagghiu ti ruimpu u culu",
  'Ti rumpu i cuainna!',
  'U paliaimmu è miraculusu!',
  "Mancu cu’u lignu!!",
  'Pigghialu stu nummaro i taigga',
  'Sì nuḍḍu immiscatu cu nianti',
  "Ma u ciaivviaḍḍu l’hai ppì spàittiri ’aricchi?",
  'Minchia râ niagghia',
  'Minchia râ cosa inùtili',
  'Minchia sì na ccuasa ppì ghiccari',
  "Tò matri sbatti l’uava chì minni",
  "T’annagghiù ti rugnu na timpulata ti fazzu a bbìriri u papa vistutu i comunioni",
  "A vo’ vìriri Paliaimmu illuminata?",
  'Ou ma sì spanatu i cieivvieḍḍu?',
  'Shumaiker arrivò',
  "Fumatilla n’avutra",
  'Cucì ciaicchi aggaḍḍu?',
  'Bbajeccati!',
  'Chiffà a dignità nna puittamu puru o a lassamu a casa?',
  // the owner's second batch, 5 Dec 2026, spelled to assets/ORTOGRAFIA.md
  'Sì cchiù cuinnutu ri un catu i babbaluci',
  'Mah, bieḍḍa a virità',
  'Bottarisali',
  'Ma com’è allallatu?',
  'Ma chi cuinnutu sì',
  'Va scùpati u mari',
  'Cat’i lippo',
  'U fagnu confronto a tia è acqua distillaita',
  'Muoitta sugnu',
  'Ma ti susisti ppì consumari a mmia?',
  'Va jetta sagnu rû cuari',
  'Sì bistutu i pani e primusali',
  'Minchia râ cataprasima',
  'Sì una banniara i cannavazzu',
  'Muru muru cû spitali',
  'L’acqua mi vagna, u vientu meshuggah',
  'Ti rassi cu na cuoidda vagnata',
  'Va vìnniti i luppina',
  'Arrivaru uagghiu fitusu e parieḍḍa spunnata',
  'Va caca u scuru',
  'Ok, u viantu nchiasa, ma un astutari i cannili',
  'Mi liavu a scaippa e ti tiru a quasiatta',
  'Taggha faccia cu l’unghiu rû piari',
];
// The owner's lines that belong to a place: the ZEN, Mondello's sand and the three markets, the last two by day. placeLine(x, z, sand) -> one of them at that spot, or null anywhere else.
const ZEN_LINES = ['Cutiaḍḍu? Pistuala?'], MARKET_LINES = ['Si sta muriannu râ faaameee', 'Signora i limoni signoraaaaaaaahhhhh'];
const MONDELLO_LINES = ['Buongioinno da Mondello!', 'Un cci nné! Un cci nné!', 'Coccobellooooooo', "Chessobelle polla’, pollancheeee!"];
let hourNow = 12;
addEventListener('pd-time', e => { if (Number.isFinite(e.detail?.hour)) hourNow = e.detail.hour; });
export function placeLine(x, z, sand) {   // sand: the spot is on a beach (the crowd knows, src/streetlife/pedestrians.js); only then Mondello's lines
  const of = L => L[(Math.random() * L.length) | 0], area = areaAt(x, z);
  if (area === 'ZEN') return of(ZEN_LINES);
  if (sand && area === 'Mondello' && hourNow > 6.5 && hourNow < 20.5) return of(MONDELLO_LINES);
  if (hourNow > 6.5 && hourNow < 20.5) for (const m of MARKETS) if ((x - m.cx) ** 2 + (z - m.cz) ** 2 < (m.r * 0.7) ** 2) return of(MARKET_LINES);
  return null;
}
// Said now and then by someone the lapa sends flying, or who leaps out of its way (src/streetlife/pedestrians.js). Owner's line, as written.
// On their feet again. Always a retort here, never a random neighbourhood greeting.
const BACK_UP = ['Cuinnutu!', 'Chi ffa un ci viri?', 'A patente nni patatini attruvasti?', 'Pizz’i fagnu!', 'Ti rumpu i cuainna!'];
const BACK_UP_EN = ['You muppet!', 'Are you blind?!', 'Did you win your licence in a raffle?!', 'You absolute clown!'];
export function COMEBACK() {
  const lines = document.documentElement.lang === 'en' ? BACK_UP_EN : BACK_UP;
  return lines[Math.floor(Math.random() * lines.length)];
}
export const FLEW = 'Minchia vulavu';

const LIFE = 2.4, MAX = 3, COOLDOWN = 0.7;
// Players, Dec 2026: too many balloons hid the street. Street balloons are now held back a little (not cut):
// at most MAX at once, one per speaker, a short gap between new ones once two are up, none from far away,
// and when the screen is full a nearer speaker takes the place of the farthest one (a farther one just waits).
const GAP = 0.45, FAR = 70, SAME = 2.5;
// How big the balloons are drawn: the player's choice in Options (src/ui/ui.js sends 'pd-balloon' with 's', 'm' or 'l'). Medium is the size they had until early Nov 2026.
const SIZES = { s: 0.72, m: 1, l: 1.4 }; let SIZE = SIZES.m;   // one step smaller all round since 21 Nov 2026 (the owner): Large is the old Medium, Medium the old Small, Small new
addEventListener('pd-balloon', e => { SIZE = SIZES[e.detail] || SIZES.m; });
// How see-through they are (Options, 'pd-balloon-alpha' with 0 to 0.8): the opacity of every balloon is multiplied by 1 minus it.
let SEE = 0;
addEventListener('pd-balloon-alpha', e => { SEE = Math.min(0.8, Math.max(0, +e.detail || 0)); });
export const lifeFor = t => Math.min(6, LIFE + Math.max(0, t.length - 20) * 0.07);   // a long line stays long enough to be read
const CROWD_MAX = 8, CROWD_LIFE = 3.2;

const RARE = 'Con la rucola o seeeeeeeeenza?', RARE_CHANCE = 0.03;   // a treat, about one shout in thirty

export function createShouts(camera, blocked = () => false) {   // blocked(): a menu, the Garage or another overlay is open: no balloon is made, and the ones on the street go
  const layer = document.createElement('div');
  layer.className = 'shouts';
  document.body.appendChild(layer);
  const live = [], v = new THREE.Vector3();
  const spare = [];   // balloon elements of the crowd, kept for the next one
  let last = -1, lastAt = -Infinity, anyAt = -Infinity, clock = 0, focused = false;
  // the passenger's balloon: rosanero, so it stands out from the street's insults
  const style = document.createElement('style');
  style.textContent = '.shout.left { transform-origin: 100% 100%; } .shout.right { transform-origin: 0 100%; } .shout.pax { background: rgba(232,85,154,.94); color: #fff; } .shout.pax::after { border-top-color: rgba(232,85,154,.94); }'
    + ' .shout.crowd { max-width: min(24vw, 128px); padding: 2px 5px 3px; border-width: 1.5px; font-size: clamp(9px, 1.4vw, 11px); box-shadow: 1px 1px 0 rgba(232,85,154,.7); backdrop-filter: none; -webkit-backdrop-filter: none; }';
  document.head.appendChild(style);

  function pick(x, z) {
    if (Math.random() < RARE_CHANCE) return RARE;
    if (Math.random() < 0.3) { const l = placeLine(x, z); if (l) return l; }
    let i;
    do i = Math.floor(Math.random() * INSULTS.length); while (INSULTS.length > 1 && i === last);
    last = i;
    return INSULTS[i];
  }

  function drop(i) { const s = live[i]; s.el.remove(); if (s.crowd && spare.length < CROWD_MAX) spare.push(s.el); live.splice(i, 1); }
  function shout(x, y, z, text, follow, opts) {
    // During a fare (focus) only the passenger talks: one pink balloon at a time, everything else is dropped.
    const pax = !!opts?.pax, crowd = !!opts?.crowd;
    if (blocked()) return;
    if (focused && !pax) return;
    if (!pax && !crowd && nearAlbero(x, z)) return;   // nobody yells or swears at the Albero Falcone (src/landmarks/albero-falcone.js)
    if (pax) for (let i = live.length - 1; i >= 0; i--) if (live[i].pax) drop(i);
    // Random insults are rate-limited so a pile-up doesn't fill the screen; scripted lines (the wheelchair
    // miracle, vendors, tourists) always show.
    if (!text && clock - lastAt < COOLDOWN) return;
    const far = (px, pz) => Math.hypot(px - camera.position.x, pz - camera.position.z);
    const d = far(x, z);
    if (!pax && !crowd) {
      if (d > FAR) return;
      let n = 0, fi = -1, fd = -1;
      for (let i = 0; i < live.length; i++) {
        const s = live[i]; if (s.crowd || s.pax) continue;
        if (Math.hypot(s.p.x - x, s.p.z - z) < SAME) {
          if (!opts?.comeback) return;
          // Replace the earlier impact line in place, including its anchor.
          s.el.textContent = text; s.p.set(x,y,z); s.follow = follow;
          s.t = 0; s.life = lifeFor(text); s.h = s.w = undefined;
          return;
        }
        n++; const sd = far(s.p.x, s.p.z); if (sd > fd) { fd = sd; fi = i; }
      }
      if (!opts?.comeback && n >= 2 && clock - anyAt < GAP) return;
      if (n >= MAX) { if (fd <= d) return; drop(fi); }   // full: the nearest speakers win
      anyAt = clock;
    } else {
      let n = 0, oldest = -1;   // the oldest balloon of the same kind makes room
      for (let i = 0; i < live.length; i++) if (live[i].crowd === crowd && !live[i].pax) { n++; if (oldest < 0) oldest = i; }
      if (!pax && n >= CROWD_MAX) drop(oldest);
    }
    if (!text) lastAt = clock;
    const el = (crowd && spare.pop()) || document.createElement('div');
    el.className = pax ? 'shout pax' : crowd ? 'shout crowd' : 'shout';
    el.textContent = text || pick(x, z);
    el.style.setProperty('--tilt', `${(Math.random() * 10 - 5).toFixed(1)}deg`);
    layer.appendChild(el);
    live.push({ el, p: new THREE.Vector3(x, y, z), follow, t: 0, side: 0, pax, crowd, life: crowd ? CROWD_LIFE : lifeFor(el.textContent) });
  }
  // focus(true) when a fare starts: clears the other balloons and keeps them away until focus(false)
  shout.focus = on => {
    on = !!on; if (on === focused) return; focused = on;
    if (on) for (let i = live.length - 1; i >= 0; i--) if (!live[i].pax) drop(i);
  };

  // The HUD's boxes, read four times a second: a balloon that would touch one is not drawn while it does (the owner, 5 December 2026: no balloon over the HUD, ever)
  const HUD_SEL = '.pd-bar, .tc .pad, .tc .tp, #hud .hz-status > *, #hud .hz-top > div > *, #pd-card, #hud .hz-social > *, #hud .hz-act > *, #hud .hz-gauges > *';
  let boxes = [], boxT = 1, hudT = 9, settle = 0, hudWatch = null;   // the HUD's boxes are read when the HUD changed (its parts' attributes or children, the window's size), twice more for the 0.7 s its transitions take, and once in 3 s as a safety: each read is a forced layout of a page the balloons' own styles keep dirty (about 25 getBoundingClientRect, 50 ms at a 4x CPU slowdown, twice a second before)
  function readBoxes() {
    boxes = [];
    for (const e of document.querySelectorAll(HUD_SEL)) { const r = e.getBoundingClientRect(); if (r.width > 1 && r.height > 1) boxes.push(r); }
    if (!hudWatch && typeof MutationObserver !== 'undefined') {
      const mark = () => { if (!settle) settle = 7; };
      hudWatch = new MutationObserver(mark); addEventListener('resize', mark); addEventListener('orientationchange', mark);
      const opts = { attributes: true, childList: true, subtree: true, attributeFilter: ['class', 'style', 'hidden'] };
      for (const e of document.querySelectorAll('#hud, #pd-card, .pd-bar, .tc')) if (!layer.contains(e)) hudWatch.observe(e, opts);
      hudWatch.observe(document.body, { childList: true });
    }
  }
  const overHud = (l, t, r, b) => boxes.some(q => l < q.right + 4 && r > q.left - 4 && t < q.bottom + 4 && b > q.top - 4);
  // Measure after layout and before paint. A fresh observation of the full
  // viewport layer batches HUD and balloon reads, including a burst of shouts.
  let pending = false, needHud = false;
  const afterLayout = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    afterLayout.unobserve(layer);
    pending = false;
    if (needHud) { readBoxes(); needHud = false; }
    for (const s of live) if (!s.behind && s.h === undefined) {
      s.h = s.el.offsetHeight; s.w = s.el.offsetWidth;
    }
    for (const s of live) if (!s.behind) position(s);
  }) : null;
  function measure() {
    if (!afterLayout) { readBoxes(); return; }
    needHud = true;
  }
  function update(dt) {
    if (blocked()) { for (let i = live.length - 1; i >= 0; i--) drop(i); return; }
    clock += dt;
    const w = vp.w, h = vp.h;
    // ten times a second: the HUD's boxes, and each balloon's real box on the screen (scale and tilt included) against them
    if (live.length && (boxT += dt) > 0.1) { boxT = 0; hudT += 0.1; if (!boxes.length || hudT >= 3) { hudT = 0; measure(); } else if (settle && (--settle === 6 || settle === 0)) { hudT = 0; measure(); } }   // (the balloons' own boxes are worked out below from what is projected, not read back from the page)
    for (let i = live.length - 1; i >= 0; i--) {
      const s = live[i];
      s.t += dt;
      if (s.t > s.life) { drop(i); continue; }
      const f = s.follow?.();
      if (f) s.p.set(f.x, f.y, f.z);
      v.copy(s.p); v.y += 0.35 + s.t * 0.12; // just above the head, rising a touch
      v.project(camera);
      const behind = v.z > 1;
      if (behind !== s.behind) { s.behind = behind; s.el.style.display = behind ? 'none' : ''; }   // (the style is written only when it changes: a balloon standing still on the screen costs the page nothing)
      if (behind) continue;
      s.x = (v.x + 1) / 2 * w; s.y = (1 - v.y) / 2 * h;
      if (s.h === undefined && !afterLayout) { s.h = s.el.offsetHeight; s.w = s.el.offsetWidth; }
      if (needHud || s.h === undefined) {
        if (!pending) { pending = true; afterLayout.observe(layer); }
      } else position(s);
    }
  }
  function position(s) {
    const w = vp.w, h = vp.h;
    const x = s.x, y = Math.max((h < 520 ? 110 : 96) + s.h, s.y);
    const pop = Math.min(1, s.t / 0.12), fade = Math.min(1, (s.life - s.t) / 0.3);
    // Sit beside the speaker, on the side away from the screen centre, so the face and the road stay
    // visible; the side is chosen once so the balloon doesn't flip while it follows them.
    if (!s.side) { s.side = x < w / 2 ? -1 : 1; s.el.classList.add(s.side < 0 ? 'left' : 'right'); }
    const ox = s.side * 18, ax = s.side < 0 ? -100 : 0;
    // it stays on the screen, and on a desktop out of the map's column on the right (a phone's column ends in the top band)
    const sw = s.w * (s.crowd ? 1 : SIZE), sh = s.h * (s.crowd ? 1 : SIZE), bx = s.side < 0 ? Math.max(8 + sw, x + ox) : Math.min(w - 8 - sw - (h >= 520 && y - sh < 340 ? 222 : 0), x + ox);
    const bl = s.side < 0 ? bx - sw : bx, kk = (0.6 + 0.4 * pop) * (s.crowd ? 1 : SIZE);
    if (s.tilt === undefined) s.tilt = parseFloat(s.el.style.getPropertyValue('--tilt')) * Math.PI / 180 || 0;
    // the box the page draws (the element's own size, turned by its tilt and scaled about its centre, standing on (bx, y)): what getBoundingClientRect said ten times a second, without the forced layout
    const cx = bx + (ax / 100) * s.w + s.w / 2, cy = y - s.h / 2, hw = kk * s.w / 2, hh = kk * s.h / 2, ca = Math.abs(Math.cos(s.tilt)), sa = Math.abs(Math.sin(s.tilt)), ex = ca * hw + sa * hh, ey = sa * hw + ca * hh;
    const hid = overHud(cx - ex, cy - ey, cx + ex, cy + ey) || overHud(bl, y - sh, bl + sw, y);
    const tf = `translate(${bx.toFixed(0)}px, ${y.toFixed(0)}px) translate(${ax}%, -100%) rotate(var(--tilt)) scale(${((0.6 + 0.4 * pop) * (s.crowd ? 1 : SIZE)).toFixed(2)})`, op = hid ? '0.00' : (fade * (1 - SEE)).toFixed(2);
    if (tf !== s.tf) s.el.style.transform = s.tf = tf;
    if (op !== s.op) s.el.style.opacity = s.op = op;
  }

  return { shout, update };
}
