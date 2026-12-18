// The turn sign: inside the mission card, at its right, what to do next on the way the guide shows (src/guide/route-guide.js): the next turn and how far it is, or straight on and how far
// the place is; turn round when the lapa heads the wrong way along it. With no route (off the roads, afloat) an arrow turned straight at the place.
// createTurnSign({ car, guide, T }) -> { update(dt, on, x, z) }   (x, z: the place, as given to the missions' aim)
import { zone } from '../ui/hud.js';

const CSS = `
#pd-turn { display: none; align-items: center; gap: 10px; padding: 4px 14px 4px 8px; border-radius: 14px; background: var(--capsule, rgba(13,7,10,.8)); border: 2px solid #ff4fa3;
  pointer-events: none; color: #fff; font: 700 24px/1 'Barlow Condensed','Arial Narrow',system-ui,sans-serif; white-space: nowrap; font-variant-numeric: tabular-nums; }
#pd-turn.on { display: flex; }
#pd-turn svg { width: 38px; height: 38px; }
#pd-turn small { display: block; margin-top: 2px; font-size: 12px; letter-spacing: .1em; text-transform: uppercase; opacity: .75; }
/* part of the mission card (src/events/event-hud.js) while there is one: a column at its right, the icon over the metres to the turn */
.ev-card.with-turn { padding-right: 70px; min-height: 56px; justify-content: center; }
.ev-card.with-turn .ev-bar { right: 70px; }
.ev-card #pd-turn { position: absolute; right: 0; top: 0; bottom: 0; width: 60px; flex-direction: column; justify-content: center; gap: 2px; padding: 0; border: 0; border-left: 1px solid rgba(255,255,255,.18); border-radius: 0; background: none; font-size: 15px; text-align: center; }
.ev-card #pd-turn svg { width: 30px; height: 30px; }
.ev-card #pd-turn small { display: none; }
.ev-card #pd-turn.word small { display: block; margin: 0; font-size: 10px; }
.ev-card #pd-turn.word span { display: none; }
/* a small phone: while a way is shown the map capsule gives up part of its words, so that it does not cover the card */
@media (max-width: 760px) {
  html.touch:is(.pd-routed, :has(#ev-hud.on)) #hud { --cap: 190px; }
  html.touch #ev-hud.on { min-width: 236px; max-width: 236px; }
}
@media (max-height: 520px) { #pd-turn { font-size: 20px; } #pd-turn svg { width: 32px; height: 32px; } #pd-turn small { font-size: 11px; } }
`;
const ICON = {
  straight: 'M24 44V8M10 22L24 8l14 14',
  left: 'M36 44V20H10M22 8L10 20l12 12',
  right: 'M12 44V20h26M26 8l12 12-12 12',
  back: 'M34 44V18a10 10 0 0 0-20 0v18M4 28l10 10 10-10',
};
const SOON = 250;      // m: a turn nearer than this is announced
const BEND = 0.8;      // rad of change of heading over 24 m of route that counts as a turn

export function createTurnSign({ car, guide, T }) {
  const viewTh = () => (car.onFoot && car.footViewHeading != null ? car.footViewHeading : car.th);   // heading up means the way the camera looks: on foot that is the view, not the way the walker faces
  const css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
  const el = document.createElement('div'); el.id = 'pd-turn';
  el.innerHTML = '<svg viewBox="0 0 48 48"><path fill="none" stroke="#ff4fa3" stroke-width="8"/></svg><div><span></span><small></small></div>';
  zone('obj').appendChild(el);
  function place() {   // in the mission card while there is one, else on its own in the same zone
    const hud = document.getElementById('ev-hud'), card = hud && hud.classList.contains('on') ? hud.firstElementChild : null, home = card || zone('obj');
    if (el.parentNode !== home) { el.parentNode.classList.remove('with-turn'); home.appendChild(el); }
    if (card) card.classList.toggle('with-turn', el.classList.contains('on'));
  }
  const svg = el.querySelector('svg'), path = el.querySelector('path'), big = el.querySelector('span'), small = el.querySelector('small');
  let route = null, cum = null, wait = 0, shown = '';

  const dist = m => m >= 950 ? (m / 1000).toFixed(1).replace('.', T(',', '.')) + ' km' : Math.max(10, Math.round(m / 10) * 10) + ' m';
  function at(s) {   // the point s metres along the route
    let lo = 0, hi = cum.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (cum[m] <= s) lo = m; else hi = m - 1; }
    const u = Math.min(1, Math.max(0, (s - cum[lo]) / (cum[lo + 1] - cum[lo] || 1))), i = lo * 2;
    return [route[i] + (route[i + 2] - route[i]) * u, route[i + 1] + (route[i + 3] - route[i + 1]) * u];
  }
  const heading = s => { const a = at(s - 5), b = at(s + 5); return Math.atan2(b[0] - a[0], b[1] - a[1]); };
  const bend = s => { const d = heading(s + 12) - heading(s - 12); return Math.atan2(Math.sin(d), Math.cos(d)); };
  function nextTurn(s0) {   // { d: metres to it, a: how much it turns (positive: left) } or null
    const end = Math.min(cum[cum.length - 1] - 15, s0 + SOON);
    for (let s = s0 + 6; s < end; s += 3) {
      if (Math.abs(bend(s)) <= BEND) continue;
      let best = s, a = bend(s);
      for (let q = s + 3; q < s + 18; q += 3) { const b = bend(q); if (Math.abs(b) > Math.abs(a)) { best = q; a = b; } }
      return { d: best - s0, a };
    }
    return null;
  }
  function set(icon, text, sub, turn) {
    const key = icon + text + sub + turn;
    if (key === shown) return; shown = key;
    el.classList.toggle('word', icon === 'back' || (icon === 'straight' && !!sub)); path.setAttribute('d', ICON[icon]); svg.style.rotate = turn; big.textContent = text; small.textContent = sub;
  }
  function show(on, routed) {
    el.classList.toggle('on', on);
    place();
    document.documentElement.classList.toggle('pd-routed', on && routed);   // src/events/event-hud.js hides its arrow at the edge of the screen then
    if (!on) { shown = ''; wait = 0; }
  }
  function update(dt, on, x, z) {
    if (!on) { if (el.classList.contains('on')) show(false); return; }
    if ((wait -= dt) > 0) return;
    wait = 0.2;
    const r = guide.route();
    if (!r || guide.direct()) {
      const rel = Math.atan2(x - car.x, z - car.z) - viewTh();
      set('straight', dist(Math.hypot(x - car.x, z - car.z)), '', Math.round(-rel * 180 / Math.PI) + 'deg');
      show(true, false); return;
    }
    if (r !== route) {
      route = r; cum = new Float64Array(r.length / 2);
      for (let i = 1; i < cum.length; i++) cum[i] = cum[i - 1] + Math.hypot(r[i * 2] - r[i * 2 - 2], r[i * 2 + 1] - r[i * 2 - 1]);
    }
    const s0 = guide.state().s0, left = cum[cum.length - 1] - s0, h = heading(s0 + 5), turn = nextTurn(s0);
    if (Math.cos(h - viewTh()) < -0.5 && left > 30) set('back', dist(left), T('gira', 'turn round'), '0deg');
    else if (turn) set(turn.a > 0 ? 'left' : 'right', dist(turn.d), T('poi ', 'then ') + dist(left), '0deg');
    else set('straight', dist(left), T('dritto', 'straight on'), '0deg');
    show(true, true);
  }
  return { update };
}
