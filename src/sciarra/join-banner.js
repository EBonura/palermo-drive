import { dangerAt } from '../city/danger.js';
import { districtGuide } from './district-guide.js';
// Spectators can still slap a foe with F, or join from anywhere inside the ring.
const FIST = '<path d="M6.5 12V8.5a1.5 1.5 0 0 1 3 0V11M9.5 10.5V7a1.5 1.5 0 0 1 3 0v3.5M12.5 10.5V7.5a1.5 1.5 0 0 1 3 0v3.5M15.5 11V9.5a1.5 1.5 0 0 1 3 0V14c0 3.5-2.6 6-6 6s-6-2-6-5.2V12.5a1.5 1.5 0 0 0-2.5-1"/>';
const CSS = `
#pd-join { position: fixed; left: 50%; top: 17%; z-index: 60; transform: translate(-50%, -30px) scale(.92); opacity: 0; pointer-events: none; display: flex; align-items: center; gap: 14px;
  padding: 10px 20px 10px 12px; border-radius: 22px; background: rgba(13,7,10,.9); border: 2px solid #e8559a; box-shadow: 0 6px 26px rgba(0,0,0,.5), 0 0 0 4px rgba(232,85,154,.18); color: #fff;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; max-width: min(92vw, 520px); box-sizing: border-box; transition: transform .45s cubic-bezier(.3, 1.5, .45, 1), opacity .2s; }
#pd-join.on { transform: translate(-50%, 0); opacity: 1; }
html.pd-paused #pd-join { visibility: hidden; }
#pd-join .jb-fist { position: relative; flex: none; width: 52px; height: 52px; border-radius: 50%; background: #e8559a; color: #0d0709; display: flex; align-items: center; justify-content: center; }
#pd-join .jb-fist svg { width: 28px; height: 28px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; animation: pd-jbshake .7s ease-in-out infinite; transform-origin: 50% 60%; }
#pd-join .jb-fist::after { content: ''; position: absolute; inset: -4px; border-radius: 50%; border: 2px solid #e8559a; animation: pd-jbring 1.1s ease-out infinite; }
#pd-join .jb-arrow { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
#pd-join .jb-arrow i { position: absolute; left: -12px; top: -46px; width: 24px; height: 24px; background: #fff; clip-path: polygon(50% 0, 100% 100%, 50% 72%, 0 100%); filter: drop-shadow(0 0 2px #0d0709); }
#pd-join .jb-t { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
#pd-join .jb-q { font-size: 20px; font-weight: 800; letter-spacing: .01em; line-height: 1.15; }
#pd-join .jb-s { font-size: 15px; font-weight: 600; color: #f5a9c9; line-height: 1.2; display: flex; align-items: center; gap: .5em; flex-wrap: wrap; }
#pd-join kbd { display: inline-block; min-width: 1.5em; padding: 1px 7px; border-radius: 7px; background: #fff; color: #0d0709; font: 800 15px/1.4 system-ui, sans-serif; text-align: center; box-shadow: 0 2px 0 #b8b2b5; }
#pd-join .jb-d { margin-left: auto; padding-left: 8px; font-size: 22px; font-weight: 800; color: #fff; white-space: nowrap; }
#pd-join .jb-risk { font-size:14px; font-weight:700; line-height:1.2; margin:1px 0 4px }
#pd-join .jb-risk:empty, #pd-join.near .jb-d { display:none }
#pd-join .jb-q { overflow-wrap:anywhere }
#pd-join.near .jb-arrow { display: none; }
#pd-join.on button { pointer-events:auto; touch-action:manipulation; cursor:pointer; background:#ff9bca; color:#220719; border:0; border-radius:12px; padding:8px 14px; min-height:44px; font:800 16px system-ui; }
html.pd-gp #pd-join kbd { display:none; }
#pd-join.near { background: rgba(60,12,36,.94); }
@keyframes pd-jbshake { 0%, 100% { transform: rotate(-9deg); } 50% { transform: rotate(9deg) scale(1.08); } }
@keyframes pd-jbring { from { transform: scale(.9); opacity: .9; } to { transform: scale(1.45); opacity: 0; } }
@media (max-width: 700px) { #pd-join { gap: 10px; padding: 8px 14px 8px 9px; } #pd-join .jb-fist { width: 44px; height: 44px; } #pd-join .jb-q { font-size: 17px; } #pd-join .jb-s { font-size: 13px; } #pd-join .jb-d { font-size: 18px; } #pd-join .jb-arrow i { top: -39px; } }
@media (prefers-reduced-motion: reduce) { #pd-join, #pd-join .jb-fist svg, #pd-join .jb-fist::after { animation: none !important; transition: none !important; } }
`;
export function createJoinBanner({ tr, car, onJoin, touch = () => false }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'pd-join'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="jb-fist"><svg viewBox="0 0 24 24" aria-hidden="true">${FIST}</svg><div class="jb-arrow"><i></i></div></div><div class="jb-t"><div class="jb-q"></div><div class="jb-risk"></div><div class="jb-s"></div></div><div class="jb-d"></div>`;
  document.body.appendChild(el);
  const q = el.querySelector('.jb-q'), s = el.querySelector('.jb-s'), dist = el.querySelector('.jb-d'), arrow = el.querySelector('.jb-arrow');
  let key = '', current;
  const join = () => { if (current?.inside && car.onFoot && !current.pending) onJoin?.(current); };
  const shortcut = e => {
    if (e.code !== 'KeyJ' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || !current?.inside || !car.onFoot ||
        e.target?.closest?.('input,textarea,[contenteditable]') || document.documentElement.classList.contains('pd-paused')) return;
    e.preventDefault(); e.stopImmediatePropagation(); join();
  };
  addEventListener('keydown', shortcut, true);
  function set(o) {
    current = o;
    if (!o) { if (el.classList.contains('on')) { el.classList.remove('on'); key = ''; } return; }
    const near = car.onFoot && o.inside, d = Math.max(1, Math.round(o.d));
    const level = near ? dangerAt(o.x,o.z) : 0;
    const k = `${level}|${tr('it','en')}|${o.name}|${near}|${o.pending}|${car.onFoot}|${touch()}`;
    if (k !== key) {
      key = k;
      q.textContent = tr(`${o.name} è a sciarra!`, `${o.name} is in a Sciarra!`);
      const risk = el.querySelector('.jb-risk');
      if (near) {
        const guide = districtGuide(level,tr('it','en') === 'en');
        risk.style.color = guide.colour;
        risk.textContent = guide.label + ' · ' + guide.reward;
      } else risk.textContent = '';
      s.textContent = '';
      if (near) {
        const b = document.createElement('button'); b.type = 'button';
        if (o.pending) b.textContent = '…';
        else {
          b.innerHTML = '<i class="pdk" data-k="X"></i>' + (touch() ? '' : '<kbd>J</kbd>');
          b.append(' ' + tr('Trasi nta Sciarra', 'Join Sciarra'));
        }
        b.disabled = !!o.pending;
        for (const event of ['pointerdown', 'touchstart', 'click']) b.addEventListener(event, e => { e.stopPropagation(); if (event === 'click' || (event === 'pointerdown' && !e.button)) join(); });
        s.append(b);
      } else s.textContent = car.onFoot ? tr('Amunì ḍḍà a runacci na manu', 'Go over and lend a hand') : tr('Scinni e runacci na manu', 'Get out and lend a hand');
      if (!car.onFoot) {
        const icon = document.createElement('i'); icon.className = 'pdk'; icon.dataset.k = 'RB'; s.prepend(icon);
        if (!touch()) { const kb = document.createElement('kbd'); kb.textContent = 'E'; s.prepend(kb); }
      }
      el.classList.toggle('near', near);
    }
    dist.textContent = near ? '' : `${d} m`;
    if (!near) { const dx = o.x - car.x, dz = o.z - car.z, f = [Math.sin(car.th), Math.cos(car.th)], r = [-Math.cos(car.th), Math.sin(car.th)]; arrow.style.transform = `rotate(${Math.atan2(dx * r[0] + dz * r[1], dx * f[0] + dz * f[1])}rad)`; }
    el.classList.add('on');
  }
  return { set, dispose() { removeEventListener("keydown", shortcut, true); el.remove(); st.remove(); } };
}
