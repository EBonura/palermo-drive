// A Sfida on the street (design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r). Steps 1-2 of the build: the rules (src/sfida-rules.js) on an ATB clock, played in one test
// ring dressed like a corner of the street, with a cheering crowd, old-Final-Fantasy step-in attacks, sprite effects, a KO and a moving camera.
// Not reachable in normal play yet: only the test link ?sfida=picciottu (src/main.js) opens one. Step 3 puts the ring in the street (placement, the slap-back hook with Living streets).
//   createSfida(env) -> { start(type, { x, z, a }), close(), active(), camOn(), camera(cam, dt, chase), lean(), lift(), debug(), update(dt) }
//   env: { scene, camera, car, pedestrians, groundY, floorY (the walking surface: kerbs and raised beds included), shout, sfx, shake(k), swing(contact) -> bool (the player's own slap, src/slap.js via main.js), game }
// While one is open the player stands on their mark (main.js skips walkPhysics), the camera is ours, the street HUD steps aside (html.pd-sfida), and the opponent and the crowd are
// scripted people of the street (pedestrians.spawnScripted). The ring's dressing (crates, chairs, poles, string lights) is a handful of instanced boxes made here and thrown away after.
// ATB (the owner, 6 Dec 2026): both time bars fill all the time; a full bar is one action. Tempu "aspetta" (wait) freezes them while the player chooses (in-panel switch, pad Y, key T).
import * as THREE from 'three';
import { createSlap } from './slap.js';
import { T } from './lang.js';
import { nearAlbero } from './albero-falcone.js';
import { createDuel, act, charge, flee, intent, canUse, tap, APPLAUSU_MAX, FINALE, MOVES, TYPES, STYLE_NAME, SCIATU_MAX, BIS_REFILL } from './sfida-rules.js';

const MARK = 2.0;          // metres from the ring's centre to each fighter's mark
const RING_R = 4.2;        // the chalk circle's radius
const REACH = 0.95;        // how close a step-in attack stops from the target
const CAM = { side: 4.6, up: 1.5, look: 0.95 };   // the fight's side view, metres
const CROWD = 10;          // people round the ring
const STREET = ['coppola', 'vendor', 'teen', 'signora', 'nonno', 'ragazzo2', 'teen2', 'coppola2', 'tifoso', 'tifosa', 'skinny', 'shopper', 'macellaio', 'nonna3', 'cameriere'];
const CHEERS = [['Dàcci!', 'Go on!'], ['Uuuh!', 'Ooh!'], ['Forza!', 'Come on!'], ['Chi timpulata!', 'What a slap!'], ['Talìa, talìa!', 'Look, look!'], ['Bravu!', 'Nice!']];   // DRAFTS (Cademia Siciliana check)
const DEBUG = location.search.includes('debug');
const TAP_WIN = 0.24, LATE_WIN = 0.12, CUE_S = 0.6;   // the timed tap: seconds before contact that count, and how long the closing ring shows
const HOLD_FLEE = 1;       // seconds Scappa must be held
const TICKS = 15;          // a Pacienza bar is drawn in ticks, like the Garage's stat bars
const WAIT_KEY = 'pd.sfida.wait';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nm = o => T(o.it, o.en);
const styleName = s => T(STYLE_NAME[s][0], STYLE_NAME[s][1]);
const sm = k => k * k * (3 - 2 * k);
const clamp01 = k => Math.max(0, Math.min(1, k));
const rnd = (a, b) => a + Math.random() * (b - a);

