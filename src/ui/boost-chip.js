// The countdown of the push after a good mission (src/player/vehicle.js car.boostT, given by X.boostRow in src/events/missions.js): a small pink pill above the gauges pill,
// "SPINTA +15% · 0:60", shown only while it lasts. update() runs every frame and writes only when the second changes. The Sicilian is a draft (11 Dec 2026).
//   import { createBoostChip } from './ui/boost-chip.js';   const boostChip = createBoostChip({ car }); boostChip.update()
import { zone } from './hud.js';
import { T, onLang } from '../core/lang.js';
import { BOOST_K } from '../player/vehicle.js';

const CSS = `
#pd-boost { position: absolute; left: 50%; bottom: calc(100% + 6px); transform: translateX(-50%); display: none; white-space: nowrap; padding: 2px 14px 3px; border-radius: 999px; pointer-events: none;
  background: var(--capsule, rgba(13,7,10,.8)); border: 2px solid #e8559a; box-shadow: 0 0 14px rgba(232,85,154,.45);
  font: 700 15px/1.15 var(--pd-cond, 'Barlow Condensed', sans-serif); letter-spacing: .08em; text-transform: uppercase; color: #ffd24a; font-variant-numeric: tabular-nums; }
#pd-boost.on { display: block; }
html.touch #pd-boost { font-size: 12px; }
`;

export function createBoostChip({ car }) {
  const host = document.querySelector('#hud .hz-gauges');
  if (!host) return { update() {} };
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const el = document.createElement('div'); el.id = 'pd-boost'; el.className = 'hud'; host.appendChild(el);
  let shown = -1;
  const draw = () => { el.textContent = `${T('SPINTA', 'BOOST')} +${Math.round((BOOST_K - 1) * 100)}% · 0:${String(shown).padStart(2, '0')}`; };
  onLang(() => { if (shown >= 0) draw(); });
  return {
    update() {
      const s = car.boostT > 0 && !car.onFoot ? Math.ceil(car.boostT) : -1;
      if (s === shown) return;
      shown = s; el.classList.toggle('on', s >= 0); if (s >= 0) draw();
    },
  };
}