const CSS = `
html.pd-sfida #hud :is(.hz-top, .hz-map, .hz-social, .hz-bottom), html.pd-sfida .tc, html.pd-sfida .pd-act, html.pd-sfida #pd-wallet { display: none !important; }
.sf-root { position: fixed; inset: 0; pointer-events: none; z-index: 45; font-family: var(--pd-sans); color: #fff; -webkit-user-select: none; user-select: none; overflow: hidden; }
.sf-root[hidden] { display: none; }
.sf-plate { position: absolute; top: calc(max(10px, env(safe-area-inset-top)) + 52px); width: min(300px, 36vw); padding: 8px 10px 9px; background: rgba(11,7,9,.84); border-radius: 10px; border: 1.5px solid rgba(255,255,255,.08); transition: border-color .2s, box-shadow .2s; }
.sf-plate.you { left: max(12px, env(safe-area-inset-left)); } .sf-plate.them { right: max(12px, env(safe-area-inset-right)); }
.sf-plate.full { border-color: rgba(255,196,77,.85); box-shadow: 0 0 14px rgba(255,196,77,.35); }
.sf-plate.hit { animation: sf-shake .32s; }
.sf-plate .row { display: flex; align-items: baseline; gap: 7px; }
.sf-plate b { font: 700 18px/1 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; }
.sf-plate em { font: 700 10px/1 var(--pd-cond); font-style: normal; letter-spacing: .12em; text-transform: uppercase; padding: 3px 5px 2px; border-radius: 4px; background: rgba(255,255,255,.14); }
.sf-plate em.bless { background: #f5d77a; color: #120a0e; }
.sf-plate small { margin-left: auto; font: 600 12px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; opacity: .75; white-space: nowrap; }
.sf-ticks { display: grid; grid-template-columns: repeat(${TICKS}, 1fr); gap: 2px; margin-top: 7px; }
.sf-ticks i { height: 8px; border-radius: 2px; background: rgba(255,255,255,.14); transition: background .25s; }
.sf-ticks i.on { background: var(--pd-pink); } .sf-ticks i.lost { background: #fff; }
.sf-atb { position: relative; height: 5px; margin-top: 5px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; }
.sf-atb i { position: absolute; inset: 0; transform-origin: 0 50%; transform: scaleX(0); background: linear-gradient(90deg, #6fb6ff, #9fe0ff); }
.sf-plate.full .sf-atb i { background: linear-gradient(90deg, #ffb13b, #ffe08a); animation: sf-glow .6s infinite alternate; }
.sf-plate .tag { position: absolute; right: 8px; bottom: -9px; font: 700 10px/1 var(--pd-cond); letter-spacing: .14em; text-transform: uppercase; padding: 3px 6px 2px; border-radius: 4px; background: #ffb13b; color: #120a0e; }
.sf-plate .tag[hidden] { display: none; }
.sf-int { position: absolute; left: 0; top: 0; padding: 4px 9px 5px; background: rgba(255,255,255,.94); color: #120a0e; border: 2px solid rgba(18,10,14,.85); border-radius: 12px;
  font: 800 13px/1.15 system-ui, sans-serif; text-align: center; text-shadow: none; white-space: nowrap; transform: translate(-50%, -100%); }   /* crisp: no glow, no shadow (the owner, 5 and 6 Dec 2026) */
.sf-int::after { content: ''; position: absolute; left: 50%; margin-left: -5px; bottom: -9px; border: 5px solid transparent; border-top: 8px solid rgba(18,10,14,.85); border-bottom: 0; }
.sf-int[hidden] { display: none; }
.sf-int em { font-style: normal; font-weight: 600; opacity: .7; margin-right: 4px; }
.sf-pop { position: absolute; left: 0; top: 0; font: 700 30px/1 var(--pd-cond); color: #fff; -webkit-text-stroke: 1.5px #120a0e; paint-order: stroke fill; transform: translate(-50%, -50%); white-space: nowrap; text-align: center; }
.sf-pop.mine { color: #fff; } .sf-pop.theirs { color: #ff8a8a; }
.sf-pop.strong { font-size: 44px; color: #ffd25e; } .sf-pop.weak { font-size: 22px; color: #c9c3c6; }
.sf-pop small { display: block; font-size: 15px; letter-spacing: .08em; text-transform: uppercase; color: var(--pd-amber); }
.sf-pop.strong small { font-size: 18px; color: #fff; }
.sf-banner { position: absolute; left: 50%; top: 24%; transform: translate(-50%, -50%); white-space: nowrap; pointer-events: none; }
.sf-banner.move { padding: 6px 22px 7px; font: 700 22px/1 var(--pd-cond); letter-spacing: .12em; text-transform: uppercase; background: rgba(11,7,9,.86); border-left: 4px solid var(--pd-pink); animation: sf-slide .9s forwards; }
.sf-banner.move.them { border-left-color: #ff8a8a; } .sf-banner.move small { margin-left: 10px; font-size: 13px; opacity: .7; }
.sf-banner.big { top: 38%; font: 400 96px/1 var(--pd-script); color: #fff; -webkit-text-stroke: 2px var(--pd-pink); paint-order: stroke fill; text-shadow: 0 6px 24px rgba(0,0,0,.6); animation: sf-slam 1.4s forwards; }
.sf-flash { position: absolute; inset: 0; background: #fff; animation: sf-fade .22s forwards; }
.sf-hurt { position: absolute; inset: 0; background: radial-gradient(ellipse at center, transparent 45%, rgba(210,20,40,.55)); animation: sf-fade .45s forwards; }
.sf-panel { position: absolute; right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom)); display: flex; gap: 8px; align-items: stretch; pointer-events: auto; }
.sf-moves { display: grid; grid-template-columns: repeat(2, minmax(120px, 15vw)); gap: 8px; }
.sf-side { display: flex; flex-direction: column; gap: 8px; }
.sf-card, .sf-flee, .sf-time, .sf-end button { font: inherit; color: #fff; text-align: left; background: rgba(11,7,9,.86); border: 1.5px solid rgba(255,255,255,.22); border-radius: 10px; padding: 8px 10px 9px; cursor: pointer; touch-action: manipulation; }
.sf-card b { display: block; font: 700 17px/1.05 var(--pd-cond); letter-spacing: .03em; text-transform: uppercase; }
.sf-card span { display: block; margin-top: 3px; font: 600 12px/1.1 var(--pd-cond); letter-spacing: .08em; text-transform: uppercase; opacity: .78; }
.sf-card:disabled { opacity: .38; cursor: default; }
.sf-card.focus:not(:disabled), .sf-card:not(:disabled):hover { border-color: var(--pd-pink); background: rgba(232,85,154,.32); }
.sf-card.picked { border-color: #ffb13b; background: rgba(255,177,59,.28); opacity: 1; }
.sf-panel.ready .sf-card:not(:disabled) { animation: sf-ready .9s infinite alternate; }
.sf-panel.wait .sf-card:not(.picked) { opacity: .38; pointer-events: none; }
.sf-flee, .sf-time { position: relative; overflow: hidden; flex: 1; display: flex; flex-direction: column; justify-content: center; font: 700 13px/1.1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; }
.sf-time small { font-size: 11px; opacity: .7; }
.sf-flee i { position: absolute; left: 0; bottom: 0; height: 3px; width: 0; background: var(--pd-pink); }
.sf-breath { margin-top: 7px; padding-top: 6px; border-top: 1px solid rgba(255,255,255,.1); display: grid; gap: 5px; }   /* under the player's health bar (the owner, 6 Dec 2026) */
.sf-breath .mt { display: grid; grid-template-columns: 62px 1fr; align-items: center; gap: 8px; }
.sf-breath small { font: 600 11px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; opacity: .8; }
.sf-pips { display: flex; gap: 3px; } .sf-pips i { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid rgba(255,255,255,.3); transition: background .2s; }
.sf-app { position: relative; height: 7px; border-radius: 4px; background: rgba(255,255,255,.12); overflow: hidden; }
.sf-app i { position: absolute; inset: 0; transform-origin: 0 50%; transform: scaleX(0); background: linear-gradient(90deg, #f5d77a, #ff8fb8); transition: transform .35s; }
.sf-breath.full .sf-app i { animation: sf-glow .5s infinite alternate; }
.sf-card.finale { border-color: #f5d77a; background: linear-gradient(135deg, rgba(245,215,122,.4), rgba(232,85,154,.35)); }
.sf-card.finale:not(:disabled) { animation: sf-ready .5s infinite alternate; }
.sf-pips i.on { background: var(--pd-pink); border-color: var(--pd-pink); }
.sf-tapper { position: absolute; inset: 0; pointer-events: none; } .sf-root.sf-acting .sf-tapper { pointer-events: auto; }
.sf-pop.tap { font-size: 26px; letter-spacing: .06em; text-transform: uppercase; } .sf-pop.precisu { color: #ffd25e; } .sf-pop.paratu { color: #8fd0ff; }
.sf-offer { position: fixed; left: 50%; bottom: max(18px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 46; display: flex; gap: 8px; align-items: center; padding: 8px 10px; background: rgba(11,7,9,.88); border-radius: 12px; color: #fff; font-family: var(--pd-sans); animation: sf-up .3s; }
.sf-offer b { font: 400 30px/1 var(--pd-script); padding: 0 8px; -webkit-text-stroke: 1px var(--pd-pink); paint-order: stroke fill; }
.sf-offer button { font: 700 14px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; color: #fff; background: rgba(255,255,255,.08); border: 1.5px solid rgba(255,255,255,.25); border-radius: 9px; padding: 9px 12px; cursor: pointer; }
.sf-offer button[data-do=yes] { border-color: var(--pd-pink); background: rgba(232,85,154,.32); } .sf-offer small { font-size: 10px; opacity: .7; margin-left: 4px; }
.sf-fade { position: fixed; inset: 0; z-index: 47; background: #000; pointer-events: none; animation: sf-dip .7s forwards; } @keyframes sf-dip { 0% { opacity: 0; } 40%, 55% { opacity: 1; } 100% { opacity: 0; } }
.sf-qte { position: absolute; left: 0; top: 0; width: 0; height: 0; pointer-events: none; }
.sf-qte .ring { position: absolute; left: 0; top: 0; width: 86px; height: 86px; border-radius: 50%; border: 5px solid #fff; box-sizing: border-box; transform: translate(-50%, -50%) scale(2.9); opacity: .9; }
.sf-qte b { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); min-width: 62px; height: 62px; padding: 0 10px; box-sizing: border-box; border-radius: 31px; display: flex; align-items: center; justify-content: center;
  font: 700 24px/1 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; color: #120a0e; background: #ffd25e; border: 3px solid #120a0e; box-shadow: 0 4px 0 #120a0e; white-space: nowrap; }
.sf-qte.def b { background: #8fd0ff; }
.sf-qte span { position: absolute; left: 0; top: 46px; transform: translateX(-50%); font: 700 16px/1 var(--pd-cond); letter-spacing: .12em; text-transform: uppercase; white-space: nowrap; -webkit-text-stroke: 3px #120a0e; paint-order: stroke fill; }
.sf-qte.now .ring { border-color: #7dff8a; border-width: 7px; } .sf-qte.now b { animation: sf-qnow .12s infinite alternate; background: #7dff8a; }
.sf-qte.lost { opacity: .35; filter: grayscale(1); }
@keyframes sf-qnow { from { transform: translate(-50%, -50%) scale(1.08); } to { transform: translate(-50%, -50%) scale(1.22); } }
.sf-qres { position: absolute; transform: translate(-50%, -50%); font: 700 40px/1 var(--pd-cond); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; -webkit-text-stroke: 4px #120a0e; paint-order: stroke fill; animation: sf-qres .9s forwards; pointer-events: none; }
.sf-qres.precisu { color: #ffd25e; } .sf-qres.paratu { color: #8fd0ff; } .sf-qres.miss { color: #c9c3c6; font-size: 26px; }
@keyframes sf-qres { 0% { transform: translate(-50%, -50%) scale(.4); opacity: 0; } 15% { transform: translate(-50%, -50%) scale(1.25); opacity: 1; } 30% { transform: translate(-50%, -50%) scale(1); } 75% { opacity: 1; transform: translate(-50%, -80%); } 100% { opacity: 0; transform: translate(-50%, -110%); } }
.sf-help { position: absolute; left: 50%; top: max(12px, env(safe-area-inset-top)); transform: translateX(-50%); font: 600 13px/1.2 var(--pd-cond); letter-spacing: .08em; text-transform: uppercase; text-shadow: 0 1px 4px #000; white-space: nowrap; }
.sf-end { position: absolute; left: 50%; top: 44%; transform: translate(-50%, -50%); min-width: min(360px, 80vw); padding: 18px 20px; background: rgba(11,7,9,.9); border-radius: 14px; text-align: center; pointer-events: auto; animation: sf-up .35s; }
.sf-end h2 { margin: 0 0 6px; font: 400 44px/1 var(--pd-script); color: #fff; -webkit-text-stroke: 1px var(--pd-pink); paint-order: stroke fill; }
.sf-end p { margin: 0 0 14px; font: 600 15px/1.3 var(--pd-sans); opacity: .85; }
.sf-end div { display: flex; gap: 10px; justify-content: center; }
.sf-end button { font: 700 15px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; padding: 10px 16px; }
.sf-end button.focus, .sf-end button:hover { border-color: var(--pd-pink); background: rgba(232,85,154,.32); }
.sf-fight .sf-panel { animation: sf-up .3s; }
.sf-root:not(.sf-fight) .sf-panel, .sf-root:not(.sf-fight) .sf-int { visibility: hidden; }
@keyframes sf-shake { 0%,100% { transform: none; } 20% { transform: translate(-6px, 2px); } 40% { transform: translate(5px, -2px); } 60% { transform: translate(-3px, 1px); } 80% { transform: translate(2px, 0); } }
@keyframes sf-glow { from { filter: brightness(1); } to { filter: brightness(1.35); } }
@keyframes sf-ready { from { box-shadow: 0 0 0 rgba(255,177,59,0); } to { box-shadow: 0 0 12px rgba(255,177,59,.55); } }
@keyframes sf-slide { 0% { opacity: 0; transform: translate(-80%, -50%); } 15% { opacity: 1; transform: translate(-50%, -50%); } 80% { opacity: 1; transform: translate(-50%, -50%); } 100% { opacity: 0; transform: translate(-30%, -50%); } }
@keyframes sf-slam { 0% { opacity: 0; transform: translate(-50%, -50%) scale(2.6); } 12% { opacity: 1; transform: translate(-50%, -50%) scale(.92); } 20% { transform: translate(-50%, -50%) scale(1.04); } 28%, 80% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.1); } }
@keyframes sf-fade { from { opacity: .85; } to { opacity: 0; } }
@keyframes sf-up { from { opacity: 0; transform: translateY(14px); } }
.sf-end { animation-name: sf-endup; } @keyframes sf-endup { from { opacity: 0; transform: translate(-50%, -40%); } to { opacity: 1; transform: translate(-50%, -50%); } }
@media (max-height: 420px) { .sf-moves { grid-template-columns: repeat(2, minmax(104px, 17vw)); } .sf-card b { font-size: 15px; } .sf-plate b { font-size: 15px; } .sf-plate { top: calc(max(8px, env(safe-area-inset-top)) + 44px); } .sf-banner.big { font-size: 70px; } }
`;

// ---------------------------------------------------------------- little canvas pictures for the effects and the dressing
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const ART = {};
function art() {
  if (ART.spark) return ART;
  ART.spark = canvasTex(64, 64, (g, w) => {   // a hit: a white star burst with a warm rim
    g.translate(w / 2, w / 2);
    for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, -3); g.lineTo(i % 2 ? 22 : 31, 0); g.lineTo(0, 3); g.closePath(); g.fillStyle = i % 2 ? '#ffd25e' : '#fff'; g.fill(); }
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 14); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 14, 0, 7); g.fill();
  });
  ART.star = canvasTex(32, 32, (g) => {   // a dizzy star
    g.translate(16, 16); g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 6 : 14, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fillStyle = '#ffd25e'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#7a4a10'; g.stroke();
  });
  ART.ring = canvasTex(64, 64, (g, w) => { g.lineWidth = 5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(w / 2, w / 2, w / 2 - 5, 0, 7); g.stroke(); });
  ART.dust = canvasTex(64, 64, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 2, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(214,200,178,.9)'); r.addColorStop(1, 'rgba(214,200,178,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
  ART.streak = canvasTex(64, 16, (g, w, h) => { const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(1, 'rgba(255,255,255,.95)'); g.fillStyle = r; g.fillRect(0, h / 2 - 2, w, 4); });
  ART.floor = canvasTex(256, 256, (g, w) => {   // the scuffed ground inside the ring
    const c = w / 2, r = g.createRadialGradient(c, c, 10, c, c, c); r.addColorStop(0, 'rgba(40,30,26,.38)'); r.addColorStop(.8, 'rgba(40,30,26,.22)'); r.addColorStop(1, 'rgba(40,30,26,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(244,239,230,.25)'; g.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) { const a = Math.random() * 7, d = Math.random() * c * .8, x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, b = Math.random() * 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b) * 12, y + Math.sin(b) * 12); g.stroke(); }
  });
  ART.crate = canvasTex(64, 64, (g, w) => {   // a fruit crate: slats with gaps
    g.fillStyle = '#5a3a20'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#b98a52' : '#c99a5e'; g.fillRect(2, 2 + i * 16, w - 4, 12); }
    g.fillStyle = '#8a5e32'; g.fillRect(0, 0, 5, w); g.fillRect(w - 5, 0, 5, w);
  });
  return ART;
}

export function createSfida({ scene, camera, car, pedestrians, groundY, floorY = groundY, shout, sfx, shake, swing, game }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  const root = document.createElement('div'); root.className = 'sf-root'; root.hidden = true; document.body.appendChild(root);
  const theirHand = createSlap({ scene, camera });
  let waitMode = false; try { waitMode = localStorage.getItem(WAIT_KEY) === '1'; } catch (e) { /* private mode */ }
  // the Santuzza's miracle (src/job-festino.js fires pd-miracle): for BLESS_S seconds of play a Sfida starts blessed (more Pacienza, full Sciatu; src/sfida-rules.js)
  const BLESS_S = 60; let blessT = 0;
  addEventListener('pd-miracle', () => { blessT = BLESS_S; });
  const play = (name, k = 1) => { try { sfx(name, k); } catch (e) { /* a cue this build lacks */ } };

  // ---------------------------------------------------------------- the effects: a small pool of camera-facing sprites
  const fx = [];
  function spawn(map, { x, y, z, s0 = 0.5, s1 = 1, life = 0.4, vx = 0, vy = 0, vz = 0, g = 0, add = true, rot = 0, spin = 0, op = 1, orbit = null, lin = false, color = 0xffffff }) {
    const m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, opacity: op, rotation: rot, color });
    const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(s0); sp.renderOrder = 7; sp.frustumCulled = false; scene.add(sp);
    fx.push({ sp, t: 0, life, vx, vy, vz, g, s0, s1, spin, op, orbit, lin });
  }
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; const k = f.t / f.life;
      if (k >= 1) { scene.remove(f.sp); f.sp.material.dispose(); fx.splice(i, 1); continue; }
      if (f.orbit) { const o = f.orbit, a = o.a + f.t * o.w; f.sp.position.set(o.x + Math.cos(a) * o.r, o.y + Math.sin(f.t * 5 + o.a) * 0.05, o.z + Math.sin(a) * o.r); }
      else { f.vy -= f.g * dt; f.sp.position.x += f.vx * dt; f.sp.position.y += f.vy * dt; f.sp.position.z += f.vz * dt; }
      f.sp.scale.setScalar(f.s0 + (f.s1 - f.s0) * (f.lin ? k : Math.sqrt(k)));
      f.sp.material.rotation += f.spin * dt;
      f.sp.material.opacity = f.op * (f.orbit ? Math.min(1, (1 - k) * 4) : f.lin ? Math.min(1, k * 3) : 1 - k * k);
    }
  }
  const clearFx = () => { for (const f of fx) { scene.remove(f.sp); f.sp.material.dispose(); } fx.length = 0; };
  function burst(p, big) {   // where a hit lands: a flash star, a ring and a spray of sparks
    const A = art();
    spawn(A.spark, { ...p, s0: big ? 0.9 : 0.6, s1: big ? 1.7 : 1.1, life: 0.22, rot: Math.random() * 3 });
    spawn(A.ring, { ...p, s0: 0.3, s1: big ? 2.2 : 1.5, life: 0.3, op: 0.8 });
    for (let i = 0; i < (big ? 10 : 6); i++) { const a = Math.random() * 7, v = rnd(2, big ? 5 : 3.5); spawn(A.spark, { ...p, s0: 0.18, s1: 0.05, life: rnd(0.25, 0.45), vx: Math.cos(a) * v, vy: rnd(1, 4), vz: Math.sin(a) * v, g: 9 }); }
  }
  function dust(x, z, n = 5) { const A = art(), y = floorY(x, z) + 0.15; for (let i = 0; i < n; i++) { const a = Math.random() * 7; spawn(A.dust, { x, y, z, s0: 0.35, s1: rnd(0.9, 1.4), life: rnd(0.45, 0.7), vx: Math.cos(a) * 1.2, vy: 0.4, vz: Math.sin(a) * 1.2, add: false, op: 0.75 }); } }
  function streak(x, y, z) { spawn(art().streak, { x, y, z, s0: 1.2, s1: 1.6, life: 0.18, op: 0.7 }); }

  // ---------------------------------------------------------------- the arena: scuffed ground, a chalk ring, crates, chairs, poles with string lights
  let arena = null;
  function makeArena(x, z, a, sx, sz) {
    const A = art(), g = new THREE.Group(), y0 = floorY(x, z), ux = Math.sin(a), uz = Math.cos(a);
    const at = (ang, r) => { const dx = ux * Math.cos(ang) + sx * Math.sin(ang), dz = uz * Math.cos(ang) + sz * Math.sin(ang); return [x + dx * r, z + dz * r]; };   // ang 0 = toward the opponent's side, +PI/2 = toward the camera
    const flat = (geo, mat, h) => { geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, mat); m.position.set(x, y0 + h, z); m.renderOrder = 1; g.add(m); return m; };
    flat(new THREE.CircleGeometry(RING_R + 0.6, 48), new THREE.MeshBasicMaterial({ map: A.floor, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 0.03);
    const chalk = new THREE.MeshBasicMaterial({ color: 0xf4efe6, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    flat(new THREE.RingGeometry(RING_R - 0.09, RING_R + 0.09, 72), chalk, 0.04);
    flat(new THREE.RingGeometry(RING_R + 0.22, RING_R + 0.28, 72), chalk, 0.04);
    for (const s of [-1, 1]) { const m = flat(new THREE.PlaneGeometry(0.9, 0.12), chalk, 0.045); m.position.x += ux * MARK * s; m.position.z += uz * MARK * s; m.rotation.y = a + Math.PI / 2; }
    // the dressing goes round the far half and the two ends, never between the camera and the fighters (angles in (0.25PI, 0.75PI) stay clear)
    const spots = []; for (let i = 0; i < 26; i++) { const ang = Math.PI * 0.82 + i * (Math.PI * 1.36 / 25); spots.push(ang); }
    const box = new THREE.BoxGeometry(1, 1, 1);
    const crates = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ map: A.crate }), 14), mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < spots.length && n < 14; i += 2) {
      const [cx, cz] = at(spots[i] + rnd(-0.05, 0.05), RING_R + rnd(0.7, 1.2)), stack = Math.random() < 0.35 ? 2 : 1;
      for (let k = 0; k < stack && n < 14; k++) { e.set(0, a + rnd(-0.4, 0.4), 0); q.setFromEuler(e); s.set(0.55, 0.32, 0.4); p.set(cx, floorY(cx, cz) + 0.16 + k * 0.32, cz); crates.setMatrixAt(n++, mtx.compose(p, q, s)); }
    }
    crates.count = n; g.add(crates);
    const white = new THREE.MeshLambertMaterial({ color: 0xf2f0ea }), seats = new THREE.InstancedMesh(box, white, 6), backs = new THREE.InstancedMesh(box, white, 6), legs = new THREE.InstancedMesh(box, white, 24);
    let c = 0;
    for (let i = 1; i < spots.length && c < 6; i += 4) {
      const [cx, cz] = at(spots[i], RING_R + 1.6), cy = floorY(cx, cz), face = Math.atan2(x - cx, z - cz) + rnd(-0.3, 0.3);
      e.set(0, face, 0); q.setFromEuler(e); const fx_ = Math.sin(face), fz = Math.cos(face), rx = Math.cos(face), rz = -Math.sin(face);
      seats.setMatrixAt(c, mtx.compose(p.set(cx, cy + 0.44, cz), q, s.set(0.46, 0.05, 0.44)));
      backs.setMatrixAt(c, mtx.compose(p.set(cx - fx_ * 0.21, cy + 0.68, cz - fz * 0.21), q, s.set(0.46, 0.44, 0.04)));
      let l = 0; for (const [a1, b1] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) legs.setMatrixAt(c * 4 + l++, mtx.compose(p.set(cx + rx * 0.19 * a1 + fx_ * 0.18 * b1, cy + 0.21, cz + rz * 0.19 * a1 + fz * 0.18 * b1), q, s.set(0.04, 0.42, 0.04)));
      c++;
    }
    seats.count = backs.count = c; legs.count = c * 4; g.add(seats, backs, legs);
    // four poles at the corners and a wire of bulbs over the far side and the ends
    const poleAng = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map(v => v - Math.PI / 2 + Math.PI / 2);   // corners of the ring, seen from above
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.06, 1, 6), new THREE.MeshLambertMaterial({ color: 0x3a3634 }), 4), tops = [];
    poleAng.forEach((ang, i) => { const [px, pz] = at(ang, RING_R + 1.3), py = floorY(px, pz); poles.setMatrixAt(i, mtx.compose(p.set(px, py + 1.6, pz), q.identity(), s.set(1, 3.2, 1))); tops.push(new THREE.Vector3(px, py + 3.1, pz)); });
    g.add(poles);
    const pts = [], bulbs = [];
    for (const [i0, i1] of [[1, 2], [2, 3], [3, 0]]) {   // poleAng 0 and 1 are the camera's corners: no wire between them
      const A0 = tops[i0], B0 = tops[i1];
      for (let k = 0; k <= 16; k++) { const t = k / 16, v = new THREE.Vector3().lerpVectors(A0, B0, t); v.y -= Math.sin(t * Math.PI) * 0.55; pts.push(v); if (k % 2 && k < 16) bulbs.push(v.clone().setY(v.y - 0.06)); }
    }
    const wire = new THREE.BufferGeometry().setFromPoints(pts.flatMap((v, i) => (i && i % 17 ? [pts[i - 1], v] : [])));
    g.add(new THREE.LineSegments(wire, new THREE.LineBasicMaterial({ color: 0x1e1c1c })));
    const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length), cols = [0xffd25e, 0xff6f9a, 0x8fe3ff, 0xffffff, 0x9cff8a], col = new THREE.Color();
    bulbs.forEach((v, i) => { bm.setMatrixAt(i, mtx.compose(v, q.identity(), s.set(1, 1, 1))); bm.setColorAt(i, col.setHex(cols[i % cols.length])); });
    g.add(bm);
    g.traverse(o => { o.name = 'sfida_arena'; });
    scene.add(g); return { g, spots, at };
  }
  function dropArena() {
    if (!arena) return; scene.remove(arena.g);
    arena.g.traverse(o => { o.geometry?.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); });
    arena = null;
  }

  let S = null;   // the open Sfida, or null
  const timers = [];   // [{ t, fn }]: the show's steps, run by update() in fight time (slowed by hit-stop and slow motion)
  const later = (t, fn) => timers.push({ t, fn });
  const tweens = [];   // [{ o, k, a, b, t, d, e }]: numbers eased over fight time (the fighters' offsets)
  const tw = (o, k, b, d, e = sm) => { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o && tweens[i].k === k) tweens.splice(i, 1); tweens.push({ o, k, a: o[k], b, t: 0, d, e }); };
  const hop = (o, h, d) => { tw(o, 'lift', 0, d, k => k); o.lift = 0; o.hopH = h; o.hopT = 0; o.hopD = d; };   // a parabolic jump over d seconds

  // ---------------------------------------------------------------- the DOM
  function build() {
    const t = TYPES[S.type], d = S.duel;
    root.innerHTML = `
      <div class="sf-plate you"><div class="row"><b>${esc(T('Tu', 'You'))}</b><em>${esc(styleName(d.you.style))}</em>${d.blessed ? `<em class="bless">${esc(T('Santuzza', 'Santuzza'))}</em>` : ''}<small data-n="you"></small></div><div class="sf-ticks" data-t="you">${'<i></i>'.repeat(TICKS)}</div><div class="sf-atb"><i data-a="you"></i></div><div class="sf-breath"><div class="mt"><small>${esc(T('Sciatu', 'Breath'))}</small><div class="sf-pips">${'<i></i>'.repeat(SCIATU_MAX)}</div></div><div class="mt"><small>${esc(T('Applausu', 'Applause'))}</small><div class="sf-app"><i></i></div></div></div><span class="tag" data-g="you" hidden>${esc(T('Pronti', 'Ready'))}</span></div>
      <div class="sf-plate them"><div class="row"><b>${esc(nm(t))}</b><em>${esc(styleName(d.them.style))}</em><small data-n="them"></small></div><div class="sf-ticks" data-t="them">${'<i></i>'.repeat(TICKS)}</div><div class="sf-atb"><i data-a="them"></i></div></div>
      <div class="sf-tapper"></div><div class="sf-help"></div>
      <div class="sf-int" hidden></div>
      <div class="sf-panel wait"><div class="sf-moves">${d.you.moves.map((id, i) => { const m = MOVES[id]; return `<button class="sf-card" type="button" data-i="${i}"><b>${esc(nm(m))}</b><span>${esc(styleName(m.style))} · ${m.cost ? esc(T('sciatu ', 'breath ')) + m.cost : esc(T('gratis', 'free'))}</span></button>`; }).join('')}</div>
        <div class="sf-side"><button class="sf-time" type="button"></button><button class="sf-flee" type="button">${esc(T('Scappa', 'Run'))}<i></i></button></div></div>`;
    const q = s => root.querySelector(s);
    S.el = {
      you: q('[data-t=you]'), them: q('[data-t=them]'), nYou: q('[data-n=you]'), nThem: q('[data-n=them]'), aYou: q('[data-a=you]'), aThem: q('[data-a=them]'),
      pYou: q('.sf-plate.you'), pThem: q('.sf-plate.them'), tagYou: q('[data-g=you]'), help: q('.sf-help'), tapper: q('.sf-tapper'), int: q('.sf-int'), pips: q('.sf-pips'), app: q('.sf-app i'), breath: q('.sf-breath'), panel: q('.sf-panel'),
      cards: [...root.querySelectorAll('.sf-card')], flee: q('.sf-flee'), fleeBar: q('.sf-flee i'), time: q('.sf-time'),
    };
    S.el.cards.forEach((b, i) => {
      b.addEventListener('click', () => choose(i));
      b.addEventListener('pointerenter', () => { S && (S.focus = i, paintFocus()); });
    });
    S.el.time.addEventListener('click', toggleWait);
    S.el.tapper.addEventListener('pointerdown', e => { e.preventDefault(); tapPress(); });
    const f = S.el.flee;
    f.addEventListener('pointerdown', e => { e.preventDefault(); S && (S.fleeHeld.pointer = true); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) f.addEventListener(ev, () => { if (S) S.fleeHeld.pointer = false; });
    f.addEventListener('contextmenu', e => e.preventDefault());
    S.shown = { you: d.you.pac, them: d.them.pac };
    paintBars(); paintPanel(); paintTime();
  }
  function paintTime() { if (S?.el) S.el.time.innerHTML = `<small>${esc(T('Tempu', 'Time'))}</small>${esc(waitMode ? T('aspetta', 'wait') : T('attivu', 'active'))}`; }
  function toggleWait() { waitMode = !waitMode; try { localStorage.setItem(WAIT_KEY, waitMode ? '1' : '0'); } catch (e) { /* private mode */ } paintTime(); play('click', 0.6); }
  function paintBars() {
    if (!S?.el) return;
    for (const side of ['you', 'them']) {
      const f = S.duel[side], n = S.shown[side], on = Math.ceil(f.pac / f.max * TICKS), was = Math.ceil(n / f.max * TICKS);
      [...S.el[side].children].forEach((i, k) => { i.classList.toggle('on', k < on); i.classList.toggle('lost', k >= on && k < was); });
      S.el[side === 'you' ? 'nYou' : 'nThem'].textContent = `${f.pac} / ${f.max}`;   // a plain health bar: no label (the owner, 6 Dec 2026)
    }
  }
  const queued = side => S.queue.some(q => q.side === side) || (S.cur && S.cur.side === side);
  const ready = () => S && S.phase === 'fight' && S.bars.you >= 1 && !queued('you');
  // the move in slot i: the fourth slot turns into the finisher while the Applausu is full (design doc)
  const moveAt = i => (i === 3 && S.duel.you.app >= APPLAUSU_MAX ? FINALE : S.duel.you.moves[i]);
  function cardHtml(id) { const m = MOVES[id]; return `<b>${esc(nm(m))}</b><span>${id === FINALE ? esc(T('Applausu chinu!', 'Full applause!')) : esc(styleName(m.style)) + ' · ' + (m.cost ? esc(T('sciatu ', 'breath ')) + m.cost : esc(T('gratis', 'free')))}</span>`; }
  function paintPanel() {
    if (!S?.el) return;
    const d = S.duel, r = ready();
    S.el.panel.classList.toggle('wait', !r); S.el.panel.classList.toggle('ready', r);
    const picked = S.queue.find(q => q.side === 'you')?.move || (S.cur?.side === 'you' ? S.cur.move : null);
    S.el.cards.forEach((b, i) => { const id = moveAt(i); if (b.dataset.m !== id) { b.dataset.m = id; b.innerHTML = cardHtml(id); b.classList.toggle('finale', id === FINALE); } b.disabled = !canUse(d, id); b.classList.toggle('picked', id === picked); });
    S.el.app.style.transform = `scaleX(${(d.you.app / APPLAUSU_MAX).toFixed(3)})`; S.el.breath.classList.toggle('full', d.you.app >= APPLAUSU_MAX);
    [...S.el.pips.children].forEach((i, k) => i.classList.toggle('on', k < d.you.sciatu));
    paintFocus();
    const it = !d.over && intent(d), mv = it && MOVES[it.move];
    S.el.int.hidden = !it || S.phase !== 'fight' || !!S.cur;   // only between actions: during one the camera swings round and it would fly off
    if (it) S.el.int.innerHTML = `<em>${esc(T('Appressu', 'Next'))}</em>${esc(nm(mv))} · ${esc(styleName(mv.style))} ${it.total}`;
    root.classList.toggle('sf-acting', S.phase === 'fight' && !!S.cur);
    S.el.help.textContent = S.phase !== 'fight' ? '' : S.cur ? (S.cur.side === 'you' ? T('Tocca quannu u cìrculu si chiui: Precisu!', 'Tap as the ring closes: Precise!') : T('Tocca quannu u cìrculu si chiui: Paratu!', 'Tap as the ring closes: Block!')) : r ? T('Scegghi na mossa', 'Pick a move') : picked ? T('Mossa pronta', 'Move queued') : '';
  }
  function paintFocus() { if (!S?.el) return; S.el.cards.forEach((b, i) => b.classList.toggle('focus', S.padSeen && i === S.focus)); }
  function paintAtb() {
    if (!S?.el) return;
    S.el.aYou.style.transform = `scaleX(${S.bars.you.toFixed(3)})`; S.el.aThem.style.transform = `scaleX(${S.bars.them.toFixed(3)})`;
    const fy = S.phase === 'fight' && S.bars.you >= 1, ft = S.phase === 'fight' && S.bars.them >= 1;
    S.el.pYou.classList.toggle('full', fy); S.el.pThem.classList.toggle('full', ft); S.el.tagYou.hidden = !fy || queued('you');
  }
  function dom(cls, html, life) { const el = document.createElement('div'); el.className = cls; if (html) el.innerHTML = html; root.appendChild(el); setTimeout(() => el.remove(), life * 1000); return el; }
  const banner = (text, side, sub) => dom(`sf-banner move ${side}`, esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''), 0.95);
  const bigBanner = text => dom('sf-banner big', esc(text), 1.45);
  const flash = () => dom('sf-flash', '', 0.25);
  const hurt = () => dom('sf-hurt', '', 0.5);
  function plateHit(side) { const p = side === 'you' ? S.el.pYou : S.el.pThem; p.classList.remove('hit'); void p.offsetWidth; p.classList.add('hit'); }

  const _v = new THREE.Vector3();
  function toScreen(x, y, z) { _v.set(x, y, z).project(camera); return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight, ok: _v.z < 1 }; }
  const pops = [];   // numbers that jump from a head and fade
  function pop(x, y, z, text, sub, cls) {
    const el = document.createElement('div'); el.className = 'sf-pop ' + cls; el.innerHTML = esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''); root.appendChild(el);
    pops.push({ el, x, y, z, t: 0, dx: rnd(-0.25, 0.25) });
  }
  function updatePops(dt) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i]; p.t += dt; const jump = p.t < 0.35 ? Math.sin(p.t / 0.35 * Math.PI) * 0.45 : 0, s = toScreen(p.x + p.dx * p.t, p.y + jump + p.t * 0.35, p.z);
      const scale = p.t < 0.12 ? 0.6 + p.t / 0.12 * 0.7 : p.t < 0.22 ? 1.3 - (p.t - 0.12) * 3 : 1;
      p.el.style.left = s.x + 'px'; p.el.style.top = s.y + 'px'; p.el.style.opacity = String(Math.max(0, 1 - Math.max(0, p.t - 0.8) / 0.4)); p.el.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(2)})`;
      if (p.t > 1.2) { p.el.remove(); pops.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------- where everyone stands
  // F[side]: the fighter's offsets from their mark: f toward the other, s sideways (toward the camera), lift up, roll the sprite's lean
  const F = { you: null, them: null };
  const fresh = () => ({ f: 0, s: 0, lift: 0, roll: 0, run: 0, hopH: 0, hopT: 0, hopD: 0 });
  function posOf(side) {
    const o = F[side], m = side === 'you' ? S.you : S.them, dir = side === 'you' ? 1 : -1;
    return { x: m.x + S.ux * o.f * dir + S.nx * o.s, z: m.z + S.uz * o.f * dir + S.nz * o.s };
  }
  const chest = side => { const p = posOf(side); return { x: p.x, y: floorY(p.x, p.z) + 1.15 + F[side].lift, z: p.z }; };

  // ---------------------------------------------------------------- opening and closing
  function start(type, { x, z, a = 0, variant = null } = {}) {
    if (S || !TYPES[type]) return false;
    // the camera films from the side with more room; the player always stands on the left of that view, the opponent on the right, like their bars (the owner, 6 Dec 2026: "the HUD is swapped")
    let side = camSide(x, z, a);
    { const nx = Math.cos(a) * side, nz = -Math.sin(a) * side; if (Math.cos(a) * nx - Math.sin(a) * nz > 0) { a += Math.PI; side = -side; } }
    const t = TYPES[type], ux = Math.sin(a), uz = Math.cos(a);
    const you = { x: x - ux * MARK, z: z - uz * MARK }, them = { x: x + ux * MARK, z: z + uz * MARK };
    const id = pedestrians.spawnScripted(variant ?? t.variants[(Math.random() * t.variants.length) | 0], x + ux * (MARK + 7), z + uz * (MARK + 7));
    if (id < 0) return false;
    S = { variant, type, duel: createDuel(type, { blessed: blessT > 0 }), id, c: pedestrians.puppet(id), cx: x, cz: z, a, ux, uz, nx: 0, nz: 0, you, them, phase: 'intro', t: 0, focus: 0, padSeen: false,
      bars: { you: 0, them: 0 }, queue: [], cur: null, fleeHeld: { pointer: false, key: false, pad: false }, fleeT: 0, fleeReq: false, pad: {}, crowd: [], slow: 0, slowK: 1,
      shot: { name: 'intro', t: 0, side: 'you' }, clock: 0, tapT: -9, tapLock: false, cueEnd: -1, cam: null, trauma: 0, punch: 0, endEl: null };
    F.you = fresh(); F.them = fresh();
    car.x = you.x; car.z = you.z; car.vx = car.vz = car.vf = 0; car.th = Math.atan2(them.x - you.x, them.z - you.z);
    pedestrians.walkTo(id, them.x, them.z, 2.6);
    S.nx = Math.cos(a) * side; S.nz = -Math.sin(a) * side;
    arena = makeArena(x, z, a, S.nx, S.nz);
    callCrowd();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    S.cam = { p: camera.position.clone(), look: camera.position.clone().addScaledVector(fwd, 8) };
    document.documentElement.classList.add('pd-sfida');
    root.hidden = false; root.classList.remove('sf-fight'); build();
    if (S.duel.blessed) later(1.2, () => { if (!S) return; const p = posOf('you'); shout(p.x, floorY(p.x, p.z) + 1.9, p.z, T('A Santuzza è cu mia!', 'Santa Rosalia is with me!')); spawn(art().ring, { x: p.x, y: floorY(p.x, p.z) + 1, z: p.z, s0: 0.5, s1: 3, life: 0.8, op: 0.9 }); });
    later(0.6, () => S && shout(S.them.x, floorY(S.them.x, S.them.z) + 1.9, S.them.z, T(t.hello[0], t.hello[1])));
    later(1.9, () => { if (!S) return; bigBanner(T('Sfida!', 'Sfida!')); play('sf-crit', 0.8); play('sf-cheer', 0.7); S.trauma = 0.25; cheer(0.8); });
    later(2.9, () => {
      if (!S) return;
      S.phase = 'fight'; root.classList.add('sf-fight'); setShot('idle');
      const c = S.c; c.state = 'stand'; c.x = S.them.x; c.z = S.them.z;
      S.bars.you = 0.55; S.bars.them = rnd(0.1, 0.3);
      paintPanel();
    });
    return true;
  }
  // which side the camera films from: the one with more room (a ray from the ring to each candidate, against the city's solid meshes, once). Returns 1 or -1
  function camSide(x, z, a) {
    const nx = Math.cos(a), nz = -Math.sin(a), look = new THREE.Vector3(x, floorY(x, z) + CAM.look, z);
    const ray = new THREE.Raycaster(); let best = 1, bestFree = -1;
    for (const side of [1, -1]) {
      const dir = new THREE.Vector3(nx * side * CAM.side, CAM.up - CAM.look, nz * side * CAM.side), len = dir.length() + 1; dir.normalize();
      ray.set(look, dir); ray.far = len;
      let free = len, hitName = '';
      try { for (const h of ray.intersectObjects(scene.children, true)) { const o = h.object; if (!o.visible || o.material?.transparent || /crowd|shadow|sky|sfida/i.test(o.name || '') || o.isSprite) continue; free = h.distance; hitName = o.name || o.type; break; } } catch (e) { /* a mesh that cannot be ray-cast: take the full distance */ }
      if (DEBUG) console.log('[sfida] camera side', side, 'free', free.toFixed(1), 'of', len.toFixed(1), hitName);
      if (free > bestFree) { bestFree = free; best = side; }
      if (free >= len) break;
    }
    return best;
  }
  // the crowd: people of the street walk in and stand round the far half of the ring, cheering
  function callCrowd() {
    for (let i = 0; i < CROWD; i++) {
      const ang = Math.PI * 0.85 + (i + rnd(-0.3, 0.3)) * (Math.PI * 1.3 / (CROWD - 1)), r = RING_R + rnd(1.9, 2.6);
      const [tx, tz] = arena.at(ang, r), [sx, sz] = arena.at(ang, r + 7);
      const id = pedestrians.spawnScripted(STREET[(Math.random() * STREET.length) | 0], sx, sz); if (id < 0) break;
      const cx = S.cx, cz = S.cz;
      pedestrians.walkTo(id, tx, tz, rnd(1.6, 2.3), () => pedestrians.face(id, cx, cz));
      S.crowd.push({ id, t: 0 });
    }
  }
  function cheer(k = 0.5, line) {
    if (!S) return;
    for (const m of S.crowd) if (Math.random() < k) { pedestrians.setBounce(m.id, true); m.t = rnd(0.6, 1.3); }
    if (line !== false && Math.random() < 0.6 && S.crowd.length) {
      const m = S.crowd[(Math.random() * S.crowd.length) | 0], c = pedestrians.puppet(m.id), l = CHEERS[(Math.random() * CHEERS.length) | 0];
      if (c) shout(c.x, c.y + 1.9, c.z, T(l[0], l[1]));
    }
  }
  function close() {
    if (!S) return;
    const s = S; S = null; timers.length = 0; tweens.length = 0;
    for (const p of pops) p.el.remove(); pops.length = 0;
    clearFx();
    root.hidden = true; root.innerHTML = ''; root.classList.remove('sf-fight'); theirHand.cancel();
    document.documentElement.classList.remove('pd-sfida');
    dropArena();
    leaving = { t: 0, p: camera.position.clone(), q: camera.quaternion.clone() };
    const c = s.c, away = (id, x, z, sp) => { const ax = x - s.cx, az = z - s.cz, d = Math.hypot(ax, az) || 1; pedestrians.walkTo(id, x + ax / d * 25, z + az / d * 25, sp, () => pedestrians.remove(id)); setTimeout(() => pedestrians.remove(id), 20000); };
    if (c) { c.lift = 0; c.roll = 0; c.pose = -1; away(s.id, c.x, c.z, 1.3); }
    for (const m of s.crowd) { const p = pedestrians.puppet(m.id); pedestrians.setBounce(m.id, false); if (p) away(m.id, p.x, p.z, rnd(1, 1.5)); else pedestrians.remove(m.id); }
    car.vf = 0;
  }
  let leaving = null;   // the camera's glide back to the chase view after a Sfida

  // ---------------------------------------------------------------- the clock and the actions
  function choose(i) {
    if (!ready()) return;
    const id = moveAt(i); if (!canUse(S.duel, id)) return;
    S.queue.push({ side: 'you', move: id }); play('click', 0.5); paintPanel();
  }
  function next() {
    if (!S || S.cur || S.phase !== 'fight') return;
    if (S.fleeReq) { S.fleeReq = false; if (flee(S.duel)) return runAway(); }
    const q = S.queue.shift(); if (!q) return;
    const ev = act(S.duel, q.side, q.move);
    if (!ev) { paintPanel(); return; }
    S.cur = q; S.bars[q.side] = ev.bis ? BIS_REFILL : 0;
    run(ev);
  }
  function run(ev) {
    const mv = MOVES[ev.move], mine = ev.side === 'you';
    banner(nm(mv), mine ? 'you' : 'them', styleName(mv.style));
    paintPanel();
    setShot(mv.kind === 'shout' ? 'shout' : 'attack', ev.side);
    if (mv.kind === 'slap') playSlap(ev); else if (mv.kind === 'trick') playTrick(ev); else if (mv.kind === 'finale') playFinale(ev); else playShout(ev);
  }
  function done(ev) {
    if (!S) return;
    S.cur = null;
    S.shown.you = S.duel.you.pac; S.shown.them = S.duel.them.pac; paintBars();
    if (S.duel.over) return ko(S.duel.over);
    if (ev.bis) { pop(...Object.values(chest(ev.side === 'you' ? 'you' : 'them')), 'Bis!', T('mezzu tempu', 'half bar'), 'strong'); }
    setShot('idle'); paintPanel();
  }
  // one hit lands on def
  function impact(def, k, ev, last) {
    if (!S) return;
    // the timed tap: on time (within TAP_WIN before contact, no early press during this cue) = Precisu on your hit, Paratu on his; a tap up to LATE_WIN after still counts
    const kind = def === 'them' ? 'precisu' : 'paratu', locked = S.tapLock, onTime = !locked && S.clock - S.tapT <= TAP_WIN;
    S.tapT = -9; S.tapLock = false; S.cueEnd = -1;
    if (onTime) judge(def, k, ev, kind, false);
    else if (!locked) S.late = { def, k, ev, kind, until: S.clock + LATE_WIN };
    else qteResult(T('Prestu!', 'Too early!'), 'miss');
    const n = ev.hits[k], p = chest(def), strong = ev.m > 1, weak = ev.m < 1, big = strong || MOVES[ev.move].big;
    S.shown[def] = Math.max(S.duel[def].pac, S.shown[def] - n);
    const sub = !last ? '' : strong ? T('Forti!', 'Strong!') : weak ? T('Picca effettu', 'Not much') : ev.drained ? T('−1 sciatu', '−1 breath') : '';
    pop(p.x, p.y + 0.55, p.z, `−${n}`, sub, (strong && last ? 'strong ' : weak ? 'weak ' : '') + (def === 'you' ? 'theirs' : 'mine'));
    burst(p, big);
    const o = F[def]; o.f = Math.max(-0.9, o.f - (big ? 0.55 : 0.3)); tw(o, 'f', 0, 0.45, k => 1 - (1 - k) * (1 - k));
    o.roll = (def === 'you' ? 1 : -1) * (big ? 0.42 : 0.26); tw(o, 'roll', 0, 0.4);
    slowmo(big ? 0.11 : 0.06, 0.04);
    S.trauma = Math.min(1, S.trauma + (big ? 0.5 : 0.28)); S.punch = big ? 0.45 : 0.25;
    play(strong ? 'sf-crit' : 'sf-hit', big ? 1 : 0.8); if (strong) play('sf-hit', 1);
    if (big || def === 'you') { if (def === 'you') { hurt(); shake?.(0.35); } else flash(); }
    plateHit(def); paintBars();
    cheer(big ? 0.7 : 0.35, big ? undefined : false);
  }
  // the FF step-in: dash to the target, slap (once or more), hop back to the mark
  function playSlap(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : 'them', def = mine ? 'them' : 'you', o = F[atk], dist = MARK * 2 - REACH;
    const p0 = posOf(atk);
    play('sf-dash', 0.8); o.run = 1; tw(o, 'f', dist, 0.26, k => k * (2 - k));
    for (let i = 0; i < 3; i++) later(0.04 + i * 0.06, () => { if (!S) return; const p = posOf(atk); streak(p.x - S.ux * 0.2 * (mine ? 1 : -1), floorY(p.x, p.z) + 0.9 + rnd(-0.3, 0.3), p.z); });
    dust(p0.x, p0.z, 3);
    const gap = 0.45, hits = ev.hits;
    cue(def, 0.28 + 0.11);   // the slap lands CONTACT (src/slap.js, 0.11 s) after the swing starts
    later(0.28, () => {
      if (!S) return; o.run = 0;
      hits.forEach((n, k) => later(k * gap, () => {
        if (k + 1 < hits.length) cue(def, gap + 0.11);   // the next hit's ring
        if (!S) return;
        const contact = () => { impact(def, k, ev, k === hits.length - 1); return chest(def); };
        if (mine) { if (!swing(contact)) contact(); else play('swish', 0.7); }
        else { if (theirHand.start(contact)) play('swish', 0.7); else contact(); }
        o.lift = 0; hop(o, 0.12, 0.2);
      }));
      later(gap * (hits.length - 1) + 0.5, () => {   // back to the mark with a hop
        if (!S) return; tw(o, 'f', 0, 0.42); hop(o, 0.55, 0.42);
        later(0.42, () => { if (!S) return; const p = posOf(atk); dust(p.x, p.z, 4); play('sf-land', 0.8); later(0.25, () => done(ev)); });
      });
    });
  }
  // the finisher: the crowd roars, the player leaps high over the ring and comes down with a slap that shakes the ground
  function playFinale(ev) {
    const o = F.you, dist = MARK * 2 - REACH;
    bigBanner(T('Gran Finali!', 'Grand Finale!')); play('sf-cheer', 1); cheer(1); slowmo(0.5, 0.45);
    later(0.35, () => { if (!S) return; play('sf-dash', 1); tw(o, 'f', dist, 0.7, k => k); hop(o, 1.7, 0.7); tw(o, 'roll', Math.PI * 2, 0.7, k => k); });
    cue('them', 0.35 + 0.7);
    later(1.05, () => {
      if (!S) return; o.roll = 0;
      const p = posOf('them'), y = floorY(p.x, p.z);
      impact('them', 0, ev, true); S.trauma = 1; slowmo(0.35, 0.15);
      for (let i = 0; i < 3; i++) later(i * 0.08, () => S && spawn(art().ring, { x: p.x, y: y + 0.1 + i * 0.25, z: p.z, s0: 0.5, s1: 4.5 + i, life: 0.5, op: 0.9, color: 0xf5d77a }));
      dust(p.x, p.z, 12); play('sf-land', 1);
    });
    later(1.6, () => { if (!S) return; tw(o, 'f', 0, 0.45); hop(o, 0.6, 0.45); });
    later(2.3, () => done(ev));
  }
  // a feint: the player hops aside, he lunges past and trips
  function playTrick(ev) {
    const you = F.you, them = F.them;
    shout(car.x, floorY(car.x, car.z) + 1.9, car.z, T('Ccà sugnu!', 'Over here!'));
    tw(you, 's', -1.1, 0.25); hop(you, 0.35, 0.3); play('sf-dash', 0.6);
    cue('them', 0.6);
    later(0.2, () => { if (!S) return; them.run = 1; tw(them, 'f', MARK * 2 + 0.4, 0.4, k => k * k); play('sf-dash', 0.8); });
    later(0.6, () => {
      if (!S) return; them.run = 0; impact('them', 0, ev, true);
      them.roll = -1.1; tw(them, 'roll', 0, 0.6); const p = posOf('them'); dust(p.x, p.z, 6); play('sf-land', 1);
    });
    later(1.1, () => { if (!S) return; tw(them, 'f', 0, 0.5); hop(them, 0.4, 0.5); tw(you, 's', 0, 0.35); });
    later(1.75, () => done(ev));
  }
  // a shout: he leans in and rings of voice travel to the player
  function playShout(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : 'them', def = mine ? 'them' : 'you', o = F[atk];
    tw(o, 'f', 0.5, 0.2); o.roll = mine ? -0.15 : 0.15; tw(o, 'roll', 0, 0.8);
    const a = chest(atk);
    shout(a.x, a.y + 0.8, a.z, mine ? T('Oooh!', 'Oi!') : T('Ma cu ti cunusci?!', 'Who even are you?!'));
    play('sf-shout', 1);
    for (let i = 0; i < 4; i++) later(0.12 + i * 0.1, () => {
      if (!S) return; const p = chest(atk), q = chest(def), d = 0.5;
      spawn(art().ring, { x: p.x, y: p.y + 0.3, z: p.z, s0: 0.3, s1: 1.4, life: d, vx: (q.x - p.x) / d, vy: -0.4, vz: (q.z - p.z) / d, op: 0.7 });
    });
    cue(def, 0.62); later(0.62, () => impact(def, 0, ev, true));
    later(0.8, () => S && tw(o, 'f', 0, 0.3));
    later(1.3, () => done(ev));
  }
  // the tap cue: a ring round the target that closes exactly when the hit lands (yellow: your hit, tap for Precisu; blue: his, tap for Paratu)
  function cue(def, t) {
    if (!S) return;
    const d = Math.min(CUE_S, t), start = () => { if (!S) return; const q = chest(def); S.cueEnd = S.clock + d; S.tapLock = false; qteShow(def, d); spawn(art().ring, { ...q, s0: 1.9, s1: 0.5, life: d, lin: true, op: 0.95, color: def === 'them' ? 0xffd25e : 0x8fd0ff }); };
    if (t > d) later(t - d, start); else start();
  }
  // the big prompt (Paper Mario style, the owner 6 Dec 2026: "make it painfully clear"): a button over the target and a ring closing on it; it lights up when it's time
  const glyph = () => (S.padSeen ? 'A' : matchMedia('(pointer: coarse)').matches ? T('Tocca!', 'Tap!') : T('Spaziu', 'Space'));
  function qteShow(def, d) {
    qteDrop();
    const el = document.createElement('div'); el.className = 'sf-qte ' + (def === 'them' ? 'atk' : 'def');
    el.innerHTML = `<i class="ring"></i><b>${esc(glyph())}</b><span>${esc(def === 'them' ? T('Precisu!', 'Precise!') : T('Parala!', 'Block it!'))}</span>`;
    root.appendChild(el); S.qte = { el, def, end: S.clock + d, d };
    if (!S.qteSeen) { S.qteSeen = true; slowmo(d, 0.55); }   // the first one of a fight comes in slow, to be read
  }
  function qteDrop() { if (S?.qte) { S.qte.el.remove(); S.qte = null; } }
  function qteResult(text, cls) {
    const at = S.qte ? { x: parseFloat(S.qte.el.style.left), y: parseFloat(S.qte.el.style.top) } : { x: innerWidth / 2, y: innerHeight * 0.4 };
    qteDrop();
    const el = dom('sf-qres ' + cls, esc(text), 0.9); el.style.left = at.x + 'px'; el.style.top = at.y + 'px';
  }
  function updateQte() {
    const q = S.qte; if (!q) return;
    const p = chest(q.def), sc = toScreen(p.x, p.y + 0.35, p.z), left = q.end - S.clock, k = clamp01(left / q.d);
    q.el.style.left = Math.round(sc.x) + 'px'; q.el.style.top = Math.round(sc.y) + 'px';
    q.el.firstChild.style.transform = `translate(-50%, -50%) scale(${(1 + 1.9 * k).toFixed(3)})`;
    q.el.classList.toggle('now', left <= TAP_WIN && !S.tapLock); q.el.classList.toggle('lost', S.tapLock);
    if (left < -LATE_WIN - 0.05 && !S.late) qteDrop();
  }
  // a tap that counted: the rules change the hit (src/sfida-rules.js tap), the screen says so
  function judge(def, k, ev, kind, late) {
    const before = ev.hits[k], n = tap(S.duel, ev, k, kind);
    qteResult(kind === 'precisu' ? T('Precisu!', 'Precise!') : T('Paratu!', 'Blocked!'), kind);
    play(kind === 'precisu' ? 'sf-crit' : 'sf-ready', 0.8);
    const q = chest(def);
    if (kind === 'paratu') spawn(art().ring, { ...q, s0: 0.4, s1: 1.8, life: 0.3, color: 0x8fd0ff });
    if (late && n) { pop(q.x, q.y + 0.9, q.z, kind === 'precisu' ? `−${n}` : `+${n}`, '', kind === 'precisu' ? 'mine' : 'tap paratu'); }
    S.shown[def] = kind === 'paratu' ? Math.min(S.duel[def].pac, Math.max(S.shown[def], S.duel[def].pac)) : Math.max(S.duel[def].pac, S.shown[def] - (late ? n : 0));
    void before; paintBars();
  }
  function tapPress() {
    if (!S || !S.cur || S.phase !== 'fight') return false;
    if (S.late && S.clock <= S.late.until) { const l = S.late; S.late = null; judge(l.def, l.k, l.ev, l.kind, true); return true; }
    if (S.cueEnd < 0) return true;
    if (S.cueEnd - S.clock > TAP_WIN) S.tapLock = true;   // too early: this ring is lost
    else S.tapT = S.clock;
    return true;
  }
  function slowmo(d, k) { if (!S) return; if (S.slow <= 0 || k <= S.slowK) { S.slow = d; S.slowK = k; } }

  // KO: the loser flies back, spins, lands flat with stars round the head; the winner hops; the crowd goes wild
  function ko(winner) {
    const loser = winner === 'you' ? 'them' : 'you', lo = F[loser], wo = F[winner];
    S.phase = 'ko'; root.classList.remove('sf-fight'); paintPanel(); paintAtb();
    const land = (() => { const keep = lo.f; lo.f = -2.1; const p = posOf(loser); lo.f = keep; return p; })();
    S.koAt = land; setShot('ko', loser);
    slowmo(0.9, 0.3);
    bigBanner('KO!'); play('sf-ko', 1); play('sf-cheer', 1); flash(); S.trauma = 0.8; S.punch = 0.6;
    tw(lo, 'f', -2.1, 0.7, k => k * (2 - k)); hop(lo, 1.0, 0.7);
    const dir = loser === 'you' ? 1 : -1; tw(lo, 'roll', dir * (Math.PI * 2 + Math.PI / 2), 0.7, k => k);
    cheer(1);
    later(0.72, () => {
      if (!S) return; lo.roll = dir * Math.PI / 2; dust(land.x, land.z, 8); play('sf-land', 1); S.trauma = 0.5;
      hop(lo, 0.15, 0.25);
      for (let i = 0; i < 3; i++) spawn(art().star, { x: 0, y: 0, z: 0, s0: 0.28, s1: 0.28, life: 4, add: false, orbit: { x: land.x, y: floorY(land.x, land.z) + 0.5, z: land.z, r: 0.38, a: i * 2.1, w: 3.2 } });
    });
    later(1.0, () => { if (!S) return; hop(wo, 0.5, 0.45); cheer(1); });
    later(1.6, () => { if (!S) return; hop(wo, 0.5, 0.45); const t = TYPES[S.type], c = chest(winner === 'you' ? 'you' : 'them'); if (winner === 'them') shout(c.x, c.y + 0.9, c.z, T(t.won[0], t.won[1])); });
    later(2.4, () => { if (!S) return; setShot('end'); if (winner === 'you') { const t = TYPES[S.type], p = posOf('them'); shout(p.x, floorY(p.x, p.z) + 0.9, p.z, T(t.lost[0], t.lost[1])); } });
    later(3.0, finish);
  }
  function runAway() {
    S.phase = 'ko'; root.classList.remove('sf-fight'); paintPanel(); paintAtb();
    play('sf-boo', 1); setShot('end');
    const c = S.c; shout(c.x, c.y + 1.9, c.z, T('Scappa, scappa!', 'Off you run!'));
    F.you.run = 1; tw(F.you, 'f', -6, 1.4, k => k);
    later(1.5, () => { if (S) { F.you.run = 0; finish(); } });
  }
  function finish() {
    if (!S) return;
    const d = S.duel, won = d.over === 'you', fled = d.over === 'fled';
    S.phase = 'end'; paintPanel();
    const el = document.createElement('div'); el.className = 'sf-end';
    el.innerHTML = `<h2>${esc(won ? T('Vincisti!', 'You won!') : fled ? T('Scappasti', 'You ran') : T('Persi', 'You lost'))}</h2>
      <p>${esc(won ? T('Ci finìu a pacienza: KO.', 'He ran out of patience: KO.') : fled ? T('A prossima vota.', 'Next time.') : T('Ti finìu a pacienza. Nun ti costa nenti.', 'You ran out of patience. It costs you nothing.'))}</p>
      <div><button type="button" data-do="again">${esc(T('N’autra vota', 'Again'))}</button><button type="button" data-do="out">${esc(T('Nesci', 'Leave'))}</button></div>`;
    root.appendChild(el); S.endEl = el; S.endFocus = 0; paintEnd();
    el.querySelector('[data-do=again]').addEventListener('click', again);
    el.querySelector('[data-do=out]').addEventListener('click', close);
  }
  function paintEnd() { if (!S?.endEl) return; [...S.endEl.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('focus', S.padSeen && i === S.endFocus)); }
  function again() {
    if (!S) return; const { type, cx, cz, a, id, crowd, variant } = S;
    close(); leaving = null; pedestrians.remove(id); for (const m of crowd) pedestrians.remove(m.id);
    start(type, { x: cx, z: cz, a, variant });
  }

  // ---------------------------------------------------------------- step 3: the Sfida in the street (behind the staging flag ?sfidastreet, or localStorage pd.sfida.street = '1')
  // Living streets (src/pedestrians.js) fires 'pd-grudge' when a bold person you slapped or bumped comes back at you. The first time, src/brawl.js plays it (one slap back, the funny
  // way). If it happens again within GRUDGE_S seconds and GRUDGE_R metres, this takes the person instead (a capture listener runs before brawl.js's): they challenge you, and if
  // you accept a ring opens in the nearest open area (findRing). Nothing here runs without the flag.
  const STREET_ON = /[?&]sfidastreet\b/.test(location.search) || (() => { try { return localStorage.getItem('pd.sfida.street') === '1'; } catch (e) { return false; } })();
  const GRUDGE_S = 10, GRUDGE_R = 15, OFFER_S = 8, SEARCH_R = 40;
  let lastGrudge = null, offer = null;
  addEventListener('pd-grudge', e => {
    const d = e.detail; if (!STREET_ON || d.ok || S || offer || game.state !== 'play') return;
    const now = performance.now() / 1000, again_ = lastGrudge && now - lastGrudge.t < GRUDGE_S && Math.hypot(d.x - lastGrudge.x, d.z - lastGrudge.z) < GRUDGE_R;
    lastGrudge = { t: now, x: d.x, z: d.z };
    if (!again_) return;   // the first time: the funny slap back of src/brawl.js
    const ring = findRing(car.x, car.z); if (!ring) return;
    const id = pedestrians.spawnScripted(d.v, d.x, d.z); if (id < 0) return;
    d.ok = true; lastGrudge = null;
    offer = { id, v: d.v, ring, t: 0, pad: {} };
    pedestrians.face(id, car.x, car.z);
    const c = pedestrians.puppet(id); shout(d.x, (c ? c.y : groundY(d.x, d.z)) + 1.9, d.z, T('Ah sì? Facemu na sfida, allura!', 'Oh yeah? Let’s settle it, then!'));
    const el = document.createElement('div'); el.className = 'sf-offer';
    el.innerHTML = `<b>${esc(T('Sfida!', 'Sfida!'))}</b><button type="button" data-do="yes">${esc(T('Accetta', 'Accept'))} <small>Enter · Y</small></button><button type="button" data-do="no">${esc(T('Lassa iri', 'Let it go'))}</button>`;
    document.body.appendChild(el); offer.el = el;
    el.querySelector('[data-do=yes]').addEventListener('click', acceptOffer);
    el.querySelector('[data-do=no]').addEventListener('click', () => dropOffer(true));
    play('sf-ready', 0.8);
  }, true);
  function dropOffer(said) {
    if (!offer) return; const o = offer; offer = null; o.el?.remove();
    const c = pedestrians.puppet(o.id);
    if (c) { if (said) shout(c.x, c.y + 1.9, c.z, T('Cacasotta!', 'Chicken!')); const a = Math.atan2(c.x - car.x, c.z - car.z); pedestrians.walkTo(o.id, c.x + Math.sin(a) * 25, c.z + Math.cos(a) * 25, 1.4, () => pedestrians.remove(o.id)); }
    setTimeout(() => pedestrians.remove(o.id), 20000);
  }
  function acceptOffer() {
    if (!offer) return; const o = offer; offer = null; o.el?.remove();
    const f = document.createElement('div'); f.className = 'sf-fade'; document.body.appendChild(f);   // a quick dip to black while everyone takes their place
    setTimeout(() => { pedestrians.remove(o.id); if (!start('picciottu', { x: o.ring.x, z: o.ring.z, a: o.ring.a, variant: o.v })) dropOffer(false); }, 280);
    setTimeout(() => f.remove(), 700);
  }
  function updateOffer(dt) {
    if (!offer) return;
    if (game.state !== 'play') return;
    offer.t += dt;
    const c = pedestrians.puppet(offer.id); if (c) { c.state = 'stand'; pedestrians.face(offer.id, car.x, car.z); }
    const gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected), y = !!gp?.buttons[3]?.pressed;
    if (y && !offer.pad.y) { offer.pad.y = y; return acceptOffer(); } offer.pad.y = y;
    if (offer.t > OFFER_S || !car.onFoot || !c || Math.hypot(c.x - car.x, c.z - car.z) > GRUDGE_R) dropOffer(offer.t > OFFER_S);
  }
  // the nearest open area for a ring: a centre whose whole circle (RING_R + room for the crowd) is walkable ground on the same level, nearer is better, carriageway or grass
  // (walkAt class 2) costs a little more than paving, never in the Albero Falcone's quiet circle. Returns { x, z, a } (a: the fight's axis, across the way the player came) or null
  function findRing(px, pz) {
    const R = RING_R + 1.2, probe = []; for (const r of [0, 2, 3.6, R]) for (let k = 0, n = r ? Math.round(r * 2.2) : 1; k < n; k++) probe.push([Math.cos(k / n * 6.283) * r, Math.sin(k / n * 6.283) * r]);
    let best = null;
    for (let r = 0; r <= SEARCH_R; r += 2) {
      for (let k = 0, n = r ? Math.round(r * 1.6) : 1; k < n; k++) {
        const x = px + Math.cos(k / n * 6.283) * r, z = pz + Math.sin(k / n * 6.283) * r;
        if (nearAlbero(x, z, 25 + R)) continue;
        const y0 = floorY(x, z); let road = 0, ok = true;
        for (const [dx, dz] of probe) { const w = pedestrians.walkAt(x + dx, z + dz); if (!w || Math.abs(floorY(x + dx, z + dz) - y0) > 0.45) { ok = false; break; } if (w === 2) road++; }
        if (!ok) continue;
        const cost = r + road / probe.length * 12;
        if (!best || cost < best.cost) best = { x, z, cost, a: Math.atan2(x - px, z - pz) + Math.PI / 2 };
      }
      if (best && best.cost <= r) break;   // nothing further out can beat it
    }
    if (DEBUG && best) console.log('[sfida] ring at', best.x.toFixed(1), best.z.toFixed(1), 'cost', best.cost.toFixed(1));
    return best;
  }

  // ---------------------------------------------------------------- input: keys and the pad (the touch screen uses the buttons themselves)
  addEventListener('keydown', e => {
    if (offer && !S && game.state === 'play' && (e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); acceptOffer(); return; }
    if (!S || game.state !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (!/^(Escape|KeyP|Tab|F\d+)$/.test(e.code)) e.stopImmediatePropagation();   // nothing else of the street hears the keys (walk, jump, slap, call, the digits' teleports); the pause still does
    if (S.endEl) {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); (S.endFocus ? close : again)(); }
      else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { S.padSeen = true; S.endFocus ^= 1; paintEnd(); }
      return;
    }
    if (e.code === 'KeyT' && !e.repeat) { toggleWait(); return; }
    if ((e.code === 'Space' || ((e.code === 'Enter' || e.code === 'NumpadEnter') && S.cur)) && !e.repeat) { e.preventDefault(); tapPress(); return; }
    const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[e.code];
    if (n !== undefined && !e.repeat) { e.preventDefault(); choose(n); return; }
    if (e.code === 'KeyR') { S.fleeHeld.key = true; e.preventDefault(); return; }
    const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 }[e.code];
    if (mv) { e.preventDefault(); S.padSeen = true; S.focus = (S.focus + mv + 4) % 4; paintFocus(); return; }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); choose(S.focus); }
  }, true);
  addEventListener('keyup', e => { if (S && e.code === 'KeyR') S.fleeHeld.key = false; });
  function pollPad() {
    const gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected); if (!gp) return;
    const b = i => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4), ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const now = { a: b(0), bb: b(1), y: b(3), l: b(14) || ax < -0.5, r: b(15) || ax > 0.5, u: b(12) || ay < -0.5, d: b(13) || ay > 0.5 };
    const was = S.pad, edge = k => now[k] && !was[k]; S.pad = now;
    if (Object.values(now).some(Boolean)) S.padSeen = true;
    if (S.endEl) { if (edge('l') || edge('r')) { S.endFocus ^= 1; paintEnd(); } if (edge('a')) (S.endFocus ? close : again)(); return; }
    S.fleeHeld.pad = now.bb;
    if (edge('y')) toggleWait();
    const mv = edge('l') ? -1 : edge('r') ? 1 : edge('u') ? -2 : edge('d') ? 2 : 0;
    if (mv) { S.focus = (S.focus + mv + 4) % 4; paintFocus(); }
    if (edge('a') && !(S.cur && tapPress())) choose(S.focus);
  }

  // ---------------------------------------------------------------- every frame
  function update(dt) {
    if (leaving) leaving.t += dt;
    if (blessT > 0 && game.state === 'play') blessT = Math.max(0, blessT - dt);
    updateOffer(dt);
    if (!S) return;
    const paused = game.state !== 'play';
    root.hidden = paused;
    if (paused) return;
    S.t += dt;
    pollPad();
    // hit-stop and slow motion: the fight's own time
    let sdt = dt; if (S.slow > 0) { S.slow -= dt; sdt = dt * S.slowK; }
    S.sdt = sdt; S.clock += sdt;
    for (let i = 0; i < timers.length; i++) { const k = timers[i]; k.t -= sdt; if (k.t <= 0) { timers.splice(i--, 1); k.fn(); if (!S) return; } }
    for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += sdt; const k = clamp01(w.t / w.d); if (w.k !== 'lift') w.o[w.k] = w.a + (w.b - w.a) * w.e(k); if (k >= 1) tweens.splice(i, 1); }
    for (const side of ['you', 'them']) { const o = F[side]; if (o.hopD > 0) { o.hopT += sdt; const k = clamp01(o.hopT / o.hopD); o.lift = o.hopH * 4 * k * (1 - k); if (k >= 1) { o.hopD = 0; o.lift = 0; } } }
    // the ATB clock
    if (S.phase === 'fight') {
      const frozen = waitMode && ready();
      if (!frozen) for (const side of ['you', 'them']) {
        if (S.bars[side] >= 1 || queued(side)) continue;
        S.bars[side] = Math.min(1, S.bars[side] + sdt / S.duel[side].atb);
        if (S.bars[side] >= 1) {
          if (side === 'you') { charge(S.duel, 'you'); play('sf-ready', 0.8); paintPanel(); }
          else S.queue.push({ side: 'them' });
        }
      }
      next();
    }
    paintAtb();
    // the crowd's bounces run out
    for (const m of S.crowd) if (m.t > 0 && (m.t -= dt) <= 0) pedestrians.setBounce(m.id, false);
    // the player: on the mark plus the show's offsets, always facing him (walk cells while dashing)
    const c = S.c, py = posOf('you');
    car.x = py.x; car.z = py.z; car.vx = car.vz = 0; car.vf = F.you.run ? 5 : 0;
    const idle = S.phase === 'fight' && !S.cur;
    if (c) {
      if (S.phase !== 'intro') {
        const pt = posOf('them'); c.state = 'stand'; c.x = pt.x; c.z = pt.z;
        c.pose = F.them.run ? 1 + (Math.floor(S.t * 12) & 3) : -1;
        const bob = idle ? 0.03 * (1 + Math.sin(S.t * 5.2)) + (S.bars.them > 0.85 ? 0.06 * Math.abs(Math.sin(S.t * 9)) : 0) : 0;
        c.lift = F.them.lift + bob; c.roll = F.them.roll;
      }
      car.th = S.phase === 'ko' && S.duel.over === 'fled' ? Math.atan2(-S.ux, -S.uz) : Math.atan2(c.x - car.x, c.z - car.z);
      c.th = Math.atan2(car.x - c.x, car.z - c.z);
      theirHand.update(sdt, c.x, c.y, c.z, c.th);
      if (!S.el.int.hidden) { const s = toScreen(c.x, c.y + c.lift + 2.25, c.z); S.el.int.style.left = Math.round(s.x) + 'px'; S.el.int.style.top = Math.round(s.y) + 'px'; S.el.int.style.visibility = s.ok ? '' : 'hidden'; }
    }
    S.youBob = idle ? 0.025 * (1 + Math.sin(S.t * 4.6 + 1)) + (ready() ? 0.07 * Math.abs(Math.sin(S.t * 7)) : 0) : 0;
    // Scappa: held for HOLD_FLEE
    const held = S.phase === 'fight' && (S.fleeHeld.pointer || S.fleeHeld.key || S.fleeHeld.pad);
    S.fleeT = held ? S.fleeT + dt : 0;
    S.el.fleeBar.style.width = Math.min(100, S.fleeT / HOLD_FLEE * 100) + '%';
    if (S.fleeT >= HOLD_FLEE) { S.fleeT = 0; S.fleeReq = true; }
    if (S.late && S.clock > S.late.until) { S.late = null; qteResult(T('Mancatu', 'Missed'), 'miss'); }
    updateQte();
    S.shot.t += dt;
    updateFx(sdt); updatePops(dt);
  }

  // ---------------------------------------------------------------- the camera: shots, eased toward, with shake and punch
  function setShot(name, side = 'you') { if (S) S.shot = { name, t: 0, side }; }
  const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _q = new THREE.Quaternion();
  function shotPose(out, look) {
    const s = S.shot, C = { x: S.cx, y: floorY(S.cx, S.cz), z: S.cz }, u = { x: S.ux, z: S.uz }, n = { x: S.nx, z: S.nz };
    const at = (bx, by, bz, du, dn, h) => out.set(bx + u.x * du + n.x * dn, by + h, bz + u.z * du + n.z * dn);
    let rate = 3;
    // calm on purpose (the owner, 6 Dec 2026: "way too jarring"): every shot is a variation of the side view, eased slowly, no swings round the fighters
    if (s.name === 'intro') {   // a wide, high view of the ring settling down into the side view
      const k = sm(clamp01(s.t / 3));
      at(C.x, C.y, C.z, 0, CAM.side + 3 * (1 - k), CAM.up + 2.2 * (1 - k));
      look.set(C.x, C.y + CAM.look, C.z); rate = 1.6;
    } else if (s.name === 'attack' || s.name === 'shout') {   // a gentle push in, a little toward the one attacking
      const du = s.side === 'you' ? -0.5 : 0.5;
      at(C.x, C.y, C.z, du, CAM.side - 0.9, CAM.up - 0.1);
      look.set(C.x - u.x * du * 0.6, C.y + CAM.look, C.z - u.z * du * 0.6); rate = 1.5;
    } else if (s.name === 'ko') {   // closer on the one on the ground, drifting slowly
      const L = S.koAt, a = s.t * 0.12, ly = floorY(L.x, L.z);
      out.set(L.x + (n.x * Math.cos(a) + u.x * Math.sin(a)) * 3.6, ly + 1.4, L.z + (n.z * Math.cos(a) + u.z * Math.sin(a)) * 3.6);
      look.set(L.x, ly + 0.5, L.z); rate = 1.3;
    } else if (s.name === 'end') {   // back and up a little
      at(C.x, C.y, C.z, 0, CAM.side + 2.2, CAM.up + 1.2); look.set(C.x, C.y + 0.8, C.z); rate = 1.2;
    } else {   // idle: the side view, breathing a little
      at(C.x, C.y, C.z, Math.sin(S.t * 0.25) * 0.3, CAM.side, CAM.up + Math.sin(S.t * 0.4) * 0.04);
      look.set(C.x, C.y + CAM.look, C.z); rate = 1.6;
    }
    return rate;
  }
  function camera_(cam, dt, chase) {
    if (S) {
      const rate = shotPose(_p, _l), k = 1 - Math.exp(-rate * dt);
      S.cam.p.lerp(_p, k); S.cam.look.lerp(_l, k);
      S.trauma = Math.max(0, S.trauma - dt * 1.6); S.punch = Math.max(0, S.punch - dt * 2.5);
      cam.position.copy(S.cam.p);
      if (S.punch > 0) cam.position.lerp(S.cam.look, S.punch * 0.05);
      const tr = S.trauma * S.trauma * 0.07; if (tr) cam.position.add(_p.set(rnd(-tr, tr), rnd(-tr, tr), rnd(-tr, tr)));
      cam.lookAt(S.cam.look);
      return;
    }
    if (leaving) {
      chase(); _p.copy(cam.position); _q.copy(cam.quaternion);
      const k = Math.min(1, leaving.t / 1.1), e = sm(k);
      cam.position.lerpVectors(leaving.p, _p, e); cam.quaternion.slerpQuaternions(leaving.q, _q, e);
      if (k >= 1) leaving = null;
    }
  }

  return {
    start, close,
    active: () => !!S,
    findRing, offer: () => offer && { t: offer.t, ring: offer.ring },
    debug: () => S && { cue: S.cueEnd < 0 ? null : +(S.cueEnd - S.clock).toFixed(3), blessed: S.duel.blessed, phase: S.phase, t: +S.t.toFixed(2), bars: { ...S.bars }, queue: S.queue.length, cur: S.cur && S.cur.side, shot: S.shot.name, wait: waitMode, c: S.c && [S.c.x, S.c.z, S.c.state], duel: S.duel, crowd: S.crowd.length },
    choose,
    camOn: () => !!S || !!leaving,
    camera: camera_,
    lean: () => (S ? F.you.roll : 0),
    lift: () => (S ? F.you.lift + (S.youBob || 0) : 0),
    update,
  };
}
