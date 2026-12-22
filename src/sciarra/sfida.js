import { readPad } from '../ui/read-pad.js';
import { createRoadRage } from '../traffic/road-rage.js';
import { LPC_PX } from '../../assets/peds/lpc/cast.js';
import { pantry, foodCss } from './spisa-ui.js';
import { ITEMS } from '../spisa/items.js';
import { remoteMeal, replayItem, replayTurn } from './pvp-food.js';
import { allowed, eat, initFood, rate, alcohol, CODES, MEAL_MAX, FIGHT_ITEM_LIMIT, COFFEE_RATE, drinkPower, shieldHits } from './spisa-rules.js';
// A Sciarra, the street fight (the owner's name for it, 6 Dec 2026; design: https://claude.ai/artifact/Bwr7ftL14HpgNgP6Q4WL1r; the code still says sfida): the rules (src/sciarra/sfida-rules.js)
// on an ATB clock, in a ring that opens in the nearest open area when slapped people fight back (the more slaps, the more foes; cousins join in), dressed like a corner of the
// street, with a cheering crowd, old-Final-Fantasy step-in attacks, timed taps, sprite effects and KOs; the beaten recover once the ring closes. Test link: ?sfida=picciottu (src/main.js); ?nosciarra turns the street trigger off.
//   createSfida(env) -> { start(type, { x, z, a }), close(), active(), camOn(), camera(cam, dt, chase), lean(), lift(), debug(), update(dt) }
//   env: { scene, camera, car, pedestrians, groundY, floorY (the walking surface: kerbs and raised beds included), shout, sfx, shake(k), swing(contact) -> bool (the player's own slap, src/sciarra/slap.js via main.js), game }
// While one is open the player stands on their mark (main.js skips walkPhysics), the camera is ours, the street HUD steps aside (html.pd-sfida), and the opponent and the crowd are
// scripted people of the street (pedestrians.spawnScripted). The ring's dressing (crates, chairs, poles, string lights) is a handful of instanced boxes made here and thrown away after.
// ATB (the owner, 6 Dec 2026): both time bars fill all the time; a full bar is one action. They always wait: the clock stops while the player chooses (no switch, the owner 6 Dec 2026).
import { runSpeed } from '../streetlife/street-walks.js';
import { makeTubo } from './tubo.js';
import * as THREE from 'three';
import { createSlap, handArt } from './slap.js';
import { createCoop } from './coop.js';
import { recoverFighter } from './brawl.js';
import { T } from '../core/lang.js';
import { nearAlbero } from '../landmarks/albero-falcone.js';
import { rollOpponent, opponentGuide } from './opponent.js';
import { dangerAt, streetOdds, setStreetHeat } from '../city/danger.js';   // the quarter's temper (the owner, 11 Dec 2026): who slaps back, who stops you, how many join in
import { strikeHooks } from '../jobs/civic-hook.js';
import { loadout as savedMoves, wins, addWin, pvpAdd, pvpRecord, styleIcon, moveName, targetIcon, targetName } from './mossi.js';
import { perks, winPay, EFFECT, MAX_LEVEL } from './skills.js';
import { createRivalSprite } from './rival-sprite.js';
import { createWatch, fightInfo, kindCode, blowCode, blowRoll, leftOf } from './watch.js';   // somebody else's Sciarra seen from the street, and what mine tells them   // the skill tree's perks (Mastrìa)
import { damage, createDuel, act, actRemote, rivalDown, PVP, maxBlow, minTaken, PLAYER, BLESS_PAC, charge, fill, foeCan, flee, fleeHold, intent, healAvailable, canUse, costOf, power, guard, addFoe, MAX_FOES, MOVES, POOL, FOE_TYPES, TYPES, STYLE_NAME, SCIATU_MAX, BEATS } from './sfida-rules.js';

const FAN_LEFT = /[?&]mosse=left\b/.test(location.search);   // ?mosse=left: the move fan on the left edge, to compare (the owner, 7 Dec 2026)
const MARK = 2.0;          // metres from the ring's centre to each fighter's mark
const FAN_MIN = 0.78, DU_MAX = 1.5, OFF_MAX = MARK + 0.8;   // how far the idle camera may step back and slide to make room for the moves between the player and the pad's column (the slide was MARK + 0.3 before the column); where that is still not room enough the fan itself shrinks, to FAN_MIN at the least
const RING_R = 4.2;        // the chalk circle's radius
const REACH = 0.95;        // how close a step-in attack stops from the target
const CAM = { side: 4.6, up: 1.5, look: 0.95 };   // the fight's side view, metres
const CROWD = 10;          // people round the ring
const STREET = ['coppola', 'vendor', 'teen', 'signora', 'nonno', 'ragazzo2', 'teen2', 'coppola2', 'tifoso', 'tifosa', 'skinny', 'shopper', 'macellaio', 'nonna3', 'cameriere'];
const CHEERS = [['Dàcci!', 'Go on!'], ['Uuuh!', 'Ooh!'], ['Forza!', 'Come on!'], ['Chi timpulata!', 'What a slap!'], ['Talìa, talìa!', 'Look, look!'], ['Bravu!', 'Nice!']];   // DRAFTS (Cademia Siciliana check)
const DEBUG = location.search.includes('debug');
const CHOOSE_S = 8;         // seconds to pick a move once your bar is full (the owner, 11 Dec 2026: "a timer for choosing a move (even in single player)"); when it runs out the turn is lost: the bar starts again from empty
const PVP_TOP_DMG = EFFECT.forza[MAX_LEVEL - 1], PVP_PAC_MAX = PLAYER.pac + EFFECT.pacienza[MAX_LEVEL - 1] + BLESS_PAC, PVP_HEAL_MAX = Math.max(...Object.values(MOVES).map(m => m.heal || 0)), PVP_SLACK_S = 2.5, PVP_TOP_FILL = 1 + EFFECT.ciatu[MAX_LEVEL - 1], PVP_OUCH_S = 15;   // the limits on what another player's game may send (pvpIn)
const CIVIC_TIER = 2;        // whoever is slapped for a civic offence (src/jobs/job-civic.js) is a passer-by, not the quarter's toughest: this danger level at most, wherever it happens
const FLEE_SHARE = 0.25;   // running off from a Sciarra in the street costs this much of what losing it would (src/player/vehicle-events.js 'pd-fermo-lost'), nothing in a quiet quarter
const TICKS = 15;          // a Pacienza bar is drawn in ticks, like the Garage's stat bars
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nm = o => T(o.it, o.en);
const u8 = n => Math.max(0, Math.min(255, Math.round(n) || 0));
const styleName = s => T(STYLE_NAME[s][0], STYLE_NAME[s][1]);
const sm = k => k * k * (3 - 2 * k);
const clamp01 = k => Math.max(0, Math.min(1, k));
const rnd = (a, b) => a + Math.random() * (b - a);

const CSS = `
html.pd-sfida #hud :is(.hz-top, .hz-map, .hz-social, .hz-bottom), html.pd-sfida .tc, html.pd-sfida .pd-act, html.pd-sfida #pd-wallet { display: none !important; }
.sf-ally { position:absolute; top:env(safe-area-inset-top,0px); left:50%; transform:translateX(-50%); padding:5px 12px; border-radius:0 0 12px 12px; background:#170d19ed; color:#9ff5da; font:800 14px system-ui; white-space:nowrap; pointer-events:none; }
html.pd-gp .sf-card .k { display:none; }
html.pd-gp .sf-card.focus .k { display:grid; background:none; }
html.pd-gp .sf-card .k > span, html.pd-gp .sf-card.focus .inf > span { display:none; }
html.pd-gp .sf-card:not(.focus) .inf .pdk { display:none; }
.sf-card .inf .pdk { font-size:.85em; }
.sf-flee .pdk { font-size:.9em; margin-left:.3em; }
html.pd-gp .sf-root .sf-plate.you .sf-flee { padding:0 calc(8 * var(--u)); white-space:nowrap; }
.sf-root { position: fixed; inset: 0; pointer-events: none; z-index: 45; font-family: var(--pd-sans); color: #fff; -webkit-user-select: none; user-select: none; overflow: hidden; }
.sf-root[hidden] { display: none; }
.sf-trans { position: fixed; inset: 0; z-index: 60; pointer-events: none; overflow: hidden; perspective: 900px; transform-style: preserve-3d; }   /* FF8-style: the frame freezes, cracks and shatters (the owner, 7 Dec 2026) */
.sf-trans > i, .sf-trans > div, .sf-trans svg { position: absolute; inset: 0; }
.sf-trans .back { background: radial-gradient(circle at var(--cx, 50%) var(--cy, 60%), #7a2350 0, #2a0c1c 55%, #120a0e 100%); opacity: 0; }
.sf-trans .shard { background: var(--img, #2a0c1c) no-repeat; }
.sf-trans svg { width: 100%; height: 100%; } .sf-trans svg path { fill: none; stroke: #fff; stroke-width: 2.4; stroke-linejoin: round; }
.sf-trans .band { inset: auto -10% auto -10%; top: 39%; height: 22%; transform: skewY(-6deg); }
.sf-trans .band i { position: absolute; inset: 0; background: #120a0e; transform: scaleX(0); transform-origin: 0 50%; border-top: max(4px, .6vw) solid var(--pd-pink); border-bottom: max(4px, .6vw) solid var(--pd-pink); }
.sf-trans b { position: absolute; left: 50%; top: 50%; font: italic 700 min(17vw, 24vh)/1 var(--pd-cond); text-transform: uppercase; letter-spacing: .01em; padding-right: .08em; color: #fff; text-shadow: max(4px, .7vw) max(4px, .7vw) 0 var(--pd-pink); white-space: nowrap; transform: translate(-50%, -57%) rotate(-6deg) scale(2.6); opacity: 0; }
.sf-trans .wipe { background: #fff; opacity: 0; }
.sf-pop { position: absolute; left: 0; top: 0; font: 700 30px/1 var(--pd-cond); color: #fff; -webkit-text-stroke: 1.5px #120a0e; paint-order: stroke fill; transform: translate(-50%, -50%); white-space: nowrap; text-align: center; }
.sf-pop.meal { font-size:clamp(16px,3.5vh,24px); max-width:min(220px,32vw); white-space:normal; line-height:1.1 }
.sf-pop.mine { color: #fff; } .sf-pop.theirs { color: #ff8a8a; }
.sf-pop.strong { font-size: 44px; color: #ffd25e; } .sf-pop.weak { font-size: 22px; color: #c9c3c6; }
.sf-pop small { display: block; font-size: 15px; letter-spacing: .08em; text-transform: uppercase; color: var(--pd-amber); }
.sf-pop.strong small { font-size: 18px; color: #fff; }
.sf-banner { position: absolute; left: 50%; top: 24%; transform: translate(-50%, -50%); white-space: nowrap; pointer-events: none; }
/* a line of the fight said out loud ("Truappu tardu!", "U tasciu chiamò so cucinu!"): it had no look of its own and showed as a few small white letters */
.sf-banner.move { top: 30%; background: var(--ink); color: #fff; font: italic 800 calc(26 * var(--u))/1 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; padding: calc(9 * var(--u)) calc(20 * var(--u)) calc(10 * var(--u)); border-bottom: calc(4 * var(--u)) solid var(--pk); }
.sf-banner.big { top: 38%; font: 400 96px/1 var(--pd-script); color: #fff; -webkit-text-stroke: 2px var(--pd-pink); paint-order: stroke fill; text-shadow: 0 6px 24px rgba(0,0,0,.6); animation: sf-slam 1.4s forwards; }
.sf-flash { position: absolute; inset: 0; background: #fff; animation: sf-fade .22s forwards; }
.sf-hurt { position: absolute; inset: 0; background: radial-gradient(ellipse at center, transparent 45%, rgba(210,20,40,.55)); animation: sf-fade .45s forwards; }
.sf-tapper { position: absolute; inset: 0; pointer-events: none; } .sf-root.sf-acting .sf-tapper { pointer-events: auto; }
.sf-robbed { color: #ff8a8a !important; }
.sf-pop.tap { font-size: 26px; letter-spacing: .06em; text-transform: uppercase; } .sf-pop.precisu { color: #ffd25e; } .sf-pop.paratu { color: #8fd0ff; }
.sf-offer { position: fixed; left: 50%; bottom: max(18px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 46; display: flex; gap: 8px; align-items: center; padding: 8px 10px; background: rgba(11,7,9,.88); border-radius: 12px; color: #fff; font-family: var(--pd-sans); animation: sf-up .3s; }
.sf-offer b { font: 400 30px/1 var(--pd-script); padding: 0 8px; -webkit-text-stroke: 1px var(--pd-pink); paint-order: stroke fill; }
.sf-offer button { font: 700 14px/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; color: #fff; background: rgba(255,255,255,.08); border: 1.5px solid rgba(255,255,255,.25); border-radius: 9px; padding: 9px 12px; cursor: pointer; }
.sf-offer button[data-do=yes] { border-color: var(--pd-pink); background: rgba(232,85,154,.32); } .sf-offer small { font-size: 10px; opacity: .7; margin-left: 4px; }
.sf-fade { position: fixed; inset: 0; z-index: 47; background: #000; pointer-events: none; animation: sf-dip .7s forwards; } @keyframes sf-dip { 0% { opacity: 0; } 40%, 55% { opacity: 1; } 100% { opacity: 0; } }
@keyframes sf-qnow { from { transform: translate(-50%, -50%) scale(1.08); } to { transform: translate(-50%, -50%) scale(1.22); } }
.sf-qres { position: absolute; transform: translate(-50%, -50%); font: 700 40px/1 var(--pd-cond); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; -webkit-text-stroke: 4px #120a0e; paint-order: stroke fill; animation: sf-qres .9s forwards; pointer-events: none; }
.sf-qres.precisu { color: #ffd25e; } .sf-qres.paratu { color: #8fd0ff; } .sf-qres.miss { color: #c9c3c6; font-size: 26px; }
@keyframes sf-qres { 0% { transform: translate(-50%, -50%) scale(.4); opacity: 0; } 15% { transform: translate(-50%, -50%) scale(1.25); opacity: 1; } 30% { transform: translate(-50%, -50%) scale(1); } 75% { opacity: 1; transform: translate(-50%, -80%); } 100% { opacity: 0; transform: translate(-50%, -110%); } }
.sf-end { position: absolute; left: 50%; top: 44%; transform: translate(-50%, -50%); min-width: min(360px, 80vw); padding: 18px 20px; background: rgba(11,7,9,.9); border-radius: 14px; text-align: center; pointer-events: auto; animation: sf-up .35s; }
.sf-end h2 { margin: 0 0 6px; font: 400 44px/1 var(--pd-script); color: #fff; -webkit-text-stroke: 1px var(--pd-pink); paint-order: stroke fill; }
.sf-end .sf-new { color: #ffcf4a; } .sf-end .sf-new b { color: #fff; }
.sf-end p { margin: 0 0 14px; font: 600 15px/1.3 var(--pd-sans); opacity: .85; }
.sf-end div { display: flex; gap: 10px; justify-content: center; }
.sf-root .sf-end button { min-width: 180px; min-height: 48px; border: 0; border-radius: 6px; background: #f48fbc; color: #140c11; font: 700 20px/1 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; padding: 0 22px; }
.sf-root .sf-end button.focus, .sf-root .sf-end button:hover { background: #ffb3d3; }
.sf-root:has(.sf-end) .sf-flee { visibility: hidden; }   /* nothing to run from once it is over */
.sf-root:not(.sf-fight) :is(.sf-fan, .sf-int, .sf-turn) { visibility: hidden; }
@keyframes sf-shake { 0%,100% { transform: none; } 20% { transform: translate(-6px, 2px); } 40% { transform: translate(5px, -2px); } 60% { transform: translate(-3px, 1px); } 80% { transform: translate(2px, 0); } }
@keyframes sf-glow { from { filter: brightness(1); } to { filter: brightness(1.35); } }
@keyframes sf-ready { from { box-shadow: 0 0 0 rgba(255,177,59,0); } to { box-shadow: 0 0 12px rgba(255,177,59,.55); } }
@keyframes sf-slide { 0% { opacity: 0; transform: translate(-80%, -50%); } 15% { opacity: 1; transform: translate(-50%, -50%); } 80% { opacity: 1; transform: translate(-50%, -50%); } 100% { opacity: 0; transform: translate(-30%, -50%); } }
@keyframes sf-slam { 0% { opacity: 0; transform: translate(-50%, -50%) scale(2.6); } 12% { opacity: 1; transform: translate(-50%, -50%) scale(.92); } 20% { transform: translate(-50%, -50%) scale(1.04); } 28%, 80% { opacity: 1; transform: translate(-50%, -50%) scale(1); } 100% { opacity: 0; transform: translate(-50%, -50%) scale(1.1); } }
@keyframes sf-fade { from { opacity: .85; } to { opacity: 0; } }
@keyframes sf-up { from { opacity: 0; transform: translateY(14px); } }
.sf-end { animation-name: sf-endup; } @keyframes sf-endup { from { opacity: 0; transform: translate(-50%, -40%); } to { opacity: 1; transform: translate(-50%, -50%); } }
/* ---- the HUD: design B3 "Persona x E33" (the owner picked layout B, then a Fable design pass, 6 Dec 2026; mockups https://claude.ai/artifact/2egDoieK2MbTLAkCHD5cbB).
   One leaning dock at the bottom (skewX -12deg): the four moves on top, you (health, time bar) bottom-left, Sciatu and Scappa bottom-right. Every timed prompt
   (attack, defence, the Timpulata's wind-up) has ONE home: the moves' row, where a rail shows two markers meeting under a diamond at contact. Foes: a name chip and
   a health bar over the head; their white balloon only when they wind up a hit. Sizes in u: 1px on a phone in landscape, up to 1.25px on a desktop. No glow anywhere. */
.sf-root { --u: clamp(1px, min(calc(100vw / 844), calc(100vh / 390)), 1.25px); --pk: #e8559a; --am: #f5a9c9; --gd: #ffcf4a; --ink: #120a0e; --well: #3a2530; font-family: var(--pd-cond); }
@media (max-height: 340px) { .sf-root { --u: .84px; } }   /* a 320 px tall phone: at 1 px the fourth move card lay half under the bottom bar (review of 12 Dec 2026) */
.sf-root button { font: inherit; color: inherit; margin: 0; cursor: pointer; touch-action: manipulation; }
.sf-help, .sf-mark { display: none !important; }
/* whose turn: a tab on top of the bottom strip (the owner, 7 Dec 2026) */
.sf-turn { grid-column: 1 / -1; justify-self: center; width: calc(440 * var(--u)); display: flex; margin-bottom: calc(-6 * var(--u)); transition: transform .15s, opacity .15s; }
/* the time left to pick a move (CHOOSE_S): a line over the banner that runs out to the left, red at the end */
.sf-turn { position: relative; } .sf-tmr { position: absolute; left: 0; right: 0; top: calc(-5 * var(--u)); height: calc(4 * var(--u)); background: #fff; transform-origin: 0 50%; transform: scaleX(0); } .sf-tmr.low { background: #ff4d4d; }
/* PvP: the other player's time bar under their name */
.sf-foes .sf-plate .sf-atb { align-self: stretch; height: calc(5 * var(--u)); min-width: calc(96 * var(--u)); border: 1px solid var(--ink); }
.sf-turn[hidden] { display: flex; opacity: 0; transform: translateY(calc(8 * var(--u))); }
.sf-turn b { background: var(--pk); color: var(--ink); font: italic 800 calc(14 * var(--u))/calc(22 * var(--u)) var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; padding: 0 calc(10 * var(--u)); white-space: nowrap; }
.sf-turn.no b { background: #fff; } .sf-turn.no { animation: sf-shake .3s; }
.sf-pips { position: relative; } .sf-pips.nag i:not(.on) { animation: sf-nagpip .3s steps(1) 3; } @keyframes sf-nagpip { 50% { border-color: #fff; scale: 1.15; } }   /* the empty diamonds blink, never filled (that would read as full) */
.sf-atb.nag { animation: sf-nag .3s steps(1) 3; } @keyframes sf-nag { 50% { background: rgba(255,255,255,.55); } }
.sf-plus { position: absolute; bottom: 100%; transform: translateX(-50%); font: italic 800 calc(13 * var(--u))/1 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; color: var(--pk); text-shadow: 0 0 calc(3 * var(--u)) var(--ink), 0 0 calc(3 * var(--u)) var(--ink); white-space: nowrap; pointer-events: none; animation: sf-plus 1.1s cubic-bezier(.2, .8, .2, 1) forwards; }
@keyframes sf-plus { 0% { translate: 0 calc(8 * var(--u)); scale: .6; opacity: 0; } 15% { scale: 1.15; opacity: 1; } 70% { opacity: 1; } 100% { translate: 0 calc(-16 * var(--u)); scale: 1; opacity: 0; } }
.sf-turn span { background: var(--ink); color: #fff; font: 600 calc(10 * var(--u))/calc(22 * var(--u)) var(--pd-cond); letter-spacing: .14em; text-transform: uppercase; padding: 0 calc(18 * var(--u)) 0 calc(10 * var(--u)); white-space: nowrap; }
.sf-turn.foe b { background: #fff; }
.sf-dock { position: absolute; left: 50%; bottom: max(calc(8 * var(--u)), env(safe-area-inset-bottom)); width: calc(780 * var(--u)); margin-left: calc(-390 * var(--u)); display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: calc(6 * var(--u)); transform: skewX(-12deg); transform-origin: 50% calc(24 * var(--u)); pointer-events: auto; }
/* the moves: a fan of slanted ink banners beside your fighter (the owner, 7 Dec 2026, after Persona 5: "quite sick"; no pink slash behind, a border on each,
   the style and cost under the name). Placed every frame next to the player (fanPlace); gone while a move plays or a prompt is up. Each banner is a big tap target. */
.sf-fan { position: absolute; left: 0; top: 0; transform: translateY(-50%); transform-origin: 0 50%; pointer-events: auto; }
.sf-root.sf-acting .sf-fan, .sf-root:has(.sf-dock.homing) .sf-fan { pointer-events: none; visibility: hidden; transition: visibility 0s .7s; }   /* hidden once the banners have folded away */
.sf-panel { display: flex; flex-direction: column; align-items: flex-start; gap: calc(6 * var(--u)); }
/* the fan on the left of the screen (the owner, 7 Dec 2026: "test having the mosse on the left"): right-aligned so a banner grows toward the fighters, mirrored slant offsets */
.sf-fan.left .sf-panel { align-items: flex-end; }
.sf-fan.left .sf-card:nth-child(1) { transform: rotate(-9deg) translateX(calc(-4 * var(--u))); } .sf-fan.left .sf-card:nth-child(2) { transform: rotate(-6deg) translateX(calc(-15 * var(--u))); }
.sf-fan.left .sf-card:nth-child(3) { transform: rotate(-3deg) translateX(calc(-32 * var(--u))); } .sf-fan.left .sf-card:nth-child(4) { transform: rotate(0deg) translateX(calc(-52 * var(--u))); }
.sf-card { --cut: polygon(0 10%, 100% 0, 95% 100%, 2% 90%); position: relative; display: flex; align-items: center; gap: calc(9 * var(--u)); height: max(44px, calc(52 * var(--u))); min-width: calc(150 * var(--u)); box-sizing: border-box; padding: 0 calc(30 * var(--u)) 0 calc(18 * var(--u)); border: 0; background: none; color: #fff; text-align: left; filter: drop-shadow(calc(5 * var(--u)) calc(5 * var(--u)) 0 var(--pk)); transition: height .18s var(--sp), padding .18s var(--sp), filter .18s; }
.sf-card::before { content: ""; position: absolute; inset: 0; background: var(--ink); clip-path: var(--cut); transition: background-color .1s; }
.sf-card > * { position: relative; z-index: 1; }
.sf-card:nth-child(1) { transform: rotate(-9deg) translateX(calc(52 * var(--u))); --oy: calc(87 * var(--u)); } .sf-card:nth-child(2) { transform: rotate(-6deg) translateX(calc(32 * var(--u))); --oy: calc(29 * var(--u)); }
.sf-card:nth-child(3) { transform: rotate(-3deg) translateX(calc(15 * var(--u))); --oy: calc(-29 * var(--u)); } .sf-card:nth-child(4) { transform: rotate(0deg) translateX(calc(4 * var(--u))); --oy: calc(-87 * var(--u)); }
@keyframes sf-cardin { from { opacity: 0; translate: calc(-90 * var(--u)) calc(12 * var(--u)); scale: 1.3; } 55% { opacity: 1; } }
/* motion (the owner, 7 Dec 2026: the boxes should "expand" and "contract", the strip animated "in a clean way"). The fan unfolds from the fighter's chest (--oy is
   each banner's way back to the middle) and folds back there when a move starts, the picked one punching forward first. The focused banner grows while the others
   shrink by as much, so the fan keeps its height and nothing under the pointer moves away. Only the entrance and the exit are keyframes on the banner itself:
   anything else there would replay the entrance when it ends. Springs for size, hard steps for colour; no glow. */
.sf-root { --sp: cubic-bezier(.3, 1.45, .5, 1); --out: cubic-bezier(.2, .8, .2, 1); }
/* the roll (the owner, 11 Dec 2026: the moves "rolling out from the left side of where the player is towards the right when they appear, and rolling in when a move
   is selected"): each banner is unrolled from its left end, the player's side, to its right, overshooting a little and settling, its words sliding in just behind the edge, one
   banner after the other (no bar on the edge: he did not like the pink line); they roll back up to the left the same way. The picked one punches forward, throws three echoes of its shape outward (JS: echo()), and rolls up last.
   The clip is the banner's own box, a little taller and wider than it, so its slanted shadow is unrolled with it. */
.sf-card:nth-child(1) { --dl: 0s; --dr: .075s; } .sf-card:nth-child(2) { --dl: .045s; --dr: .05s; } .sf-card:nth-child(3) { --dl: .09s; --dr: .025s; } .sf-card:nth-child(4) { --dl: .135s; --dr: 0s; }
.sf-root { --shut: polygon(-6% -40%, -2% -40%, -10% 140%, -6% 140%); --open: polygon(-6% -40%, 124% -40%, 116% 140%, -6% 140%); }   /* the unrolled part: its leading edge leans like the banner's own cut */
@keyframes sf-cardin { from { clip-path: var(--shut); translate: calc(-18 * var(--u)) 0; } 72% { clip-path: var(--open); translate: calc(4 * var(--u)) 0; } to { clip-path: var(--open); translate: 0 0; } }
@keyframes sf-txin { from { opacity: 0; translate: calc(-22 * var(--u)) 0; } }
.sf-fan.in .sf-card { animation: sf-cardin .4s cubic-bezier(.22, .8, .3, 1) var(--dl) backwards; }
.sf-fan.in .sf-card > * { animation: sf-txin .3s cubic-bezier(.2, .8, .2, 1) calc(var(--dl) + .1s) backwards; }
:is(.sf-root.sf-acting, .sf-root:has(.sf-dock.homing)) .sf-fan .sf-card { animation: sf-cardout .22s cubic-bezier(.55, 0, .85, .45) var(--dr) forwards; }
:is(.sf-root.sf-acting, .sf-root:has(.sf-dock.homing)) .sf-fan .sf-card > * { animation: sf-txout .12s ease-in var(--dr) forwards; }
:is(.sf-root.sf-acting, .sf-root:has(.sf-dock.homing)) .sf-fan .sf-card.picked { animation: sf-cardgo .56s cubic-bezier(.2, .8, .2, 1) forwards; }
:is(.sf-root.sf-acting, .sf-root:has(.sf-dock.homing)) .sf-fan .sf-card.picked > * { animation: sf-txout .12s ease-in .4s forwards; }
@keyframes sf-cardout { from { clip-path: var(--open); } to { clip-path: var(--shut); translate: calc(-18 * var(--u)) 0; } }
@keyframes sf-txout { to { opacity: 0; translate: calc(-22 * var(--u)) 0; } }
@keyframes sf-cardgo { 0% { clip-path: var(--open); } 16% { translate: calc(34 * var(--u)) 0; scale: 1.14; } 28%, 66% { translate: calc(26 * var(--u)) 0; scale: 1.08; clip-path: var(--open); animation-timing-function: cubic-bezier(.55, 0, .85, .45); } to { translate: calc(8 * var(--u)) 0; scale: 1.08; clip-path: var(--shut); } }
/* THE SELF-EXPLAINING SCREEN (the owner, 11 Dec 2026). A move's card says what it
   does in small coloured chips with no words (pink: what it takes off; matchups explained on demand; white dots:
   everyone; blue arrow: his next hit is softer; green heart: you get some back), and the "i" at its end opens a panel that says each chip in words. With no breath
   every move is grey; breath comes by itself, one each time the bar on the player's strip fills (the tap pad, its column and the tapping hand went with the
   tap to charge, 11 Dec 2026). Each foe's breath shows as small diamonds under its name: when it has enough, its hit comes */
.sf-plate.them .sf-fp { position: absolute; left: calc(6 * var(--u)); top: 100%; margin-top: calc(4 * var(--u)); display: flex; gap: calc(4 * var(--u)); }
.sf-plate.them .sf-fp i { width: calc(7 * var(--u)); height: calc(7 * var(--u)); box-sizing: border-box; rotate: 45deg; background: var(--pk); border: calc(1.5 * var(--u)) solid var(--ink); animation: sf-fpin .25s cubic-bezier(.2, 1.9, .4, 1) backwards; }
@keyframes sf-fpin { from { scale: 0; } } .sf-plate.them.down .sf-fp { display: none; }
.sf-card .cst { display: inline-flex; align-items: center; gap: calc(5 * var(--u)); } .sf-card .ch { display: inline-flex; align-items: center; gap: calc(3 * var(--u)); margin-left: calc(3 * var(--u)); }
.sf-root :is(.sf-card, .sf-info) .c { display: inline-flex; align-items: center; gap: calc(1.5 * var(--u)); flex: none; padding: calc(2.5 * var(--u)) calc(4 * var(--u)) calc(1.5 * var(--u)); font: 700 calc(12 * var(--u))/1 var(--pd-cond); letter-spacing: .02em; color: var(--ink); background: var(--pk); }
.sf-root .c svg { width: calc(10 * var(--u)); height: calc(10 * var(--u)); } .sf-root .c.up { background: var(--gd); } .sf-root .c.dn { background: #8d8a9c; } .sf-root .c.all { background: #fff; } .sf-root .c.fx { background: #9fd8ff; } .sf-root .c.heal { background: #7be0a0; }
.sf-card .inf { position: absolute; right: 100%; top: 50%; translate: 0 -50%; margin-right: calc(5 * var(--u)); box-sizing: border-box; background: var(--ink); width: calc(22 * var(--u)); height: calc(22 * var(--u)); border-radius: 50%; border: calc(2 * var(--u)) solid #fff; color: #fff; font: italic 700 calc(14 * var(--u))/calc(18 * var(--u)) Georgia, serif; text-align: center; cursor: help; }
.sf-card .inf::after { content: ""; position: absolute; inset: calc(-7 * var(--u)) calc(-3 * var(--u)) calc(-7 * var(--u)) calc(-9 * var(--u)); }   /* outside the card, on its left (the owner, 11 Dec 2026: "way too easy to click the i next to the move ... on the left instead"): its touch room grows away from the card, never onto it */
.sf-root .sf-card.inf-on .inf { background: var(--pk); border-color: var(--pk); color: var(--ink); }
.sf-info { position: absolute; z-index: 6; left: max(calc(16 * var(--u)), env(safe-area-inset-left)); top: 44%; translate: 0 -50%; width: calc(300 * var(--u)); box-sizing: border-box; padding: calc(11 * var(--u)) calc(14 * var(--u)) calc(11 * var(--u)); background: var(--ink); color: #fff; border: calc(2 * var(--u)) solid var(--pk); box-shadow: calc(5 * var(--u)) calc(5 * var(--u)) 0 rgba(18,10,14,.55); transform: skewX(-4deg); pointer-events: auto; cursor: pointer; animation: sf-infoin .16s cubic-bezier(.2, .8, .2, 1) both; }
@keyframes sf-infoin { from { opacity: 0; translate: calc(-14 * var(--u)) -50%; } }
.sf-info h4 { margin: 0; font: italic 800 calc(26 * var(--u))/1 var(--pd-cond); letter-spacing: .03em; text-transform: uppercase; } .sf-info h5 { margin: calc(3 * var(--u)) 0 calc(8 * var(--u)); font: 700 calc(11 * var(--u))/1 var(--pd-cond); letter-spacing: .12em; text-transform: uppercase; color: var(--am); }
.sf-info ul { margin: 0; padding: 0; } .sf-info li { list-style: none; display: flex; gap: calc(9 * var(--u)); align-items: flex-start; padding: calc(5 * var(--u)) 0; border-top: 1px solid var(--well); font: 600 calc(13 * var(--u))/1.25 var(--pd-cond); letter-spacing: .03em; }
.sf-info small { display: block; margin-top: calc(6 * var(--u)); padding-top: calc(6 * var(--u)); border-top: 1px solid var(--well); font: 700 calc(10 * var(--u))/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; color: #8d8a9c; }
/* over the top (the owner, 11 Dec 2026: the moves "should be very over the top and final fantasy like mixed with ACME warner bros cartoons"): the screen goes dark for a
   big move, speed lines close in from the edges, a cut crosses the whole screen, a green stink fills it, a star twinkles where somebody left through the sky */
.sf-dark, .sf-lines, .sf-tint, .sf-cut, .sf-twk { position: absolute; pointer-events: none; }
.sf-dark { inset: 0; background: radial-gradient(ellipse at 50% 55%, rgba(18,10,14,.2), rgba(18,10,14,.86)); animation: sf-io var(--d, .9s) both; }
.sf-tint { inset: 0; background: radial-gradient(ellipse at 50% 55%, rgba(150,200,50,.5), rgba(90,130,20,.25)); animation: sf-io var(--d, .9s) both; }
@keyframes sf-io { 0% { opacity: 0; } 14%, 78% { opacity: 1; } 100% { opacity: 0; } }
.sf-lines { inset: -25%; background: repeating-conic-gradient(from 0deg at 50% 50%, transparent 0deg 4deg, rgba(255,255,255,.75) 4deg 4.7deg, transparent 4.7deg 9deg, rgba(255,255,255,.4) 9deg 9.4deg, transparent 9.4deg 15deg); -webkit-mask: radial-gradient(circle, transparent 24%, #000 60%); mask: radial-gradient(circle, transparent 24%, #000 60%); animation: sf-linesio var(--d, .6s) steps(7) both; }
@keyframes sf-linesio { 0% { opacity: 0; rotate: 0deg; } 12%, 85% { opacity: 1; } 100% { opacity: 0; rotate: 21deg; } }
.sf-cut { left: -15%; right: -15%; top: 46%; height: calc(9 * var(--u)); background: #fff; box-shadow: 0 0 0 calc(3 * var(--u)) #e02f4a, 0 0 calc(30 * var(--u)) #fff; rotate: -22deg; animation: sf-cutio .5s cubic-bezier(.2, .8, .2, 1) both; } .sf-cut.rev { rotate: 22deg; }
@keyframes sf-cutio { 0% { clip-path: inset(-400% 100% -400% 0); } 30%, 62% { clip-path: inset(-400% 0 -400% 0); scale: 1 1; opacity: 1; } 100% { clip-path: inset(-400% 0 -400% 0); scale: 1 0; opacity: 0; } }
.sf-twk { font: 400 calc(40 * var(--u))/1 var(--pd-cond); color: #fff; text-shadow: 0 0 calc(8 * var(--u)) #ffd25e; translate: -50% -50%; animation: sf-twk .7s ease-out both; } @keyframes sf-twk { 0% { scale: 0; rotate: 0deg; } 35% { scale: 1.3; } 100% { scale: 0; rotate: 180deg; } }
/* the third pass (the owner, 11 Dec 2026: "more! more spectacle and polish!"): a comic word on every hit, the picture turned to its negative for a frame on the big
   ones, a pair of glaring eyes across the screen for the stare, and the kick cuts many times */
.sf-inv { position: absolute; inset: 0; background: #fff; mix-blend-mode: difference; pointer-events: none; }
.sf-ono { position: absolute; pointer-events: none; translate: -50% -50%; font: 400 calc(64 * var(--u))/1 var(--pd-cond); letter-spacing: .02em; color: #ffe14a; -webkit-text-stroke: calc(3 * var(--u)) #1b1220; paint-order: stroke fill; text-shadow: calc(4 * var(--u)) calc(4 * var(--u)) 0 #e02f4a; white-space: nowrap; rotate: var(--r, -8deg); animation: sf-ono var(--d, .7s) cubic-bezier(.2, 1.6, .4, 1) both; }
.sf-ono.big { font-size: calc(110 * var(--u)); } .sf-ono.green { color: #b9e94a; text-shadow: calc(4 * var(--u)) calc(4 * var(--u)) 0 #3d6b12; } .sf-ono.cold { color: #9fe8ff; text-shadow: calc(4 * var(--u)) calc(4 * var(--u)) 0 #2a4f8f; }
.sf-ono.tappina { font-size: min(5vw, calc(62 * var(--u))); }
@keyframes sf-ono { 0% { scale: .1; opacity: 0; } 18% { scale: 1.35; opacity: 1; } 30% { scale: 1; } 80% { scale: 1.05; opacity: 1; } 100% { scale: 1.5; opacity: 0; } }
.sf-eyes { position: absolute; left: -10%; right: -10%; top: 18%; height: calc(120 * var(--u)); background: #120a0e; box-shadow: 0 0 0 calc(3 * var(--u)) #e02f4a; rotate: -4deg; display: flex; justify-content: center; gap: calc(90 * var(--u)); align-items: center; pointer-events: none; animation: sf-eyes 1.15s cubic-bezier(.2, .8, .2, 1) both; }
.sf-eyes i { width: calc(190 * var(--u)); height: calc(80 * var(--u)); background: radial-gradient(circle at 50% 62%, #120a0e 0 9%, #e02f4a 9.5% 24%, #fff 25%); clip-path: polygon(0 8%, 100% 52%, 100% 100%, 0 100%); border-radius: 0 0 50% 50%; animation: sf-eyeshake .09s steps(2) infinite; } .sf-eyes i + i { scale: -1 1; }
@keyframes sf-eyes { 0% { scale: 1 0; } 14%, 80% { scale: 1 1; } 100% { scale: 1 0; } } @keyframes sf-eyeshake { 50% { translate: calc(2 * var(--u)) calc(-2 * var(--u)); } }
.sf-echo { position: absolute; z-index: -1; pointer-events: none; clip-path: polygon(0 10%, 100% 0, 95% 100%, 2% 90%); background: var(--pk); } .sf-echo:nth-of-type(2n) { background: #fff; }
/* a move begins: its name slams in over the fight and echoes outward, three outlines of the same word */
.sf-call { position: absolute; left: 50%; top: 17%; translate: -50% -50%; rotate: -5deg; font: italic 800 calc(44 * var(--u))/1 var(--pd-cond); letter-spacing: .01em; text-transform: uppercase; white-space: nowrap; pointer-events: none; animation: sf-callin 1.05s var(--out) both; }
.sf-call b, .sf-call i { display: block; padding: calc(3 * var(--u)) calc(26 * var(--u)) calc(6 * var(--u)); font: inherit; }
.sf-call svg { width: .78em; height: .78em; vertical-align: -.04em; }
.sf-call b { position: relative; background: var(--ink); color: #fff; clip-path: polygon(0 12%, 100% 0, 97% 100%, 3% 88%); }
.sf-call.them b { background: #fff; color: var(--ink); }
.sf-call i { position: absolute; inset: 0; color: transparent; -webkit-text-stroke: calc(1.5 * var(--u)) var(--pk); animation: sf-callecho .62s .1s var(--out) both; } .sf-call i:nth-of-type(2) { animation-delay: .2s; -webkit-text-stroke-color: #fff; } .sf-call i:nth-of-type(3) { animation-delay: .3s; }
@keyframes sf-callin { 0% { opacity: 0; scale: 1.5 0; } 10% { opacity: 1; scale: 1.14 1.2; } 18% { scale: 1; } 80% { opacity: 1; scale: 1; } 100% { opacity: 0; scale: 1 0; } }
@keyframes sf-callecho { from { scale: 1; opacity: .95; } to { scale: 1.75 2.1; opacity: 0; } }
/* the foes' chips flip open when they come, the turn tab on every change */
.sf-foes .sf-plate { animation: sf-flapin .34s var(--out) backwards; } @keyframes sf-flapin { from { rotate: x -100deg; opacity: 0; } 60% { rotate: x 20deg; opacity: 1; } 82% { rotate: x -8deg; } }
.sf-turn.swap:not(.no) { animation: sf-flapin .3s var(--out); }
.sf-card b { transition: font-size .16s var(--out); } .sf-card .tx { transition: opacity .12s; }
.sf-panel:has(.sf-card:is(.focus:not(.off), :not(.off):hover, .picked)) .sf-card:not(:is(.focus:not(.off), :not(.off):hover, .picked)) { height: max(44px, calc(48 * var(--u))); padding-right: calc(20 * var(--u)); }
.sf-panel:where(:has(.sf-card:is(.focus:not(.off), :not(.off):hover, .picked))) .sf-card:where(:not(:is(.focus:not(.off), :not(.off):hover, .picked))) .tx { opacity: .72; }   /* :where, so a move you cannot use stays dimmer */
.sf-card::after { content: ""; position: absolute; inset: 0; clip-path: var(--cut); background: linear-gradient(105deg, transparent 44%, rgba(232,85,154,.3) 44% 53%, transparent 53%) no-repeat; background-size: 250% 100%; background-position: 150% 0; z-index: 2; pointer-events: none; opacity: 0; }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked)::after { opacity: 1; animation: sf-sheen .36s .04s var(--out) both; }
@keyframes sf-sheen { from { background-position: 150% 0; } to { background-position: -60% 0; } }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked) small { animation: sf-subin .2s .04s var(--out) backwards; }
@keyframes sf-subin { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
/* the strip: it rises, then its three parts step in; the turn tab wipes in on every change; health turns white where it was lost, then drains from the far end;
   a Ciatu diamond grows when gained and shrinks when spent; at a full bar the tag snaps out and the strip's shadow turns gold */
.sf-root.sf-fight .sf-plate.you { animation: sf-stripin .36s var(--sp) backwards; } .sf-root.sf-fight .sf-plate.you.hit { animation: sf-shake .32s; }
@keyframes sf-stripin { from { translate: 0 140%; } }
.sf-root.sf-fight .sf-plate.you > * { animation: sf-kidin .24s .16s var(--out) backwards; } .sf-root.sf-fight .sf-plate.you > .sf-bars { animation-delay: .21s; } .sf-root.sf-fight .sf-plate.you > .sf-flee { animation-delay: .26s; }
@keyframes sf-kidin { from { opacity: 0; translate: 0 calc(10 * var(--u)); } }
.sf-root.sf-fight .sf-plate.you.hit > .sf-who { animation: sf-whohit .32s steps(1); } @keyframes sf-whohit { 0%, 50% { background: #fff; } 25%, 75% { background: var(--pk); } }
.sf-turn.swap b { animation: sf-turnb .2s var(--out); } .sf-turn.swap span { animation: sf-turns .26s var(--out); }
@keyframes sf-turnb { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
@keyframes sf-turns { from { clip-path: inset(0 100% 0 0); translate: calc(-14 * var(--u)) 0; } to { clip-path: inset(0 0 0 0); } }
.sf-plate.you { transition: box-shadow .12s; }   /* (no gold edge when full: the owner, 11 Dec 2026, "I hate the yellow border thing") */
.sf-plate.full .sf-atb i { animation: sf-atbfull .3s steps(1); } @keyframes sf-atbfull { 0%, 50% { background: #fff; } 25%, 75% { background: var(--gd); } }
.sf-rdy { transform-origin: 100% 50%; } .sf-plate.full .sf-rdy { animation: sf-rdyin .22s var(--sp) backwards, sf-beat .8s .22s steps(1) infinite; }
@keyframes sf-rdyin { from { scale: 0 1; } } @keyframes sf-beat { 50% { translate: 0 calc(-2 * var(--u)); } }
.sf-num.dn { animation: sf-numdn .3s var(--out); } .sf-num.up { animation: sf-numup .3s var(--out); }
@keyframes sf-numdn { from { translate: 0 calc(5 * var(--u)); color: var(--pk); } } @keyframes sf-numup { from { translate: 0 calc(-5 * var(--u)); color: var(--gd); } }
.sf-flee { transition: scale .08s; } .sf-flee:active { scale: .96; }
.sf-card .tx { display: flex; flex-direction: column; min-width: 0; }
.sf-card b { font: italic 800 calc(26 * var(--u))/1 var(--pd-cond); letter-spacing: .01em; text-transform: uppercase; white-space: nowrap; }
.sf-card small { display: flex; align-items: center; gap: calc(5 * var(--u)); margin-top: calc(3 * var(--u)); font: 700 calc(11.5 * var(--u))/1 var(--pd-cond); letter-spacing: .12em; text-transform: uppercase; color: var(--am); white-space: nowrap; }
.sf-card small .tg { display: inline-flex; width: calc(14 * var(--u)); height: calc(14 * var(--u)); color: #fff; flex: none; } .sf-card small .tg svg { width: 100%; height: 100%; }   /* who it hits */
.sf-card small i { width: calc(7 * var(--u)); height: calc(7 * var(--u)); background: var(--pk); transform: rotate(45deg); }
.sf-card .k { display: none; place-items: center; flex: none; width: calc(28 * var(--u)); height: calc(28 * var(--u)); border-radius: 50%; background: #fff; color: var(--ink); font: 800 calc(15 * var(--u))/1 var(--pd-cond); }
@media (pointer: fine) { .sf-card .k { display: grid; } }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked) { color: var(--ink); filter: drop-shadow(calc(7 * var(--u)) calc(7 * var(--u)) 0 var(--pk)); height: max(50px, calc(64 * var(--u))); padding-right: calc(44 * var(--u)); }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked)::before { background: #fff; }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked) b { font-size: calc(32 * var(--u)); color: var(--ink); }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked) small { color: #b02a68; }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked) .k { background: var(--pk); color: #fff; }
.sf-card.off { cursor: default; filter: drop-shadow(calc(5 * var(--u)) calc(5 * var(--u)) 0 rgba(232,85,154,.35)); } .sf-card.off .tx { opacity: .45; }
/* (no pointer-events: none while waiting: the tap reaches the card, which says why it does nothing, src/sciarra/sfida.js refuse) */
.sf-panel.wait .sf-card:not(.picked) .tx { opacity: .5; }
.sf-plate.you { position: relative; height: calc(46 * var(--u)); box-sizing: border-box; background: var(--ink); box-shadow: calc(4 * var(--u)) calc(4 * var(--u)) 0 var(--pk); display: grid; align-items: center; }
/* one strip (the owner, 7 Dec 2026): you, then health, the ATB bar and Ciatu stacked, then Scappuatta */
.sf-plate.you { grid-column: 1 / -1; justify-self: center; width: calc(450 * var(--u)); grid-template-columns: calc(44 * var(--u)) minmax(0, 1fr) calc(92 * var(--u)); column-gap: calc(10 * var(--u)); padding-right: calc(6 * var(--u)); }   /* slim (the owner, 7 Dec 2026: "WAAAAAAY too big") */
.sf-plate.hit { animation: sf-shake .32s; }
.sf-who { align-self: stretch; background: var(--pk); color: var(--ink); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: calc(4 * var(--u)); }
.sf-who b { font: 700 calc(28 * var(--u))/.8 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; }
.sf-who span { font: 700 calc(10.5 * var(--u))/1 var(--pd-cond); letter-spacing: .18em; text-transform: uppercase; }
.sf-who em { font: 700 calc(9 * var(--u))/1 var(--pd-cond); font-style: normal; letter-spacing: .12em; text-transform: uppercase; background: var(--gd); padding: calc(2 * var(--u)) calc(4 * var(--u)); }
.sf-bars { display: grid; grid-template-columns: minmax(0, 1fr) calc(68 * var(--u)); column-gap: calc(10 * var(--u)); row-gap: calc(5 * var(--u)); align-items: center; }
.sf-ticks { display: grid; grid-template-columns: repeat(${TICKS}, 1fr); gap: calc(2 * var(--u)); height: calc(14 * var(--u)); }
.sf-ticks i { position: relative; background: var(--well); }
.sf-ticks i::after { content: ""; position: absolute; inset: 0; background: #fff; scale: 1 0; transform-origin: 50% 100%; transition: scale .2s cubic-bezier(.5, 0, .8, .5) var(--d, 0s); }
.sf-ticks i.on::after { background: var(--pk); scale: 1; transition: scale .2s var(--out); } .sf-ticks i.lost::after { scale: 1; transition: none; }
.sf-num { font: 700 calc(23 * var(--u))/1 var(--pd-cond); text-align: right; white-space: nowrap; }
.sf-num small { font: 600 calc(13 * var(--u))/1 var(--pd-cond); color: rgba(255,255,255,.72); }
.sf-atb { position: relative; height: calc(6 * var(--u)); background: var(--well); overflow: hidden; }
.sf-atb i { position: absolute; inset: 0; transform-origin: 0 50%; transform: scaleX(0); background: #fff; }
.sf-plate.full .sf-atb i { background: var(--gd); }
.sf-rdy { justify-self: end; font: 700 calc(11.5 * var(--u))/1 var(--pd-cond); letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.72); }
.sf-plate.full .sf-rdy { color: var(--ink); background: var(--gd); padding: calc(3 * var(--u)) calc(6 * var(--u)) calc(3 * var(--u)) calc(7 * var(--u)); }
.sf-meter { grid-column: 1 / -1; display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: calc(10 * var(--u)); align-items: center; }
.sf-lab { font: 600 calc(11.5 * var(--u))/1 var(--pd-cond); letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.78); }
.sf-pips { display: flex; gap: calc(6 * var(--u)); padding-left: calc(2 * var(--u)); }
.sf-pips i { width: calc(9 * var(--u)); height: calc(9 * var(--u)); box-sizing: border-box; transform: rotate(45deg); border: calc(1.5 * var(--u)) solid rgba(255,255,255,.45); scale: .72; transition: scale .18s cubic-bezier(.5, 0, .8, .5), background-color .12s, border-color .12s; }
.sf-pips i.on { background: var(--pk); border-color: var(--pk); scale: 1; transition: scale .28s cubic-bezier(.2, 1.9, .4, 1), background-color .12s, border-color .12s; }
.sf-root .sf-flee { position: relative; overflow: hidden; height: calc(44 * var(--u)); box-sizing: border-box; padding: 0; border: calc(2 * var(--u)) solid #fff; background: var(--ink); color: #fff; font: italic 800 calc(19 * var(--u))/1 var(--pd-cond); letter-spacing: .04em; text-transform: uppercase; }
.sf-flee i { position: absolute; left: 0; bottom: 0; height: calc(4 * var(--u)); width: 0; background: var(--pk); }
/* THE TAP PAD (the owner, 11 Dec 2026: "define a specific area of the screen where the player will have to tap (I'm thinking the same one of the mosse)"): one big pink button
   in the bottom right corner, under the moves, the only place a tap counts (a thumb rests there on a phone). It never moves or hides during a fight, and turns gold and says Para! while a hit of theirs winds up. The white strip is the way to the next breath */
.sf-root > .sf-plus { bottom: auto; font-size: calc(18 * var(--u)); }
.sf-plate.you .sf-rdy { visibility: hidden; }   /* no time bar of yours to read any more: the moves dim for the short pause after one */
.sf-root.sf-fight .sf-plate.you > .sf-plus { animation: sf-plus 1.1s cubic-bezier(.2, .8, .2, 1) forwards; }   /* (not the plate's children's entrance) */
.sf-pipecho { position: absolute; box-sizing: border-box; rotate: 45deg; border: calc(1.5 * var(--u)) solid var(--pk); pointer-events: none; } .sf-pipecho.w { border-color: #fff; }
.sf-plate.you .sf-who b { font-size: calc(20 * var(--u)); } .sf-plate.you .sf-who span { display: none; }
.sf-plate.you .sf-bars { column-gap: calc(6 * var(--u)); row-gap: calc(3 * var(--u)); grid-template-columns: minmax(0, 1fr) calc(52 * var(--u)); }
.sf-plate.you .sf-ticks { height: calc(8 * var(--u)); gap: calc(1.5 * var(--u)); }
.sf-plate.you .sf-num { font-size: calc(15 * var(--u)); } .sf-plate.you .sf-num small { font-size: calc(10 * var(--u)); }
.sf-plate.you .sf-atb { height: calc(4 * var(--u)); }
.sf-plate.you .sf-rdy { font-size: calc(9 * var(--u)); letter-spacing: .1em; } .sf-plate.full .sf-rdy { padding: calc(2 * var(--u)) calc(4 * var(--u)); }
.sf-plate.you .sf-lab { font-size: calc(9 * var(--u)); } .sf-plate.you .sf-pips { gap: calc(4 * var(--u)); } .sf-plate.you .sf-pips i { width: calc(6 * var(--u)); height: calc(6 * var(--u)); }
.sf-root .sf-plate.you .sf-flee { height: calc(32 * var(--u)); font-size: calc(14 * var(--u)); border-width: calc(1.5 * var(--u)); }
/* the charge (the owner, 7 Dec 2026: "quite confusing when animating"): ONE meter that fills from the left with every tap, its two goals named on the track
   (Fuaitti, Carricatu), a notch left at the highest point reached (that is what counts), the tap count in the diamond at its left and the time left as a thin
   bar under it. All of it turns gold once the gold is reached, and stays gold: the hit is already charged. */
@keyframes sf-verbin { from { scale: .6; opacity: 0; } } @keyframes sf-cue { 50% { translate: 0 calc(-5 * var(--u)); } }
/* less motion: everything in the fan and the strip lands at once (the charge meter and its clock are drawn by the frame loop, so they still run) */
@media (prefers-reduced-motion: reduce) { :is(.sf-fan, .sf-dock), :is(.sf-fan, .sf-dock) *, :is(.sf-fan, .sf-dock) *::before, :is(.sf-fan, .sf-dock) *::after { animation-duration: .01s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition-duration: .01s !important; transition-delay: 0s !important; } }
.sf-info .sf-key { display: flex; align-items: center; justify-content: space-around; color: #eee; font-size: max(11px,calc(13 * var(--u))); letter-spacing: .03em; }
.sf-cycle { display: grid; grid-template-columns: auto auto auto; align-items: center; line-height: 1; color: #fff; gap: .08em .25em; }
.sf-cycle i { font-style: normal; color: var(--pk); }
.sf-cycle .good { color: #9fd8ff; }
.sf-cycle .their { color: #ff9fcf; }
.sf-foes .sf-opponent { display:none; background:#211521ed; padding:2px 6px; border-radius:4px; font:700 calc(13 * var(--u))/1.1 var(--pd-cond); }
.sf-foes .tgt .sf-opponent { display:block; }
.sf-foes .stance { display: none; letter-spacing: .015em; color: #9a205c; }
.sf-foes .tgt .stance { display: inline-block; }
.sf-card .tx { align-items: flex-start; }
.sf-card .tx b { font-size: calc(22 * var(--u)); }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked) .tx b { font-size: calc(24 * var(--u)); }
.sf-card .school, .sf-plate.you .sf-who span.current { display: inline-flex; align-items: center; gap: .18em; font: 800 max(11px,calc(14 * var(--u)))/1 var(--pd-cond); letter-spacing: .02em; }
.sf-card .school { color: #ffadd1; margin-left: .4em; }
.sf-card:is(.focus:not(.off), :not(.off):hover, .picked) .school { color: #99255a; }
.sf-plate.you:has(.current) { grid-template-columns: calc(74 * var(--u)) minmax(0, 1fr) calc(92 * var(--u)); }
.sf-root :is(.school,.stance,.current,.sf-cycle) svg { width: 1.15em; height: 1.15em; vertical-align: -.2em; }
.sf-info .rule { margin: .5em 0 0; font: 600 max(12px,calc(15 * var(--u)))/1.15 var(--pd-cond); }
.sf-card .tx small { margin-top: 1px; }
.sf-card.off .tx { opacity: .68; }
.sf-card .result { margin-top: 2px; text-transform: uppercase; font: 800 max(10px,calc(13 * var(--u)))/1.15 var(--pd-cond); padding: .08em .35em; color: #241422; background: #ffce48; white-space: nowrap; letter-spacing: .02em; }
.sf-card.spent .result { color: white; background: #ac183b; }
.sf-card.spent:not(.focus,:hover) b { color: #e7a3ae; text-decoration: line-through; }
.sf-card.spent:not(.focus,:hover)::before { background: #351320; }
@media (max-height:440px) { .sf-end { top: 50%; padding: 10px 14px; } .sf-end p { margin-bottom: 7px; } }
.sf-foes { position: absolute; inset: 0; pointer-events: none; }
.sf-foes .sf-plate { position: absolute; left: 0; top: auto; bottom: 0; display: flex; flex-direction: column; align-items: center; gap: calc(3 * var(--u)); pointer-events: auto; }
.sf-foes .sf-plate .car { display: none; width: calc(12 * var(--u)); height: calc(10 * var(--u)); margin-bottom: 1px; }
.sf-foes .sf-plate b { position: relative; isolation: isolate; color: #fff; font: italic 700 calc(12.5 * var(--u))/1 var(--pd-cond); letter-spacing: .1em; text-transform: uppercase; white-space: nowrap; padding: calc(3 * var(--u)) calc(8 * var(--u)) calc(3.5 * var(--u)); }   /* the owner, 7 Dec 2026: the name was blurry. The glyphs are never skewed (only the chip behind) and the plate sits on whole pixels */
.sf-foes .sf-plate b::before { content: ''; position: absolute; inset: 0; z-index: -1; background: var(--ink); transform: skewX(-12deg); }
.sf-foes .sf-ticks { width: calc(72 * var(--u)); height: calc(7 * var(--u)); gap: 0; background: var(--well); box-shadow: 0 0 0 calc(2 * var(--u)) var(--ink); transform: skewX(-12deg); }
.sf-foes .sf-ticks i { background: transparent; }
.sf-foes .sf-plate.lifted::after { content: ''; position: absolute; left: var(--sx); top: 100%; width: calc(2 * var(--u)); height: var(--stem); margin-left: calc(-1 * var(--u)); background: var(--pk); z-index: -1; pointer-events: none; }   /* a lifted chip stays tied to its foe's head */
.sf-foes .sf-plate.tgt .car { display: block; }
.sf-foes .sf-plate.tgt b { color: var(--ink); font-size: calc(14 * var(--u)); } .sf-foes .sf-plate.tgt b::before { background: #fff; box-shadow: calc(3 * var(--u)) calc(3 * var(--u)) 0 var(--pk); }
.sf-foes .sf-plate.tgt .sf-ticks { width: calc(92 * var(--u)); height: calc(8 * var(--u)); margin-top: calc(3 * var(--u)); }
/* a foe down: its tag says KO for a moment and goes (the owner, 11 Dec 2026: "the ko messages don't go away?": they stayed over the ring for the rest of the fight and over the end card) */
.sf-foes .sf-plate.down { opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .4s 1.5s, visibility 0s 1.9s; }
.sf-foes .sf-plate.down b { opacity: .62; } .sf-foes .sf-plate.down b::after { content: ' · KO'; } .sf-foes .sf-plate.down .sf-ticks { display: none; }
.sf-int { position: absolute; left: 0; top: 0; margin-top: calc(-56 * var(--u)); display: flex; align-items: center; gap: calc(7 * var(--u)); padding: calc(5 * var(--u)) calc(7 * var(--u)) calc(5 * var(--u)) calc(11 * var(--u)); background: #fff; color: var(--ink); border: calc(2 * var(--u)) solid var(--ink); font: 600 calc(16 * var(--u))/1 var(--pd-sans); white-space: nowrap; transform: translate(-50%, -100%); animation: sf-sayin .15s backwards; }   /* crisp: no glow, no shadow (the owner, 5 and 6 Dec 2026) */
@keyframes sf-sayin { from { transform: translate(-50%, -60%) scale(.6); opacity: 0; } }
.sf-int[hidden] { display: none; }
.sf-int::after { content: ''; position: absolute; left: 50%; bottom: calc(-6.5 * var(--u)); width: calc(9 * var(--u)); height: calc(9 * var(--u)); margin-left: calc(-5 * var(--u)); background: #fff; transform: rotate(45deg); box-shadow: calc(2 * var(--u)) calc(2 * var(--u)) 0 var(--ink); }
.sf-int em { min-width: calc(20 * var(--u)); height: calc(20 * var(--u)); box-sizing: border-box; padding: 0 calc(5 * var(--u)); background: var(--ink); color: #fff; font: 700 calc(14 * var(--u))/calc(20 * var(--u)) var(--pd-cond); font-style: normal; text-align: center; }
.sf-int .bang { position: absolute; right: calc(-13 * var(--u)); top: calc(-13 * var(--u)); width: calc(20 * var(--u)); height: calc(20 * var(--u)); box-sizing: border-box; background: var(--pk); border: calc(2 * var(--u)) solid var(--ink); transform: rotate(45deg); display: flex; align-items: center; justify-content: center; }
.sf-int .bang b { transform: rotate(-45deg); font: 700 calc(16 * var(--u))/1 var(--pd-cond); color: var(--ink); }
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
  ART.tappina = canvasTex(96, 96, g => {
    // A hot-pink house slipper with a striped strap and a daisy.
    g.lineJoin = 'round';
    const shape = (path, fill, width = 3) => {
      const p = new Path2D(path);
      g.fillStyle = fill; g.fill(p);
      if (width) { g.lineWidth = width; g.strokeStyle = '#361732'; g.stroke(p); }
    };
    const sole = 'M28 28 C26 1 73 -4 70 27 L65 72 C64 95 31 95 31 72 Z';
    g.translate(0, 4); shape(sole, '#bd175b'); g.translate(0, -4);
    shape(sole, '#ff6598');
    shape('M36 63 Q47 49 60 61 L58 72 Q47 90 37 72Z', '#ffb8b2', 0);
    shape('M25 23 Q48 10 72 22 L69 51 Q47 38 27 51Z', '#45dece');
    shape('M27 28 Q48 17 70 27 L70 33 Q47 23 27 34Z', '#fffbd6', 0);
    g.translate(48,34);
    for (let i = 0; i < 6; i++) {
      g.rotate(Math.PI / 3); g.fillStyle = '#fff';
      g.beginPath(); g.ellipse(0,8,4,7,0,0,Math.PI*2); g.fill();
    }
    g.fillStyle = '#ffb100'; g.beginPath(); g.arc(0,0,6,0,Math.PI*2); g.fill();
  });
  ART.sock = canvasTex(64, 64, (g) => {   // a sock (the Quasiatta): a white tube with a heel, grey sole and toe, two stripes at the top
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => { g.beginPath(); g.moveTo(22, 6); g.lineTo(38, 6); g.lineTo(38, 36); g.quadraticCurveTo(38, 44, 46, 46); g.lineTo(54, 48); g.quadraticCurveTo(60, 52, 56, 58); g.lineTo(30, 58); g.quadraticCurveTo(20, 58, 21, 46); g.closePath(); };
    path(); g.fillStyle = '#f1ede4'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#3a3330'; g.stroke();
    g.save(); path(); g.clip(); g.fillStyle = '#b9ad98'; g.fillRect(0, 50, 64, 14); g.fillRect(46, 40, 18, 24); g.fillStyle = '#e8559a'; g.fillRect(20, 11, 20, 4); g.fillStyle = '#4a8fd8'; g.fillRect(20, 18, 20, 4); g.restore();
    path(); g.lineWidth = 3; g.strokeStyle = '#3a3330'; g.stroke();
  });
  ART.foot = canvasTex(64, 64, (g) => {   // a bare foot seen from the side (the toenail kick): heel on the left, toes on the right, a long sharp nail on the big toe
    g.lineJoin = 'round'; g.lineCap = 'round';
    const path = () => { g.beginPath(); g.moveTo(10, 8); g.lineTo(24, 8); g.lineTo(26, 30); g.quadraticCurveTo(34, 34, 48, 36); g.quadraticCurveTo(56, 37, 56, 44); g.quadraticCurveTo(56, 50, 48, 50); g.lineTo(18, 50); g.quadraticCurveTo(6, 50, 8, 38); g.closePath(); };
    path(); g.fillStyle = '#d9a37a'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#3a2a20'; g.stroke();
    g.fillStyle = '#b7805c'; g.fillRect(12, 46, 40, 4);   // the sole's shadow
    g.beginPath(); g.moveTo(52, 37); g.lineTo(62, 33); g.lineTo(55, 42); g.closePath(); g.fillStyle = '#f4ecd8'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#3a2a20'; g.stroke();   // the nail
  });
  ART.fist = canvasTex(64, 64, (g) => {   // a closed fist seen from the side, knuckles down (the Pignatello): four fingers curled, the thumb across them, a bit of sleeve on top
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.fillStyle = '#c9b48a'; g.fillRect(20, 2, 24, 16); g.lineWidth = 3; g.strokeStyle = '#3a2a20'; g.strokeRect(20, 2, 24, 16);   // the sleeve
    const fist = () => { g.beginPath(); g.moveTo(16, 18); g.lineTo(48, 18); g.quadraticCurveTo(54, 30, 52, 44); g.quadraticCurveTo(50, 58, 34, 58); g.quadraticCurveTo(14, 58, 13, 42); g.closePath(); };
    fist(); g.fillStyle = '#d9a37a'; g.fill(); g.lineWidth = 3; g.stroke();
    g.lineWidth = 2; for (const y of [30, 40, 50]) { g.beginPath(); g.moveTo(22, y); g.quadraticCurveTo(34, y + 3, 50, y - 1); g.stroke(); }   // the curled fingers
    g.beginPath(); g.moveTo(14, 30); g.quadraticCurveTo(26, 26, 32, 34); g.stroke();   // the thumb
  });
  ART.slash = canvasTex(64, 64, (g, w) => {   // the cut the nail leaves in the air: a thin white crescent with a red edge
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(230,40,60,.9)'; g.lineWidth = 7; g.beginPath(); g.arc(w / 2, w / 2 + 14, 26, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 3; g.beginPath(); g.arc(w / 2, w / 2 + 14, 26, Math.PI * 1.12, Math.PI * 1.88); g.stroke();
  });
  ART.stink = canvasTex(64, 64, (g, w) => {   // the stink: a green puff with a wavy line through it
    const r = g.createRadialGradient(w / 2, w / 2, 3, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(160,200,70,.85)'); r.addColorStop(1, 'rgba(120,160,50,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w);
    g.strokeStyle = 'rgba(70,95,25,.9)'; g.lineWidth = 3; g.beginPath(); for (let x = 14; x <= 50; x += 2) g.lineTo(x, 32 + Math.sin(x / 4) * 5); g.stroke();
  });
  ART.hand = handArt();   // the slapping hand (src/sciarra/slap.js), for the storm of them
  ART.can = canvasTex(64, 64, (g) => {   // a drink can (the Reddibull): a slim pink can, a white band with a star, a silver top and bottom
    g.lineJoin = 'round';
    const body = () => { g.beginPath(); g.moveTo(22, 10); g.lineTo(42, 10); g.lineTo(44, 14); g.lineTo(44, 54); g.lineTo(42, 58); g.lineTo(22, 58); g.lineTo(20, 54); g.lineTo(20, 14); g.closePath(); };
    body(); g.fillStyle = '#e8559a'; g.fill();
    g.save(); body(); g.clip(); g.fillStyle = '#d9d9de'; g.fillRect(0, 0, 64, 15); g.fillRect(0, 53, 64, 11); g.fillStyle = '#fff'; g.fillRect(0, 27, 64, 14); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(23, 0, 4, 64); g.restore();
    g.fillStyle = '#ffcf4a'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.4 : 5.5, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(32 + Math.cos(a) * r, 34 + Math.sin(a) * r); } g.fill();
    body(); g.lineWidth = 3; g.strokeStyle = '#3a2a30'; g.stroke();
    g.fillStyle = '#3a2a30'; g.fillRect(27, 6, 10, 4);   // the tab
  });
  ART.bolt = canvasTex(64, 128, (g) => {   // a bolt of lightning, top to bottom
    const d = () => { g.beginPath(); g.moveTo(36, 0); g.lineTo(22, 34); g.lineTo(38, 40); g.lineTo(20, 78); g.lineTo(36, 84); g.lineTo(26, 128); g.stroke(); };
    g.lineJoin = 'miter'; g.strokeStyle = 'rgba(255,225,74,.55)'; g.lineWidth = 18; d(); g.strokeStyle = '#ffe14a'; g.lineWidth = 9; d(); g.strokeStyle = '#fff'; g.lineWidth = 4; d();
  });
  ART.wing = canvasTex(64, 64, (g) => {   // a white feathered wing, its root on the left (the Reddibull gives you wings; the owner, 11 Dec 2026)
    g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#1b1220'; g.fillStyle = '#fff';
    for (const [x, y, rx, ry, a] of [[30, 46, 20, 6, 0.5], [36, 38, 24, 6, 0.25], [38, 29, 25, 6, 0], [36, 20, 23, 6, -0.25], [30, 13, 19, 6, -0.5]]) { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); g.stroke(); }
    g.beginPath(); g.ellipse(16, 30, 13, 18, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#cfe9ff'; for (const [x, y] of [[40, 29], [38, 38], [38, 20]]) { g.beginPath(); g.ellipse(x, y, 12, 1.6, 0, 0, 7); g.fill(); }
  });
  ART.feather = canvasTex(32, 32, (g) => { g.fillStyle = '#fff'; g.strokeStyle = '#1b1220'; g.lineWidth = 2; g.beginPath(); g.ellipse(16, 16, 12, 5, 0.6, 0, 7); g.fill(); g.stroke(); });
  ART.bag = canvasTex(64, 64, (g) => {   // a black rubbish bag, knotted at the top
    g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#000'; g.fillStyle = '#2b2a33';
    g.beginPath(); g.moveTo(32, 14); g.bezierCurveTo(58, 20, 62, 58, 46, 60); g.lineTo(18, 60); g.bezierCurveTo(2, 58, 6, 20, 32, 14); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(26, 15); g.lineTo(20, 4); g.lineTo(32, 9); g.lineTo(44, 4); g.lineTo(38, 15); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = '#6d6b7c'; g.lineWidth = 3; g.beginPath(); g.moveTo(18, 30); g.quadraticCurveTo(14, 42, 20, 52); g.stroke(); g.beginPath(); g.moveTo(42, 26); g.quadraticCurveTo(48, 34, 46, 44); g.stroke();
  });
  ART.peel = canvasTex(64, 64, (g) => {   // a banana peel, three flaps hanging
    g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#1b1220'; g.fillStyle = '#ffd92e';
    for (const a of [-0.9, 0, 0.9]) { g.save(); g.translate(32, 22); g.rotate(a); g.beginPath(); g.moveTo(-7, 0); g.quadraticCurveTo(-10, 26, 0, 38); g.quadraticCurveTo(10, 26, 7, 0); g.closePath(); g.fill(); g.stroke(); g.restore(); }
    g.fillStyle = '#7a5a12'; g.fillRect(28, 8, 8, 12); g.strokeRect(28, 8, 8, 12);
  });
  ART.bone = canvasTex(64, 64, (g) => {   // a fish bone: head, spine, ribs, tail
    g.strokeStyle = '#1b1220'; g.lineWidth = 7; g.lineCap = 'round'; const d = () => { g.beginPath(); g.moveTo(14, 32); g.lineTo(50, 32); for (const x of [24, 32, 40]) { g.moveTo(x, 20); g.lineTo(x, 44); } g.moveTo(50, 32); g.lineTo(60, 22); g.moveTo(50, 32); g.lineTo(60, 42); g.stroke(); g.beginPath(); g.arc(12, 32, 8, 0, 7); g.fill(); g.stroke(); };
    g.fillStyle = '#1b1220'; d(); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 3; d(); g.fillStyle = '#1b1220'; g.fillRect(9, 29, 3, 3);
  });
  ART.shoe = canvasTex(64, 64, (g) => {   // a trainer seen from the side, toe on the right (the one taken off for the Quasiatta)
    g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#1b1220'; g.fillStyle = '#e02f4a';
    g.beginPath(); g.moveTo(8, 18); g.lineTo(24, 18); g.lineTo(30, 30); g.quadraticCurveTo(52, 32, 58, 44); g.lineTo(58, 48); g.lineTo(8, 48); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.fillRect(7, 46, 52, 8); g.strokeRect(7, 46, 52, 8);
    g.strokeStyle = '#fff'; g.lineWidth = 2.5; for (const x of [30, 36, 42]) { g.beginPath(); g.moveTo(x, 31 + (x - 30) * 0.3); g.lineTo(x - 4, 38 + (x - 30) * 0.3); g.stroke(); }
  });
  ART.tooth = canvasTex(32, 32, (g) => { g.fillStyle = '#fff'; g.strokeStyle = '#1b1220'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); g.moveTo(8, 6); g.lineTo(24, 6); g.lineTo(24, 18); g.lineTo(20, 27); g.lineTo(16, 19); g.lineTo(12, 27); g.lineTo(8, 18); g.closePath(); g.fill(); g.stroke(); });
  ART.crate = canvasTex(64, 64, (g, w) => {   // a fruit crate: slats with gaps
    g.fillStyle = '#5a3a20'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#b98a52' : '#c99a5e'; g.fillRect(2, 2 + i * 16, w - 4, 12); }
    g.fillStyle = '#8a5e32'; g.fillRect(0, 0, 5, w); g.fillRect(w - 5, 0, 5, w);
  });
  return ART;
}

export function createSfida({ stolenId, pullOver, driverClear, scene, camera, car, pedestrians, groundY, floorY = groundY, shout, sfx, shake, swing, parked = null, sweep = null, clearVehicles = null, fixed = null, solid = null, traffic = null, game }) {
  const style = document.createElement('style'); style.textContent = CSS + foodCss; document.head.appendChild(style);
  const root = document.createElement('div'); root.className = 'sf-root'; root.hidden = true; document.body.appendChild(root);
  const theirHand = createSlap({ scene, camera, solid: true });
  const waitMode = true;   // always "aspetta" (the owner, 6 Dec 2026: no Tempu switch): the clock stops while your bar is full and you choose
  // the Santuzza's miracle (src/jobs/job-festino.js fires pd-miracle): for BLESS_S seconds of play a Sfida starts blessed (more Pacienza, full Sciatu; src/sciarra/sfida-rules.js)
  // Read the skill save only when it changes, never in the street HUD loop.
  let lifeStats, baseHP;
  game.baseLife = () => {
    let key;
    try { key = localStorage.getItem('pd.sfida.stats'); } catch {}
    if (baseHP == null || key !== lifeStats) {
      lifeStats = key;
      baseHP = PLAYER.pac + perks().pac;
    }
    return baseHP;
  };
  const BLESS_S = 60; let blessT = 0;
  addEventListener('pd-miracle', () => { blessT = BLESS_S; });
  const play = (name, k = 1) => { try { sfx(name, k); } catch (e) { /* a cue this build lacks */ } };

  // ---------------------------------------------------------------- the effects: a small pool of camera-facing sprites
  const fx = [];
  function spawn(map, { x, y, z, s0 = 0.5, s1 = 1, life = 0.4, vx = 0, vy = 0, vz = 0, g = 0, add = true, rot = 0, spin = 0, op = 1, orbit = null, lin = false, solid = false, color = 0xffffff, follow = null }) {   // solid: no fade (a thrown sock)
    const m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false, opacity: op, rotation: rot, color });
    const sp = new THREE.Sprite(m); sp.position.set(x, y, z); sp.scale.setScalar(s0); sp.renderOrder = 7; sp.frustumCulled = false; scene.add(sp);
    fx.push({ sp, t: 0, life, vx, vy, vz, g, s0, s1, spin, op, orbit, lin, solid, follow });
  }
  const _r = new THREE.Vector3();
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t += dt; const k = f.t / f.life;
      if (k >= 1 || f.retired) { scene.remove(f.sp); f.sp.material.dispose(); fx.splice(i, 1); continue; }
      if (f.follow) { const w = f.follow, c = chest(w.side); _r.setFromMatrixColumn(camera.matrixWorld, 0); f.sp.position.set(c.x + _r.x * w.dx - S.nx * (w.far || 0), c.y + w.dy, c.z + _r.z * w.dx - S.nz * (w.far || 0)); if (w.flap) { const b = 0.55 + 0.45 * Math.abs(Math.sin(f.t * w.flap)); f.sp.scale.set(f.s0 * b * (w.dx < 0 ? -1 : 1), f.s0, 1); f.sp.material.rotation = (w.dx < 0 ? 1 : -1) * (0.5 - b) * 0.9; f.sp.material.opacity = k > 0.85 ? (1 - k) / 0.15 : 1; continue; } }
      else if (f.orbit) {
        const o = f.orbit, a = o.a + f.t * o.w;
        let x = o.x, y = o.y, z = o.z;
        if (o.driver?.solid || o.body?.fight?.solid || (o.body?.size && pedestrians.is3D?.())) {
          // The 3D puppet falls along its heading, rotating about its hips.
          const c = o.body, body = o.driver || c.fight;
          const size = c.size || body.size, d = Math.sin(body?.roll ?? c.roll) * 0.70 * size;
          x = (o.driver ? o.x : c.x) + Math.sin(c.th) * d;
          z = (o.driver ? o.z : c.z) + Math.cos(c.th) * d;
          y = (o.driver ? o.y - .53 : c.y) + 0.24 * size + 0.40;
        } else if (o.head) {
          // Same horizontal billboard basis as pedestrians.js. The head rotates
          // around the feet as the camera circles a fallen fighter.
          const dx = camera.position.x - x, dz = camera.position.z - z, d = Math.hypot(dx, dz);
          x += d > 1e-4 ? o.head * dz / d : o.head;
          z -= d > 1e-4 ? o.head * dx / d : 0;
        }
        f.sp.position.set(x + Math.cos(a) * o.r, y + Math.sin(f.t * 5 + o.a) * 0.05, z + Math.sin(a) * o.r);
      }
      else { f.vy -= f.g * dt; f.sp.position.x += f.vx * dt; f.sp.position.y += f.vy * dt; f.sp.position.z += f.vz * dt; }
      f.sp.scale.setScalar(f.s0 + (f.s1 - f.s0) * (f.lin ? k : Math.sqrt(k)));
      f.sp.material.rotation += f.spin * dt;
      f.sp.material.opacity = f.solid ? f.op : f.op * (f.orbit ? Math.min(1, (1 - k) * 4) : f.lin ? Math.min(1, k * 3) : 1 - k * k);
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
    const flat = (geo, mat, h) => { geo.rotateX(-Math.PI / 2); const m = new THREE.Mesh(geo, mat); m.position.set(x, y0 + h, z); g.add(m); return m; };   // (drawn before the people's shadows, renderOrder 1, which lie on it)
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

  let S = null;   // the open Sciarra, or null
  let watching = null;   // the players held, as src/online/online.js gives them each frame (watchPlayers): whoever of them is in a Sciarra is shown in it
  const timers = [];   // [{ t, fn }]: the show's steps, run by update() in fight time (slowed by hit-stop and slow motion)
  const later = (t, fn) => timers.push({ t, fn });
  const tweens = [];   // [{ o, k, a, b, t, d, e }]: numbers eased over fight time (the fighters' offsets)
  const tw = (o, k, b, d, e = sm) => { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].o === o && tweens[i].k === k) tweens.splice(i, 1); tweens.push({ o, k, a: o[k], b, t: 0, d, e }); };
  const hop = (o, h, d) => { tw(o, 'lift', 0, d, k => k); o.lift = 0; o.hopH = h; o.hopT = 0; o.hopD = d; };   // a parabolic jump over d seconds

  // ---------------------------------------------------------------- who is who
  // a side is 'you' or one of S.foes: { k (index in duel.foes), id, c (the puppet), mark, a (offsets), bar, shown, el, type, done (lying on the ground) }
  const isYou = side => side === 'you';
  const rulesOf = side => (isYou(side) ? S.duel.you : S.duel.foes[side.k]);
  const animOf = side => (isYou(side) ? S.youA : side.a);
  const liveFoes = () => S.foes.filter(f => !S.duel.foes[f.k].down);
  // One phase clock for the live skins and the crowd atlas. Hit-stop,
  // help and pause freeze the same pose on both sides of the ring.
  function gesture(o, name, seconds) {
    o.action = name; o.since = S.clock; o.length = seconds;
  }
  function pose(o, player = false) {
    const body = o.body, age = S.clock - o.since;
    body.size = o.size;
    // Billboard rolls were signed by screen side. Both rigs face +Z in
    // their own space, so a backwards fall has the same sign for both.
    body.roll = player ? -o.roll : o.roll;
    body.duration = body.airTime = 0;
    if (o.action === 'down') {
      body.pose = 'down'; body.phase = 0;
    } else if (age < o.length) {
      body.pose = o.action; body.phase = age / o.length;
      if (body.pose === 'air') { body.duration = o.length; body.airTime = age; }
    } else {
      body.pose = o.run ? 'run' : 'guard';
      body.phase = (S.clock * (o.run ? 2.1 : .91)) % 1;
    }
    return body;
  }
  const fresh = () => ({ body: {pose:'guard', phase:0, size:1, roll:0}, since:0, length:0, f: 0, s: 0, lift: 0, roll: 0, run: 0, hopH: 0, hopT: 0, hopD: 0, spin: 0, hold: false, sink: 0, size: 1 });   // spin: turned that far from where it faces (a twirl); hold: keeps facing where it faced (somebody steps behind it)
  const back = side => (isYou(side) ? 1 : -1);   // the sign of roll that tips a fighter backwards
  function twirl(side, turns = 1, d = 0.55) { const o = animOf(side); o.spin = 0; tw(o, 'spin', Math.PI * 2 * turns, d, k => k * (2 - k)); later(d + 0.02, () => { o.spin = 0; }); }   // spun round by a hit
  // where a side stands now: its mark, plus f toward whoever it faces (the player: the target; a foe: the player) and s toward the camera
  function posOf(side) {
    const o = animOf(side), m = isYou(side) ? S.you : side.mark, t = isYou(side) ? (S.target ? S.target.mark : S.them0) : S.you;
    let dx = t.x - m.x, dz = t.z - m.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    return { x: m.x + dx * o.f + S.nx * o.s, z: m.z + dz * o.f + S.nz * o.s };
  }
  const chest = side => { const p = posOf(side); return { x: p.x, y: floorY(p.x, p.z) + 1.15 + animOf(side).lift, z: p.z }; };
  const gap = (a, b) => { const p = isYou(a) ? S.you : a.mark, q = isYou(b) ? S.you : b.mark; return Math.hypot(p.x - q.x, p.z - q.z); };
  // the foes' places: the first opposite the player, the others behind and beside it (du along the fight, dn toward the camera), within the ring
  const SLOTS = [[0, 0], [1.1, -1.5], [-0.9, 1.4], [2.0, 1.0], [0.6, -2.6], [0.6, 2.5]];   // every place on its own column along the fight (the side camera sees du as left to right), depth alternating, so none stands in front of another or behind the player (the owner, 9 Dec 2026: two foes almost on top of each other); was [1.2, -1.6] and [1.2, 1.5] on the same column
  function slotMark(k) {   // in a narrow street the places beside the first come in toward the axis (and never onto ground the people cannot stand on)
    const [du, dn0] = SLOTS[k % SLOTS.length], y0 = floorY(S.cx, S.cz);
    for (const f of [S.camK, S.camK * 0.5, 0]) {
      const dn = dn0 * f, back = MARK + du + (f ? 0 : 0.4 * (k % 3)), x = S.cx + S.ux * back + S.nx * dn, z = S.cz + S.uz * back + S.nz * dn;   // on the axis: a step further back each
      if (!f || (pedestrians.walkAt(x, z) && Math.abs(floorY(x, z) - y0) <= 0.45)) return { x, z };
    }
  }

  // ---------------------------------------------------------------- the DOM
  const svg = styleIcon;   // the style icons on the move cards (src/sciarra/mossi.js)
  function build() {
    const d = S.duel;
    root.innerHTML = `
      <div class="sf-foes"></div>
      <div class="sf-tapper"></div><div class="sf-help"></div><div class="sf-mark" hidden>▼</div>
      <div class="sf-fan${FAN_LEFT ? ' left' : ''}"><div class="sf-panel wait">${d.you.moves.map((id, i) => `<button class="sf-card" type="button" data-i="${i}"></button>`).join('')}</div></div>
      <div class="sf-dock">
        <div class="sf-turn" hidden><b></b><span></span><i class="sf-tmr"></i></div>
        <div class="sf-plate you"><div class="sf-who"><b>${esc(T('Tu', 'You'))}</b><span class="current"></span>${d.blessed ? `<em>${esc(T('Santuzza', 'Santuzza'))}</em>` : ''}</div><div class="sf-bars"><div class="sf-ticks" data-t="you">${'<i></i>'.repeat(TICKS)}</div><div class="sf-num" data-n="you"></div><div class="sf-atb"><i data-a="you"></i></div><span class="sf-rdy" data-g="you"></span><div class="sf-meter"><span class="sf-lab">${esc(T('Ciatu', 'Breath'))}</span><div class="sf-pips">${'<i></i>'.repeat(SCIATU_MAX)}</div></div></div><button class="sf-flee" type="button">${esc(T('Scappuatta', 'Run'))}<span class="pdk" data-k="B"></span><i></i></button></div>
      </div>`;
    const q = s => root.querySelector(s);
    S.el = {
      you: q('[data-t=you]'), nYou: q('[data-n=you]'), aYou: q('[data-a=you]'), pYou: q('.sf-plate.you'), myStyle: q('.sf-who span'), tagYou: q('[data-g=you]'), foes: q('.sf-foes'), mark: q('.sf-mark'),
      help: q('.sf-help'), tapper: q('.sf-tapper'), pips: q('.sf-pips'), panel: q('.sf-panel'), fan: q('.sf-fan'),
      cards: [...root.querySelectorAll('.sf-card')], flee: q('.sf-flee'), fleeBar: q('.sf-flee i'),
      dock: q('.sf-dock'),
      turn: q('.sf-turn'), turnB: q('.sf-turn b'), turnS: q('.sf-turn span'), tmr: q('.sf-tmr'),
    };
    S.el.cards.forEach((b, i) => {
      // a move is taken on PRESS (the owner, 10 Dec 2026: "sometimes I click on a mossa and it just doesn't work"): a click can go missing on a phone (another finger on
      // the screen, the double-tap guard of src/ui/mobile.js), as with the call's buttons (src/ui/answer.js). The click stays for a keyboard Enter only.
      let downAt = -1e9;
      b.addEventListener('pointerdown', e => { if (e.button > 0) return; e.stopPropagation(); downAt = performance.now(); if (e.target.closest?.('.inf')) return info(i); closeInfo(); choose(i); });
      b.addEventListener('click', () => { if (performance.now() - downAt > 700) choose(i); });
      b.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
      b.addEventListener('pointerenter', e => { if (!S) return; if (S.focus !== i && e.pointerType === 'mouse' && S.fanOn) play('sf-move', 1); S.focus = i; paintFocus(); });
    });
    const f = S.el.flee;
    f.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (S) S.fleeHeld.pointer = true; });
    for (const n of ['pointerup', 'pointerleave', 'pointercancel']) f.addEventListener(n, () => { if (S) S.fleeHeld.pointer = false; });
    f.addEventListener('contextmenu', e => e.preventDefault());
    S.shownYou = d.you.pac;
    for (const foe of S.foes) plateFor(foe);
    paintBars(); paintPanel(); paintTime();
  }
  // a foe's name chip and health bar over its head (the target gets the white chip and a caret), and its balloon, shown only while it winds up a hit; a tap on the chip makes it the target
  const foeName = foe => (S?.pvp ? S.pvp.name : nm(TYPES[foe.type]));   // PvP: the other player's name
  function plateFor(foe) {
    const r = S.duel.foes[foe.k], t = TYPES[foe.type], p = document.createElement('div');
    p.className = 'sf-plate them';
    p.innerHTML = `<svg class="car" viewBox="0 0 12 10" aria-hidden="true"><path d="M1 1h10L6 9z" fill="#e8559a" stroke="#120a0e" stroke-width="1.5" stroke-linejoin="round"/></svg><b>${esc(foeName(foe))}${foe.k ? ' ' + (foe.k + 1) : ''} <span class="stance"></span></b><div class="sf-ticks">${'<i></i>'.repeat(TICKS)}</div>${S.pvp ? '<div class="sf-atb"><i></i></div>' : '<div class="sf-fp"></div>'}`;
    if (!S.pvp) {
      const guide = opponentGuide(r.danger, T('it', 'en') === 'en', S.duel.you.perks.lv);
      const badge = document.createElement('span');
      badge.className = 'sf-opponent';
      badge.textContent = guide.label;
      badge.style.color = guide.colour;
      p.append(badge);
    }
    p.addEventListener('pointerdown', e => { e.preventDefault(); setTarget(foe); });
    S.el.foes.appendChild(p);
    const int = document.createElement('div'); int.className = 'sf-int'; int.hidden = true; root.appendChild(int);
    foe.el = { p, stance: p.querySelector('.stance'), ticks: p.querySelector('.sf-ticks'), int, atb: p.querySelector('.sf-atb i'), fp: p.querySelector('.sf-fp') };
    foe.shown = r.pac;
  }
  function paintTime() {}
  function ticks(el, f, shown) { const on = Math.ceil(f.pac / f.max * TICKS), was = Math.ceil(shown / f.max * TICKS); [...el.children].forEach((i, k) => { i.classList.toggle('on', k < on); if (i.classList.toggle('lost', k >= on && k < was)) i.style.setProperty('--d', ((was - 1 - k) * 0.03).toFixed(2) + 's'); }); }   // --d: lost health drains from the far end
  function showStyle(el, style) {
    if (el.dataset.style === style) return;
    const changed = !!el.dataset.style;
    el.dataset.style = style;
    el.innerHTML = svg(style) + ' ' + esc(style === 'cori' ? T('Neutru', 'Neutral') : styleName(style));
    if (changed && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      el.animate([{ backgroundColor: '#ffd14e', color: '#21101d', transform: 'scale(1.14)' },
        { backgroundColor: 'transparent', transform: 'scale(1)' }], { duration: 850, easing: 'ease-out' });
    }
  }
  function paintBars() {
    if (!S?.el) return;
    const y = S.duel.you, n = S.el.nYou, was = n.dataset.v; ticks(S.el.you, y, S.shownYou);
    showStyle(S.el.myStyle, y.style);
    if (was !== String(y.pac) || n.dataset.m !== String(y.max)) { n.dataset.v = y.pac; n.dataset.m = y.max; n.innerHTML = `${y.pac}<small> / ${y.max}</small>`; if (was !== undefined && was !== String(y.pac)) { n.classList.remove('up', 'dn'); void n.offsetWidth; n.classList.add(y.pac < +was ? 'dn' : 'up'); } }   // a plain health bar: no label (the owner, 6 Dec 2026)
    for (const foe of S.foes) { const r = S.duel.foes[foe.k]; ticks(foe.el.ticks, r, foe.shown); foe.el.p.classList.toggle('down', r.down); foe.el.p.classList.toggle('tgt', foe === S.target && !r.down);
      showStyle(foe.el.stance, r.style);
      if (foe.el.fp) { const n = Math.max(0, Math.min(SCIATU_MAX, r.sciatu | 0)); if (foe.fpN !== n) { const fp = foe.el.fp; while (fp.children.length > n) fp.lastChild.remove(); while (fp.children.length < n) fp.appendChild(document.createElement('i')); foe.fpN = n; } } }   // the foe's breath
  }
  const queued = side => S.queue.some(q => q.side === side) || (S.cur && S.cur.side === side);
  const ready = () => S && S.phase === 'fight' && !S.eating && !S.coop?.wait && !queued('you');
  const moveAt = i => S.duel.you.moves[i];
  const CH_ALL = '<svg viewBox="0 0 16 16"><circle cx="8" cy="4" r="2.7" fill="currentColor"/><circle cx="3.6" cy="12" r="2.7" fill="currentColor"/><circle cx="12.4" cy="12" r="2.7" fill="currentColor"/></svg>';
  const CH_SOFT = '<svg viewBox="0 0 16 16"><path d="M8 2v9M4 8l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CH_HEART = '<svg viewBox="0 0 16 16"><path d="M8 14S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 8-6 8z" fill="currentColor"/></svg>';
  const aimed = () => { const d = S.duel; return (S.target && !d.foes[S.target.k].down && d.foes[S.target.k]) || d.foes.find(f => !f.down) || null; };   // whose style the cards are read against
  // what a move does, chip by chip: c the colour, h what the chip shows, t what the panel says of it. The panel's lines are DRAFTS
  function chipsOf(id, help = true) {
    const d = S.duel, m = MOVES[id], tf = aimed(), out = [];
    const dm = m.dmg && tf && damage(id, d.you, tf);
    if (dm) {
      const n = dm.hits > 1 && !d.you.weak ? `${dm.hits}×${dm.per}` : `${dm.total}`, base = Math.max(1, dm.neutral - d.you.weak), a = styleName(m.style), b = styleName(tf.style);
      const take = dm.hits > 1 && !d.you.weak ? T(`${dm.hits === 3 ? 'Tri' : dm.hits} corpa, ognunu ci leva ${dm.per}.`, `${dm.hits} hits, each takes ${dm.per} off.`) : T(`Ci leva ${dm.total}.`, `Takes ${dm.total} off.`);
      if (!help) out.push({ c: 'dmg', h: n });
      else if (dm.repeat) out.push({ c: 'dn', h: n + '↻', t: take + ' ' + T('Ti liggìu! −30%. Cancia mossa ppì tuinnari a forza china.', 'They read you! Repeating an attack costs 30% damage. Switch moves for full power.') });
      else if (dm.m > 1) out.push({ c: 'up', h: n + '▲', t: take + ' ' + T(`${a} batte ${b}. Danni da ${base} a ${dm.total}. Bonus +25% già incluso.`, `${a} beats ${b}. Damage rises from ${base} to ${dm.total}. +25% already included.`) });
      else if (dm.m < 1) out.push({ c: 'dn', h: n + '▼', t: take + ' ' + T(`Grigiu ccâ freccia: è na mossa ri ${a} e iḍḍu è ri ${b}, ca vinci ${b}. Sienza svantaggiu fussi ${base}.`, `Grey with the arrow: it is a ${a} move and he is ${b}, which beats ${a}. Without that it would be ${base}.`) });
      else out.push({ c: 'dmg', h: n, t: take });
    }
    if (m.target === 'all') out.push({ c: 'all', h: CH_ALL, t: T('Pigghia a tutti chiḍḍi addritta, no a unu sulu.', 'Hits every foe standing, not just one.') });
    const push = dm ? dm.push : m.push;
    if (push) out.push({ c: 'fx', h: CH_SOFT + push, t: T(`A so prossima botta ti leva ${push} ri menu.`, `His next hit takes ${push} less off you.`) });
    if (m.refill) out.push({ c: 'heal', h: '◆+', t: m.refill >= 0.4 && m.refill <= 0.6 ? T('Ti torna quasi mezzu ciatu.', 'You get about half a breath back.') : T('Ti torna na pocu ri ciatu.', 'You get a bit of breath back.') });   // (refill: a share of a breath, sfida-rules.js act)
    if (m.heal) {
      const limit = S.pvp ? T(' Na vuata a sciarra.', ' Once per duel.') : '';
      out.push({ c: 'heal', h: CH_HEART + m.heal + (S.pvp ? ' ×1' : ''), t: T(`Ti ripigghi ${m.heal}.`, `You get ${m.heal} back.`) + limit });
    }
    return out;
  }
  const cardKey = id => { const tf = aimed(); return id + '|' + (tf ? tf.style : '') + '|' + (S.duel.you.weak || 0) + '|' + costOf(S.duel, id) + '|' + (S.duel.you.lastAttack || '') + '|' + !!S.duel.you.healUsed + '|' + S.duel.you.food?.uses + '|' + S.duel.you.food?.boost; };
  const infoOff = e => { if (!e.target.closest?.('.sf-card, .sf-info')) closeInfo(); };   // a tap anywhere else closes the help too (the fight waits while it is open)
  function closeInfo() { if (!S?.infoEl) return; removeEventListener('pointerdown', infoOff, true); S.infoEl.remove(); S.infoEl = null; S.el.cards[S.infoI]?.classList.remove('inf-on'); S.infoI = -1; }
  function info(i) {   // the "i" of a card: its chips, one a line, in words; a tap anywhere closes it
    if (!S) return; if (S.infoEl && S.infoI === i) return closeInfo(); closeInfo();
    const id = moveAt(i), m = MOVES[id], c = costOf(S.duel, id), el = document.createElement('div'); el.className = 'sf-info';
    const rival = aimed()?.style || 'cori';
    const node = k => `<span class="${rival === k ? 'their' : BEATS[k] === rival ? 'good' : ''}">${svg(k)} ${esc(styleName(k))}</span>`;
    const cycle = `<span class="sf-cycle"><i>↗</i>${node('manu')}<i>↘</i>${node('testa')}<i>←</i>${node('vuci')}</span>`;
    const rule = T('Pigghi u stili râ tò ùrtima mossa. Macari u rivali cancia stili.', 'Each attack sets your style. The same goes for your rival.')
      + (S.pvp || S.duel.district.level >= 3 ? T(' Si a ripeti: −30%, e abbassi ô màssimu ri 2.', ' Repeat? −30%, weaken by at most 2.') : '');
    el.innerHTML = `<h4>${esc(nm(m))}</h4><h5>${esc(c ? T(`Custa ${c} ri ciatu`, `Costs ${c} breath`) : T('Gratis', 'Free'))}</h5><ul>${chipsOf(id).map(x => `<li><span class="c ${x.c}">${x.h}</span><span>${esc(x.t)}</span></li>`).join('')}</ul><small class="sf-key">${cycle}<span>${T('→ vinci', '→ beats')}<br>${T('Cori neutru', 'Heart neutral')}</span></small><p class="rule">${esc(rule)}</p>`;
    el.addEventListener('pointerdown', e => { e.stopPropagation(); closeInfo(); });
    root.appendChild(el); addEventListener('pointerdown', infoOff, true); S.infoEl = el; S.infoI = i; S.el.cards[i].classList.add('inf-on'); play('sf-move', 0.8);
  }
  function paintCard(card, id, i) {
    const m = MOVES[id], cost = costOf(S.duel, id), foe = aimed();
    const dm = m.dmg && foe && damage(id, S.duel.you, foe);
    const price = cost <= 3 ? '<i></i>'.repeat(cost) : `${cost}<i></i>`;
    // Show resolved damage on every attack. Matchup reasoning stays in help.
    const chips = chipsOf(id, false).map(x => `<span class="c ${x.c}">${x.h}</span>`).join('');
    const used = m.heal && S.duel.you.healUsed;
    const badge = used ? T('Usata', 'Used') : dm?.repeat ? T('Ripetuta −30%', 'Repeat −30%') : '';
    card.classList.toggle('spent', !!used || !!dm?.repeat);
    card.innerHTML = `<span class="k"><span>${i + 1}</span><i class="pdk" data-k="A"></i></span><span class="tx"><b>${esc(nm(m))}<span class="school">${svg(m.style)} ${esc(styleName(m.style))}</span></b><small><span class="cst">${price}</span><span class="ch">${chips}</span>${badge ? `<span class="result">${esc(badge)}</span>` : ''}</small></span><span class="inf" role="img" aria-label="${esc(T('Chi fa', 'What it does'))}"><span>i</span><i class="pdk" data-k="Y"></i></span>`;
  }
  // the turn banner, top right: whose turn it is and what is happening
  function setTurn(who, sub, head) {
    const t = S?.el?.turn; if (!t) return;
    if (who !== 'no') who = null;   // no turns any more (the simple fight, 11 Dec 2026): the strip over the player's bar only says why a tap did nothing (refuse)
    if (!who) { t.hidden = true; delete t.dataset.k; return; }
    const k = who + '|' + (sub || '') + '|' + (head || ''); if (t.dataset.k === k) return;
    t.dataset.k = k; t.classList.remove('swap'); void t.offsetWidth; t.classList.add('swap');   // wipes in on every change
    t.hidden = false; t.classList.toggle('foe', who === 'foe'); t.classList.toggle('no', who === 'no');
    S.el.turnB.textContent = head || (who === 'foe' ? T('Tocca a iḍḍu', 'Their turn') : T('Tocca a tia', 'Your turn'));
    S.el.turnS.textContent = sub || '';
  }
  function paintPanel() {
    if (!S?.el) return;
    const d = S.duel, r = ready();
    S.pantry?.paint();
    S.el.panel.classList.toggle('wait', !r); S.el.panel.classList.toggle('ready', r);
    const mine = S.queue.find(q => q.side === 'you') || (S.cur?.side === 'you' ? S.cur : null), picked = mine?.move || null;
    S.el.cards.forEach((b, i) => { const id = moveAt(i), key = cardKey(id); if (b.dataset.k !== key) { b.dataset.k = key; b.dataset.m = id; paintCard(b, id, i); } { const no = !canUse(d, id); b.classList.toggle('off', no); b.setAttribute('aria-disabled', no); } b.classList.toggle('picked', id === picked); });
    { const had = S.pipN, n = d.you.sciatu; S.pipN = n; S.el.pips.querySelectorAll(':scope > i').forEach((i, k) => i.classList.toggle('on', k < n)); if (had !== undefined && had !== n) pipEcho(had, n); }
    paintFocus();
    for (const foe of S.foes) foe.el.int.hidden = S.tele !== foe || S.phase !== 'fight';
    const mineOn = !!S.cur && S.cur.side === 'you';   // the moves stay up while a foe's hit plays, so the next one can be picked (the owner, 11 Dec 2026: "I'd keep them on so we can select our next move even if we're being attacked"); only the player's own move folds them away
    root.classList.toggle('sf-acting', S.phase === 'fight' && mineOn); if (mineOn || S.phase !== 'fight') closeInfo();
    { const on = S.phase === 'fight' && !mineOn; if (on && !S.fanOn && S.el.fan) { S.el.fan.classList.remove('in'); void S.el.fan.offsetWidth; S.el.fan.classList.add('in'); play('sf-fold', 1); } S.fanOn = on; }
    if (S.phase !== 'fight') setTurn(null);
    else if (S.el.pips.classList.contains('nag') || S.el.aYou.parentElement.classList.contains('nag')) { /* refuse() is showing why a tap did nothing */ }
    else if (!S.cur) setTurn(r ? 'you' : null, liveFoes().length > 1 ? T('Scegghi na mossa · tocca un nemicu', 'Pick a move · tap a foe') : T('Scegghi na mossa', 'Pick a move'));
    paintBars();
  }
  // The foes' name chips never overlap (the owner, 9 Dec 2026): left to right by where the foe stands on screen, each chip sits over its head, and where that
  // would cover one already placed it climbs (a thin stem keeps it tied to its foe) until it is clear of every placed chip, of the dock and of the top edge.
  function placePlates() {
    const u = parseFloat(getComputedStyle(root).getPropertyValue('--u')) || 1, gap = 4 * u, top = 12 * u;
    const dockTop = S.el.dock.getBoundingClientRect().top || innerHeight, placed = [];
    const hit = (a, b) => a.l < b.r + gap && b.l < a.r + gap && a.t < b.b + gap && b.t < a.b + gap;
    for (const foe of S.foes.filter(f => f.el && f.sok).sort((a, b) => a.sx - b.sx || a.k - b.k)) {
      const p = foe.el.p, w = p.offsetWidth, h = p.offsetHeight, l0 = Math.max(4 * u, Math.min(innerWidth - w - 4 * u, foe.sx - w / 2));
      // every try is a height (over the head, then one chip higher, and so on) and a left edge (over the head, or just beside a chip already placed); the cheapest wins: a clash costs most,
      // then going off the top or into the dock, then climbing and sliding away from the head
      const lefts = [l0]; for (const o of placed) { lefts.push(o.r + gap, o.l - gap - w); }
      let best = null, bs = 1e9, l = l0, lift = 0;
      for (let i = 0; i < 5; i++) for (const x of lefts) {
        if (x < 2 * u || x + w > innerWidth - 2 * u) continue;
        const L = i * (h + gap), b = { l: x, r: x + w, b: foe.sy - L, t: foe.sy - L - h };
        const sc = placed.filter(o => hit(b, o)).length * 100 + (b.t < top ? 40 : 0) + (b.b > dockTop - gap ? 40 : 0) + i * 3 + Math.abs(x - l0) / w * 6;
        if (sc < bs) { bs = sc; best = b; l = x; lift = L; }
      }
      foe.lift = lift; placed.push(best || { l: l0, r: l0 + w, b: foe.sy, t: foe.sy - h });
      p.style.left = Math.round(l) + 'px'; p.style.bottom = Math.round(innerHeight - foe.sy + lift) + 'px';
      p.style.setProperty('--stem', Math.round(lift) + 'px'); p.style.setProperty('--sx', Math.round(Math.max(8 * u, Math.min(w - 8 * u, foe.sx - l))) + 'px'); p.classList.toggle('lifted', lift > 0.5);
    }
  }
  // the fan stands just right of the player's chest, kept clear of the turn banner on top and the dock at the bottom
  const VIEWS = new Map();   // per window size: how far the idle camera slid (off) and stepped back (du) to fit the moves beside the player
  function view() { const k = innerWidth + 'x' + innerHeight; let v = VIEWS.get(k); if (!v) VIEWS.set(k, v = { off: 0, du: 0 }); return v; }
  function fanPlace() {
    const f = S.el?.fan; if (!f) return;
    const s = toScreen(car.x, floorY(car.x, car.z) + 1.1, car.z), u = parseFloat(getComputedStyle(root).getPropertyValue('--u')) || 1;
    // tall screens: the fan shrinks to half the width at most, so it can stand beside the player (the owner: the moves NEXT to the player)
    let k = 1;
    if (innerWidth < innerHeight) { const k0 = parseFloat(f.style.scale) || 1; let e = 0; for (const c of S.el.cards) { const r = c.getBoundingClientRect(); e = Math.max(e, r.right); } const l = Math.min(...S.el.cards.map(c => c.getBoundingClientRect().left)); e = e - l; k = e > 0 ? Math.min(1, k0 * innerWidth * 0.44 / e) : k0; }   // the banners' real spread, as scaled now
    f.style.transformOrigin = '0 50%'; f.style.scale = k < 1 ? k.toFixed(3) : '';
    const h = f.offsetHeight * k, w = f.offsetWidth * k, top = 56 * u + h / 2, bot = innerHeight - S.el.dock.offsetHeight - 14 * u - h / 2;
    if (f.classList.contains('left')) {   // on the left edge, as high as it fits: over the crowd and the sky, clear of the fighters as far as the screen allows
      f.style.left = Math.round(Math.max(12 * u, Math.min(s.x - 60 * u - w, 24 * u)) + 52 * u) + 'px';
      f.style.top = Math.round(top) + 'px';
      return;
    }
    // NEVER over the player (the owner, 7 Dec 2026: "we need to be super careful ... so it can never possibly happen"), and RIGHT BESIDE them (15:17: "the
    // mosse are still not next to the player, maybe zoom out the camera a bit more"): the player's box on screen and the banners' real extent (slants,
    // animation) are measured every frame and the fan sits just past the player's right edge. Where that runs off the screen the idle camera first slides
    // toward the player (VIEW.off: the pair moves left) and then steps back (VIEW.du), shotPose keeping both fighters in shot; the fan stays hidden until it
    // fits. Above the head only as a last resort. The camera's answer is kept per window size, so the next fight opens already framed.
    const y0 = floorY(car.x, car.z); let pr = -1e9, pt = 1e9;
    for (const a of [-0.45, 0.45]) for (const b of [-0.3, 0.3]) for (const hh of [0, 1.8]) { const q = toScreen(car.x + S.ux * a + S.nx * b, y0 + hh, car.z + S.uz * a + S.nz * b); pr = Math.max(pr, q.x); pt = Math.min(pt, q.y); }
    const fl = f.getBoundingClientRect().left; let lo = 0, hi = w;
    for (const c of S.el.cards) { const r = c.getBoundingClientRect(); if (r.width) { lo = Math.min(lo, r.left - fl - 30 * u * k); hi = Math.max(hi, r.right - fl); } }   // (30u: the "i" that hangs on each card's left)
    const edge0 = innerWidth;
    if (innerWidth >= innerHeight) { const ext = hi - lo, kk = Math.max(FAN_MIN, Math.min(1, (edge0 - 20 * u - pr) / Math.max(1, ext)));   // wide screens: the fan as large as the gap between the player and the pad's column lets it be (measured above at full size)
      S.fanK = kk; if (kk < 1) { f.style.scale = kk.toFixed(3); lo *= kk; hi *= kk; } }
    const edge = innerWidth;
    const want = pr + 10 * u - lo, room = edge - 10 * u - hi, side = want <= room;
    const V = view(), maxed = V.du >= DU_MAX; S.fanDbg = { k: +(S.fanK || 1).toFixed(2), want: Math.round(want), room: Math.round(room), off: +V.off.toFixed(2), du: +V.du.toFixed(2) };
    const upTop = pt - 12 * u - h, up = !side && maxed && upTop >= 50 * u && hi - lo <= innerWidth - 20 * u;
    // (11 Dec 2026, the owner: "even though I charged many ciatu, the move don't show": while the camera is still coming back from a hit of theirs the player stands
    // further right on screen and the fan found no room beside them, so it was hidden with breath to spend. It is never hidden for that now: it is held at the pad's column)
    if (side || !up) { f.style.left = Math.round(Math.min(want, Math.max(10 * u - lo, room))) + 'px'; f.style.top = Math.round(Math.max(top, Math.min(bot, s.y))) + 'px'; }
    else { f.style.left = Math.round(Math.max(10 * u - lo, room)) + 'px'; f.style.top = Math.round(upTop + h / 2) + 'px'; }   // top is the fan's middle (translateY -50%)
    if (S.fanOn && S.shot.name === 'idle') {
      if (!side && !maxed) { if (V.off < OFF_MAX) V.off = Math.min(OFF_MAX, V.off + 0.06); else V.du = Math.min(DU_MAX, V.du + 0.08); }
      else if (side && room - want > 110 * u) { if (V.du > 0) V.du = Math.max(0, V.du - 0.004); else V.off = Math.max(0, V.off - 0.003); }
    }
    f.style.visibility = '';
  }
  function paintFocus() { if (!S?.el) return; S.el.cards.forEach((b, i) => b.classList.toggle('focus', S.padSeen && i === S.focus)); }
  function paintAtb() {
    if (!S?.el) return;
    S.el.aYou.style.transform = `scaleX(${S.youBar.toFixed(3)})`;
    const fy = false;   // (the bar never waits full: it gives a breath and starts again)
    S.el.pYou.classList.toggle('full', fy); S.el.tagYou.textContent = fy ? T('Prontu!', 'Ready!') : '';
    for (const foe of S.foes) if (foe.el?.atb) { foe.el.atb.style.transform = `scaleX(${foe.bar.toFixed(3)})`; foe.el.p.classList.toggle('full', foe.bar >= 1); }   // PvP: their bar, as this game reckons it
    { const on = false /* no time to pick any more: the foes do not wait */, k = on ? clamp01(S.chooseT / CHOOSE_S) : 0; S.el.tmr.style.transform = `scaleX(${k.toFixed(3)})`; S.el.tmr.classList.toggle('low', on && S.chooseT < 3); }
  }
  function setTarget(foe) {
    if (!S || !foe || S.duel.foes[foe.k].down) return;
    if (S.cur?.side === 'you') return;   // not in the middle of your own move
    S.target = foe; const q = S.queue.find(e => e.side === 'you'); if (q) q.foe = foe;
    play('click', 0.4); paintPanel();
  }
  function cycleTarget(step) { const l = liveFoes(); if (l.length < 2) return; const i = l.indexOf(S.target); setTarget(l[(i + step + l.length) % l.length]); }
  function dom(cls, html, life) { const el = document.createElement('div'); el.className = cls; if (html) el.innerHTML = html; root.appendChild(el); setTimeout(() => el.remove(), life * 1000); return el; }
  const banner = (text, side, sub) => dom(`sf-banner move ${side}`, esc(text) + (sub ? `<small>${esc(sub)}</small>` : ''), 0.95);
  const bigBanner = text => dom('sf-banner big', esc(text), 1.45);
  const flash = () => dom('sf-flash', '', 0.25);
  const over = (cls, d) => { const el = dom(cls, '', d); el.style.setProperty('--d', d + 's'); return el; };   // a whole-screen effect for d seconds: sf-dark, sf-lines, sf-tint
  const inv = () => dom('sf-inv', '', 0.085);   // the impact frame: everything in negative for a moment
  function ono(side, text, cls = '', d = 0.7) {   // a comic word where somebody is hit
    const c = chest(side), q = toScreen(c.x, c.y + 0.9, c.z), el = dom('sf-ono ' + cls, text, d);
    el.style.left = Math.round(Math.max(90, Math.min(innerWidth - 90, q.x + rnd(-30, 30)))) + 'px'; el.style.top = Math.round(Math.max(60, q.y + rnd(-20, 10))) + 'px'; el.style.setProperty('--r', rnd(-14, 10).toFixed(0) + 'deg'); el.style.setProperty('--d', d + 's');
  }
  function bolt(side) { const c = chest(side); spawn(art().bolt, { x: c.x, y: c.y + 2.0, z: c.z, s0: 4.6, s1: 4.6, life: 0.16, solid: true }); spawn(art().ring, { x: c.x, y: c.y - 0.8, z: c.z, s0: 0.4, s1: 3.4, life: 0.35, op: 0.9, color: 0xffe14a }); }
  const up = side => !!S && !S.duel.over && !(side !== 'you' && S.duel.foes[side.k].down);   // still in the fight after the hit
  // ACME: sent up through the sky. Off the top of the screen spinning, a star twinkles where he went, a whistle on the way down, and he lands in a cloud of dust
  function launch(side, d = 1.6) {
    const o = animOf(side); gesture(o, 'air', d); hop(o, 12, d); twirl(side, 5, d); play('sf-rocket', 1);
    later(d * 0.42, () => { if (!S) return; const c = chest(side), q = toScreen(c.x, c.y, c.z), el = dom('sf-twk', '✦', 0.7); el.style.left = Math.round(Math.max(30, Math.min(innerWidth - 30, q.x))) + 'px'; el.style.top = '9%'; play('sf-glint', 1); });
    later(d * 0.55, () => S && play('sf-whistle', 1));
    later(d, () => { if (!S) return; const p = posOf(side); dust(p.x, p.z, 12); play('sf-boom', 1); S.trauma = Math.min(1, S.trauma + 0.55); shake?.(0.3); hop(o, 0.35, 0.28); cheer(0.9); for (let i = 0; i < 4; i++) later(i * 0.07, () => { if (S) o.roll = (i % 2 ? 1 : -1) * 0.2; }); later(0.3, () => { if (S) o.roll = 0; }); });
  }
  // ACME: driven into the ground like a nail, stuck there shaking, then out with a spring
  function hammer(side, hold = 0.65) {
    const o = animOf(side), p = posOf(side); o.sink = 0.95; dust(p.x, p.z, 10); play('sf-boom', 0.9); S.trauma = Math.min(1, S.trauma + 0.4);
    for (let i = 0; i < 8; i++) later(0.08 + i * 0.07, () => { if (S) o.roll = (i % 2 ? 1 : -1) * 0.1; });
    later(hold, () => { if (!S) return; o.roll = 0; o.size = 0.5; tw(o, 'sink', 0, 0.1); hop(o, 0.7, 0.4); play('boing', 1); later(0.55, () => { if (!S) return; tw(o, 'size', 1, 0.18, k => k * (2 - k)); play('sf-grow', 0.9); }); });   // squashed to half his size, then back with a pop
  }
  const hurt = () => dom('sf-hurt', '', 0.5);
  function plateHit(side) { const p = isYou(side) ? S.el.pYou : side.el.p; p.classList.remove('hit'); void p.offsetWidth; p.classList.add('hit'); }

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

  // ---------------------------------------------------------------- the transition: slashes, speed lines and the title, covering the cut to the ring (the owner: "a sick transition")
  // the owner, 7 Dec 2026 ("the FF8 one where the screen stills and shatters", then: no yellow, no cursive, centred): the last drawn frame is copied off the
  // canvas (update() asks for it; a microtask after the frame, before the browser shows it), cracks from the slap, falls apart toward the camera, and
  // SCIARRA! slams across on a black band; the ring is set up under the dark back while the pieces fly, and a white wipe hands over. Mockup: thread artifact.
  let grab = null;
  function snapshot() {
    const v = document.getElementById('view');
    if (!v?.width || !v.height) return null;
    const c = document.createElement('canvas');
    try {
      c.width = Math.min(v.width, 1280);
      c.height = Math.round(v.height * c.width / v.width);
      const g = c.getContext('2d');
      if (!g) return null;
      g.filter = 'saturate(.55)';
      g.drawImage(v, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82);
    } catch { return null; }
    finally { c.width = c.height = 0; }  // The shards use the encoded image only.
  }
  let transWord = '';   // what slams across the next transition instead of Sciarra! (the fermo's own word)
  function transition(onCovered) {
    const p = toScreen(car.x, floorY(car.x, car.z) + 1.2, car.z), cx = Math.min(innerWidth * 0.8, Math.max(innerWidth * 0.2, p.ok ? p.x : innerWidth / 2)), cy = Math.min(innerHeight * 0.8, Math.max(innerHeight * 0.3, p.ok ? p.y : innerHeight * 0.6));
    let done = false;
    const go = img => { if (done) return; done = true; grab = null; shatter(img, cx, cy, onCovered); };
    grab = go; setTimeout(() => { if (grab === go) go(snapshot()); }, 90);   // no frame drawn in time (paused, hidden tab): whatever the canvas still holds, or a plain colour
  }
  function shatter(img, cx, cy, onCovered) {
    const W = innerWidth, H = innerHeight, R = Math.hypot(W, H), DUR = 1500, o = { duration: DUR, fill: 'forwards' }, rnd2 = (a, b) => a + Math.random() * (b - a);
    const el = document.createElement('div'); el.className = 'sf-trans';
    el.style.setProperty('--cx', (cx / W * 100).toFixed(1) + '%'); el.style.setProperty('--cy', (cy / H * 100).toFixed(1) + '%');
    if (img) el.style.setProperty('--img', `url(${img})`);
    el.innerHTML = '<i class="back"></i>';
    // a web round the slap: rings of jittered points, cut into triangles and quads
    const N = 11, radii = [0, 0.09, 0.22, 0.42, 0.75, 1.3], pts = radii.map((r, i) => Array.from({ length: N }, (_, k) => { const a = (k + (i ? rnd2(-0.3, 0.3) : 0)) / N * Math.PI * 2, rr = r * R * (i ? rnd2(0.85, 1.12) : 0); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; }));
    const polys = [], cracks = [];
    for (let i = 0; i < radii.length - 1; i++) for (let k = 0; k < N; k++) {
      const a = pts[i][k], b = pts[i][(k + 1) % N], c = pts[i + 1][(k + 1) % N], d = pts[i + 1][k];
      if (!i) polys.push([a, c, d]); else if (Math.random() < 0.5) polys.push([a, b, c], [a, c, d]); else polys.push([a, b, c, d]);
      cracks.push(`M${a}L${d}`, `M${d}L${c}`);
    }
    const shards = polys.map(q => {
      // each shard is only as big as its own piece of the screen (clamped to it): ~110 full-screen layers at the screen's pixel ratio ran the GPU out of memory and
      // the browser killed and reloaded the page as the Sciarra opened (the owner, 7 Dec 2026: "the game restarts")
      const x0 = Math.max(0, Math.floor(Math.min(...q.map(v => v[0])))), y0 = Math.max(0, Math.floor(Math.min(...q.map(v => v[1])))), x1 = Math.min(W, Math.ceil(Math.max(...q.map(v => v[0])))), y1 = Math.min(H, Math.ceil(Math.max(...q.map(v => v[1]))));
      if (x1 - x0 < 1 || y1 - y0 < 1) return null;   // wholly off the screen
      const s = document.createElement('i'); s.className = 'shard';
      Object.assign(s.style, { left: x0 + 'px', top: y0 + 'px', width: (x1 - x0) + 'px', height: (y1 - y0) + 'px', right: 'auto', bottom: 'auto', backgroundSize: `${W}px ${H}px`, backgroundPosition: `${-x0}px ${-y0}px` });
      s.style.clipPath = 'polygon(' + q.map(([x, y]) => `${(x - x0).toFixed(1)}px ${(y - y0).toFixed(1)}px`).join(',') + ')';
      const mx = q.reduce((t, v) => t + v[0], 0) / q.length, my = q.reduce((t, v) => t + v[1], 0) / q.length; s.style.transformOrigin = `${mx - x0}px ${my - y0}px`; el.appendChild(s);
      return { s, mx, my, d: Math.hypot(mx - cx, my - cy) / R };
    }).filter(Boolean);
    const cr = document.createElement('div'); cr.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${cracks.map(d => `<path d="${d}"/>`).join('')}</svg>`; el.appendChild(cr);
    el.insertAdjacentHTML('beforeend', `<div class="band"><i></i></div><b${transWord.length > 10 ? ` style="font-size:min(${(150 / transWord.length).toFixed(1)}vw, 24vh)"` : ''}>${esc(transWord || T('Sciarra!', 'Sciarra!'))}</b><i class="wipe"></i>`); transWord = '';   // a longer word is set smaller, to fit the band
    document.body.appendChild(el);
    el.querySelector('.back').animate([{ opacity: 0 }, { opacity: 0, offset: 0.18 }, { opacity: 1, offset: 0.26 }, { opacity: 1, offset: 0.79 }, { opacity: 0, offset: 0.8 }, { opacity: 0 }], o);
    for (const z of shards) {
      const dx = (z.mx - cx) / W, start = 0.2 + z.d * 0.3, end = Math.min(0.97, start + rnd2(0.4, 0.55)), rx = rnd2(-160, 160), ry = rnd2(-160, 160), rz = rnd2(-90, 90);
      z.s.animate([{ transform: 'none' }, { transform: 'none', offset: 0.04 }, { transform: 'none', offset: start },
        { transform: `translate3d(${dx * W * 0.08}px,${-H * 0.02}px,${rnd2(40, 90)}px) rotateX(${rx * 0.15}deg) rotateY(${ry * 0.15}deg) rotateZ(${rz * 0.15}deg)`, offset: start + (end - start) * 0.3 },
        { transform: `translate3d(${dx * W * 0.35}px,${H * 0.25}px,${rnd2(80, 160)}px) rotateX(${rx * 0.5}deg) rotateY(${ry * 0.5}deg) rotateZ(${rz * 0.5}deg)`, offset: start + (end - start) * 0.65 },
        { transform: `translate3d(${dx * W * 0.6}px,${H * 1.2}px,${rnd2(120, 220)}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg)`, offset: end },
        { transform: `translate3d(${dx * W * 0.6}px,${H * 1.3}px,200px)` }], o);
    }
    cr.animate([{ opacity: 0 }, { opacity: 0, offset: 0.05 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.2 }, { opacity: 0, offset: 0.24 }, { opacity: 0 }], o);
    cr.querySelectorAll('path').forEach(p => { const L = p.getTotalLength(); p.style.strokeDasharray = L; p.animate([{ strokeDashoffset: L }, { strokeDashoffset: L, offset: 0.05 }, { strokeDashoffset: 0, offset: 0.18 }, { strokeDashoffset: 0 }], o); });
    el.querySelector('.band i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(0)', offset: 0.28, easing: 'cubic-bezier(.2,.9,.2,1)' }, { transform: 'scaleX(1)', offset: 0.36 }, { transform: 'scaleX(1)', offset: 0.74, easing: 'cubic-bezier(.7,0,.9,.4)' }, { transform: 'translateX(110%)', offset: 0.86 }, { transform: 'translateX(110%)' }], o);
    const tt = s => `translate(-50%,-57%) rotate(-6deg) scale(${s})`;   // -57%: the capitals' middle (and their shadow) on the band's middle, not the line box's
    el.querySelector('b').animate([{ opacity: 0, transform: tt(2.6) }, { opacity: 0, transform: tt(2.6), offset: 0.3 }, { opacity: 1, transform: tt(0.92), offset: 0.36 }, { opacity: 1, transform: tt(1), offset: 0.42 }, { opacity: 1, transform: tt(1.04), offset: 0.72 }, { opacity: 0, transform: tt(1.4), offset: 0.84 }, { opacity: 0 }], o);
    el.querySelector('.wipe').animate([{ opacity: 0.9 }, { opacity: 0, offset: 0.05 }, { opacity: 0, offset: 0.76 }, { opacity: 1, offset: 0.8 }, { opacity: 0, offset: 0.95 }, { opacity: 0 }], o);
    play('sf-crit', 1);
    setTimeout(() => play('sf-hit', 1), 0.28 * DUR);
    setTimeout(() => { play('sf-dash', 1); onCovered?.(); }, 0.42 * DUR);   // the back is dark by now: the ring is built under it
    setTimeout(() => el.remove(), DUR + 50);
  }

  // ---------------------------------------------------------------- opening and closing
  // start(type, { x, z, a, variant, foes, variants, trans }): foes how many come at once; variants their looks (the people of the street who fought back); trans: play the transition first
  let earlyPackets=null;
  function start(type, opts = {}) {
    if (S || !TYPES[type]) return false;
    if (opts.trans) {
      // Peers finish their transition at slightly different times.
      if (opts.pvp) earlyPackets=[];
      transition(() => {
        const pending=earlyPackets;
        earlyPackets=null;
        if (begin(type, opts) && pending) for(const b of pending) pvpIn(b);
      });
      return true;
    }
    return begin(type, opts);
  }
  // the four moves the player has on: ?mossi=a,b,c,d (test link), else the pick made in Autista, Mossi (src/sciarra/mossi.js)
  function loadout() {
    const q = new URLSearchParams(location.search).get('mossi'); let m = q ? q.split(',') : null;
    if (!(Array.isArray(m) && m.length === 4 && m.every(id => POOL.includes(id)))) m = savedMoves();   // the pick in Autista, Mossi (src/sciarra/mossi.js)
    return m.length === 4 ? m : null;
  }
  const pickType = () => FOE_TYPES[(Math.random() * FOE_TYPES.length) | 0];
  // A ring on a road closes it (the owner, 6 Dec 2026: traffic drove through the fight): every vehicle in the ring's whole space (the ring, its dressing,
  // the crowd and the camera's spot: the owner, 10 Dec 2026, "clean the fight ring from all vehicles, otherwise it's a mess") is taken off the street,
  // when it opens (the transition covers it) and at any time after; one whose way runs into that space is held where it is (traffic.pin) until the ring
  // closes, and the rest queue behind it on their own. A vehicle that would only pass by, or is driving away, goes on. Kept: the police and a civic job's
  // offender (traffic.drop refuses them: other systems hold on to them). Was RING_R + 2.5 until 10 Dec 2026, which left cars standing at the dressing.
  const HOLD_R = RING_R + 7, HOLD_REACH = 14;
  function clearRing() {   // again every half second: a tile whose props come in after the ring opened (the test link right after a teleport) is cleared too
    S.clearT = 0.5; const put = clearVehicles?.(S.cx, S.cz, HOLD_R, true); if (put) S.unclear.push(put);   // and every loose thing (café tables, umbrellas, stalls' crates, bins): pushed away they fell in front of the camera (the owner, 11 Dec 2026: "I got one tavolino inside the sciarra and messed up the view")
  }
  function holdTraffic() {
    const vs = traffic?.vehicles; if (!vs || !S) return;
    for (let i = vs.length - 1; i >= 0; i--) {
      const v = vs[i]; if (!v || v.dead || v.fly) continue;
      const dx = S.cx - v.x, dz = S.cz - v.z, d = Math.hypot(dx, dz);
      if (d > HOLD_R + HOLD_REACH) continue;
      if (d < HOLD_R && traffic.drop?.(v)) { S.held.delete(v); continue; }
      const fx = Math.sin(v.h), fz = Math.cos(v.h), along = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx);
      if (along > 0 && off < HOLD_R + 1) { traffic.pin(v, 1); S.held.add(v); }   // its nose points into the ring
      else if (S.held.has(v)) { traffic.pin(v, 0); S.held.delete(v); }
    }
  }
  function begin(type, { people, x, z, a = 0, variant = null, variants = null, foes = 1, street = false, tight = false, pvp = null, fermo = false, coop: ally = null, types: roster = null, opponent = null } = {}) {
    if (S) return false;
    pubE = pubLeft = 0;
    if (pvp) { type = 'rivale'; variants = null; foes = 1; }
    // the camera films from the side with more room; the player always stands on the RIGHT of that view, the foes on the left (the owner, 7 Dec 2026; was left on 6 Dec)
    const sharedAxis = a;
    let side, camK; ({ a, side, k: camK } = camPlan(x, z, a, tight));   // (PvP too: each player's camera finds its own room; only the ring's centre is shared)   // the axis and the camera's side where there is most room (the owner, 6 Dec 2026: the camera went into a building at Krust)
    { const nx = Math.cos(a) * side, nz = -Math.sin(a) * side; if (Math.cos(a) * nx - Math.sin(a) * nz < 0) { a += Math.PI; side = -side; } }
    if (ally) a = sharedAxis;
    const t = TYPES[type], ux = Math.sin(a), uz = Math.cos(a);
    const n = Math.max(1, Math.min(MAX_FOES, variants ? variants.length : foes));
    const types = roster || Array.from({ length: n }, (_, k) => (k ? pickType() : type)), lapa = parked?.();
    // Only the host rolls. PvP and scripted matches retain their own rules.
    const tier = ally?.danger || opponent || (street && !pvp && !ally ? rollOpponent(dangerAt(x, z)) : dangerAt(x, z));
    const odds = streetOdds(x, z, tier);
    S = { type, street, fermo, coop: ally, duel: createDuel(type, { danger: tier, blessed: blessT > 0, foes: n, moves: pvp ? savedMoves() : loadout(), types, perks: perks(), ride: !pvp && !!lapa && Math.hypot(lapa.x - x, lapa.z - z) < 25, rival: pvp && { ...pvp, atb: PLAYER.atb * EFFECT.lestizza[Math.max(1, Math.min(MAX_LEVEL, pvp.speed | 0 || 1)) - 1] } }), pvp, pvpSeq: 0, pvpSent: {}, pvpBud: 0, pvpAt: null, pvpPac: pvp ? pvp.pac : 0, pvpPacSeen: false, chooseT: CHOOSE_S, rival: null, cx: x, cz: z, a, ux, uz, nx: Math.cos(a) * side, nz: -Math.sin(a) * side, phase: 'intro', t: 0, focus: 0, padSeen: false,
      you: { x: x - ux * MARK, z: z - uz * MARK }, them0: { x: x + ux * MARK, z: z + uz * MARK }, youA: fresh(), youBar: 0, foes: [], target: null, queue: [], cur: null,
      fleeHeld: { pointer: false, key: false, pad: false }, lastSide: '', fleeT: 0, fleeReq: false, pad: {}, crowd: [], slow: 0, slowK: 1, joinT: rnd(4, 8), joins: 0, odds,
      shot: { name: 'intro', t: 0, side: 'you' }, clock: 0, cam: null, camK, camT: 0, camFit: 1, camFitT: 1, trauma: 0, punch: 0, endEl: null };
    for (let k = 0; k < n; k++) if (!spawnFoe(k, variants ? variants[k] : k === 0 ? variant : null, false)) { if (!k) { S = null; return false; } S.duel.foes.length = S.foes.length; break; }
    if (people) S.foes.forEach((f,k)=>carryLook(f.c,people[k]));
    if (ally) {
      // Stagger the two players along the camera's horizontal axis as well as in depth.
      for (const dn of [1.1, -1.1, 0]) {
        const px = x - ux * (MARK - 1.15) + S.nx * dn, pz = z - uz * (MARK - 1.15) + S.nz * dn;
        if (pedestrians.walkAt(px, pz) && Math.abs(floorY(px, pz) - floorY(x, z)) < 0.45) { S.you = { x: px, z: pz }; break; }
      }
    }
    S.target = S.foes[0];
    if (pvp || (!pvp && new URLSearchParams(location.search).has('sfidarival'))) { const f0 = S.foes[0];   // (?sfidarival: the test ring's opponent drawn as a player's Autista, the plain one, to look at the rival's picture and shadow alone)
  S.rival = createRivalSprite({ scene, camera, look: pvp?.look, sunAt: pedestrians.sunAt, onReady: () => { if (f0.c) f0.c.size = 0; } }); }   // their own Autista over the street person, who is drawn at size 0 from then on (src/sciarra/rival-sprite.js)
    const bag = game.spisa;
    if (bag) {
      const {current,max} = bag.life();
      S.duel.you.pac -= max-current;
    }
    if (bag && (!pvp || pvp.items)) initFood(S.duel,bag.startFight(),bag.glasses(),bag.abbu(),!!pvp);
    if (pvp) pvpSend([PVP.PAC, u8(S.duel.you.pac), u8(S.duel.you.max)]);   // what I can take, with my stats and the Santuzza's blessing
    car.x = S.you.x; car.z = S.you.z; car.vx = car.vz = car.vf = 0; car.th = Math.atan2(ux, uz);
    S.unclear = []; clearRing();   // the parked cars and scooters in the ring's whole space go for the fight (props.js clearVehicles), back in close()
    S.swept = (sweep?.(x, z, RING_R + 2) || 0) + (sweep?.(x + S.nx * CAM.side * S.camK, z + S.nz * CAM.side * S.camK, 1.8) || 0);   // the ring and its dressing, and where the camera stands   // the owner, 6 Dec 2026: everything in the ring is pushed out (parked cars, scooters, bins: src/props/props.js sweep)
    S.held = new Set(); holdTraffic();   // the road through the ring is closed while it is open (design doc: traffic.pin)
    arena = makeArena(x, z, a, S.nx, S.nz);
    callCrowd();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    S.cam = { p: camera.position.clone(), look: camera.position.clone().addScaledVector(fwd, 8) };
    document.documentElement.classList.add('pd-sfida');
    if (pvp?.items) {
      const f=S.duel.you.food;
      pvpSend([PVP.FOOD,255,0,f?.glasses || 0,f?.heavy || 0]);
    }
    root.hidden = false; root.classList.remove('sf-fight'); build();
    if (S.duel.you.food) S.pantry=pantry(root,S,bag,ready,useFood,closeInfo);
    if (S.duel.blessed) later(1.2, () => { if (!S) return; const p = posOf('you'); shout(p.x, floorY(p.x, p.z) + 1.9, p.z, T('A Santuzza è cu mmia!', 'Santa Rosalia is with me!')); spawn(art().ring, { x: p.x, y: floorY(p.x, p.z) + 1, z: p.z, s0: 0.5, s1: 3, life: 0.8, op: 0.9 }); });
    later(0.6, () => { if (!S) return; const m = S.foes[0].mark; shout(m.x, floorY(m.x, m.z) + 1.9, m.z, n > 1 ? T('Siemu tutti cu iḍḍu!', 'We’re all with him!') : T(t.hello[0], t.hello[1])); });
    later(1.9, () => { if (!S) return; play('sf-cheer', 0.7); S.trauma = 0.2; cheer(0.8); });
    later(2.9, () => {
      if (!S) return;
      S.phase = 'fight'; root.classList.add('sf-fight'); setShot('idle');
      if (document.documentElement.classList.contains('pd-gp')) { S.padSeen = true; paintFocus(); S.pantry?.paint(); }
      if (!S.pvp && !S.coop) {
        try { S.coach = !localStorage.getItem('pd.sfida.styleTip') || new URLSearchParams(location.search).get('sfidatips') === '1'; } catch {}
      }
      S.youBar = 0.55; for (const foe of S.foes) foe.bar = S.pvp ? 0.55 : S.duel.foes[foe.k].headStart + rnd(0.05, 0.3);
      paintPanel();
    });
    return true;
  }
  // a foe walks in from outside the ring to its place. joined: during the fight, with a plate of its own
  function spawnFoe(k, variant, joined) {
    const ty = S.duel.foes[k]?.type || S.type, t = TYPES[ty], m = slotMark(k), dx = m.x - S.cx, dz = m.z - S.cz, d = Math.hypot(dx, dz) || 1;
    if (variant == null) variant = t.variants[(Math.random() * t.variants.length) | 0];
    if (!k) S.pubVar = Math.max(0, t.variants.indexOf(variant));   // which of the type's people the first foe is, for those who look on (src/sciarra/watch.js)
    const id = pedestrians.spawnScripted(variant, S.cx + dx / d * (RING_R + 6), S.cz + dz / d * (RING_R + 6));
    if (id < 0) return null;
    const foe = { k, variant, id, c: pedestrians.puppet(id), mark: m, a: fresh(), bar: 0, shown: 0, el: null, type: ty, inPlace: false, born: S.t };
    S.foes.push(foe);
    pedestrians.walkTo(id, m.x, m.z, 3.2, () => { foe.inPlace = true; });
    return foe;
  }
  // "X chiamò so cucinu": somebody joins in the middle of the fight (the owner, 6 Dec 2026). The more slaps lately, the sooner and the more often
  function join() {
    if (S.coop) return;
    const callers = liveFoes(); if (!callers.length) return;
    const k = addFoe(S.duel, pickType()); if (k < 0) return;
    const foe = spawnFoe(S.foes.length, null, true); if (!foe) { S.duel.foes.length = S.foes.length; return; }
    foe.k = k; plateFor(foe); S.joins++;
    const who = callers[(Math.random() * callers.length) | 0], c = chest(who), the = TYPES[who.type].the;
    shout(c.x, c.y + 0.8, c.z, T('Cucì! Veni ccà!', 'Cousin! Over here!'));
    banner(T(`${the[0]} chiamò so cucinu!`, `${the[1]} called his cousin!`), 'them');   // DRAFT spelling (Cademia Siciliana check)
    play('sf-boo', 0.6); cheer(0.6, false);
    paintPanel();
  }
  // which side the camera films from: the one with more room (a ray from the ring to each candidate, against the city's solid meshes, once). Returns 1 or -1
  // the camera and the walls. freeAlong: metres from `from` toward `to` before the first solid thing of the city (crowds, sprites, see-through and the ring's own dressing skipped)
  const _ray = new THREE.Raycaster(), _rd = new THREE.Vector3();
  const skipHit = o => !o.visible || o.material?.transparent || /crowd|shadow|sky|sfida/i.test(o.name || '') || o.isSprite || o.isPoints || o.isLine;
  function freeAlong(from, to) {
    _rd.subVectors(to, from); const len = _rd.length(); if (len < 1e-3) return 0; _rd.divideScalar(len);
    _ray.set(from, _rd); _ray.far = len;
    try { for (const h of _ray.intersectObjects(scene.children, true)) if (!skipHit(h.object)) return h.distance; } catch (e) { /* a mesh that cannot be ray-cast: take it as free */ }
    return len;
  }
  // where to film from: the fight's axis turned a little either way (in a tight lane only where both marks stay on the walkable ground) and either side of it; for each, how much
  // of the way from the ring's centre and from both marks to the side-view camera is clear. The clearest wins (the original axis a little preferred). k: the fraction of the side
  // view's distance that fits, which shotPose uses to bring every shot nearer (and a little higher) where the street is narrow
  function camPlan(x, z, a0, tight) {
    const y0 = floorY(x, z), okAt = (qx, qz) => pedestrians.walkAt(qx, qz) && Math.abs(floorY(qx, qz) - y0) <= 0.45, need = CAM.side + 0.9;
    let best = null;
    for (const da of [0, 0.35, -0.35, 0.7, -0.7, Math.PI / 2]) {
      const a = a0 + da, ux = Math.sin(a), uz = Math.cos(a);
      if (da && tight) { let ok = true; for (const t of [0.6, MARK, MARK + 0.5]) if (!okAt(x + ux * t, z + uz * t) || !okAt(x - ux * t, z - uz * t)) { ok = false; break; } if (!ok) continue; }
      for (const side of [1, -1]) {
        const nx = Math.cos(a) * side, nz = -Math.sin(a) * side, cam = new THREE.Vector3(x + nx * need, y0 + CAM.up, z + nz * need);
        let free = 1;
        for (const t of [0, -MARK, MARK]) { const from = new THREE.Vector3(x + ux * t, y0 + CAM.look, z + uz * t); free = Math.min(free, freeAlong(from, cam) / from.distanceTo(cam)); }
        const score = free - Math.abs(da) * 0.06;
        if (!best || score > best.score) best = { a, side, free, score };
      }
      if (best.free >= 1 && !da) break;   // the axis as it came is clear: keep it
    }
    const k = Math.max(0.4, Math.min(1, best.free * 0.92));
    if (DEBUG) console.log('[sfida] camera plan: axis', ((best.a - a0) * 57.3).toFixed(0), 'deg, side', best.side, 'free', best.free.toFixed(2), 'k', k.toFixed(2), tight ? 'tight' : '');
    return { a: best.a, side: best.side, k };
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
  // A knockout lasts until the ring closes. Recovery happens in the street, outside combat.
  const downed = [];   // [{ id, c, x, z, roll, stars: [fx], t }]
  function koStars(p, head, life, body = null, driver = null) {
    const stars = [], y = floorY(p.x, p.z) + 0.53;
    for (let i = 0; i < 3; i++) {
      spawn(art().star, { x: p.x, y, z: p.z, s0: 0.28, s1: 0.28, life, add: false,
        orbit: { x: p.x, y, z: p.z, body, driver, head, r: 0.31, a: i * Math.PI * 2 / 3, w: 3.2 } });
      stars.push(fx[fx.length - 1]);
    }
    return stars;
  }
  function layDown(foe, p, roll) {
    const c = foe.c; if (!c || foe.done) return;
    c.state = 'stand'; c.x = p.x; c.z = p.z; c.roll = roll; c.lift = 0; c.pose = 0;
    // Preserve the billboard fallback if the crowd is still loading.
    const head = c.size === 0 ? 0.82 : 37 * LPC_PX * c.size;
    gesture(foe.a, 'down', 0);
    c.fight = pose(foe.a);
    const stars = koStars(p, -Math.sin(roll) * head, Infinity, c);
    foe.ko = { id: foe.id, c, x: p.x, z: p.z, roll, stars, t: null };
    downed.push(foe.ko);
    foe.done = true;
  }
  function sendAway(id, x, z, speed, fromX, fromZ) {
    const ax = x - fromX, az = z - fromZ, d = Math.hypot(ax, az) || 1;
    pedestrians.walkTo(id, x + ax / d * 25, z + az / d * 25, speed, () => pedestrians.remove(id));
    setTimeout(() => pedestrians.remove(id), 20000);
  }
  function updateDowned(dt) {
    for (let i = downed.length - 1; i >= 0; i--) {
      const o = downed[i];
      if (o.t === null) continue;
      if (Math.hypot(car.x - o.x, car.z - o.z) > 90) {
        pedestrians.remove(o.id);
      } else {
        o.t += dt;
        if (o.t < 0) continue;
        if (o.stars.length) retireStars(o);
        o.c.fight = null;
        if (!recoverFighter(o.c, o.roll, o.t, car, shout)) continue;
        sendAway(o.id, o.c.x, o.c.z, 1.3, car.x, car.z);
      }
      retireStars(o);
      downed.splice(i, 1);
    }
  }
  function retireStars(o) {
    for (const f of o.stars) f.retired = true;
    o.stars.length = 0;
  }
  function close() {
    coop.end();
    if (S && S.fov0 != null && camera.fov !== S.fov0) { camera.fov = S.fov0; camera.updateProjectionMatrix(); }   // the lens as it was (update() widens it on tall screens)
    if (!S) return;
    if (S.pvp && !S.duel.over) pvpSend([PVP.KO, 2]);   // I left in the middle: they win
    stopTube(); closeInfo(); const s = S; S = null; timers.length = 0; tweens.length = 0;
    s.pvp?.onEnd?.();
    s.rival?.dispose();
    for (const v of s.held || []) traffic?.pin(v, 0);   // the road opens again
    for (const put of s.unclear || []) put();   // and the parked cars are back
    for (const p of pops) p.el.remove(); pops.length = 0;
    for (let i = fx.length - 1; i >= 0; i--) if (!fx[i].orbit) { scene.remove(fx[i].sp); fx[i].sp.material.dispose(); fx.splice(i, 1); }   // the downed keep their stars
    root.hidden = true; root.innerHTML = ''; root.classList.remove('sf-fight'); theirHand.cancel();
    document.documentElement.classList.remove('pd-sfida');
    dispatchEvent(new CustomEvent('pd-sfida-end', { detail: { won: s.duel?.over === 'you', fled: s.duel?.over === 'fled' } }));   // src/jobs/job-civic.js: a civic job's Sciarra decides the job
    dropArena();
    leaving = { t: 0, p: camera.position.clone(), q: camera.quaternion.clone() };
    let delay = 2.5;
    for (const foe of s.foes) {
      // A network opponent is drawn by remotes again, even without a
      // custom portrait. Never leave an extra local person in the street.
      if (s.pvp || (s.rival && !foe.k)) {
        if (foe.ko) {
          retireStars(foe.ko);
          downed.splice(downed.indexOf(foe.ko), 1);
        }
        pedestrians.remove(foe.id);
      } else if (foe.ko) {
        foe.ko.t = -delay;
        delay += 0.55;
      } else if (foe.c) {
        const c = foe.c;
        c.fight = null; c.lift = 0; c.roll = 0; c.pose = -1;
        sendAway(foe.id, c.x, c.z, 1.3, s.cx, s.cz);
      }
    }
    for (const m of s.crowd) { const p = pedestrians.puppet(m.id); pedestrians.setBounce(m.id, false); if (p) sendAway(m.id, p.x, p.z, rnd(1, 1.5), s.cx, s.cz); else pedestrians.remove(m.id); }
    car.vf = 0; lastEnd = performance.now() / 1000;
  }
  let leaving = null;   // the camera's glide back to the chase view after a Sciarra
  // in the street the ring is laid on a busy pavement: people of the crowd standing in the chalk circle or between the camera and the fighters are taken out of the crowd
  // (pedestrians.recruit) and walk out of the shot sideways, then go. Checked every second while the Sciarra lasts, so passers-by never wander into the picture
  let clearT = 0;
  function inShot(x, z) {
    const rx = x - S.cx, rz = z - S.cz, du = rx * S.ux + rz * S.uz, dn = rx * S.nx + rz * S.nz;
    return Math.hypot(rx, rz) < RING_R + 0.8 || (dn > 0 && dn < CAM.side + 6.5 && Math.abs(du) < 5.5);
  }
  function clearShot(dt) {
    if (!S.street || !pedestrians.recruit || (clearT -= dt) > 0) return;
    clearT = 1;
    const got = pedestrians.recruit(S.cx + S.nx * 4, S.cz + S.nz * 4, 13, 6, (x, z) => !inShot(x, z));
    for (const p of got) {
      const id = pedestrians.spawnScripted(p.v, p.x, p.z); if (id < 0) continue;
      carryLook(pedestrians.puppet(id),p);
      const rx = p.x - S.cx, rz = p.z - S.cz, du = rx * S.ux + rz * S.uz, sg = du < 0 ? -1 : 1;
      const tx = S.cx + S.ux * sg * 10 + S.nx * Math.max(-1, rx * S.nx + rz * S.nz), tz = S.cz + S.uz * sg * 10 + S.nz * Math.max(-1, rx * S.nx + rz * S.nz);
      pedestrians.walkTo(id, tx, tz, rnd(1.8, 2.4), () => pedestrians.remove(id)); setTimeout(() => pedestrians.remove(id), 15000);
    }
  }

  // ---------------------------------------------------------------- the clock and the actions
  // breath has come (held Pigghia ciatu; the owner, 10 Dec 2026: "I still don't understand how the points refill"): a "+1 ciatu" rises off the new diamond
  function breathIn(n) {
    if (!(n > 0) || !S?.el) return;
    const el = document.createElement('b'); el.className = 'sf-plus'; el.textContent = T(`+${n} ciatu`, `+${n} breath`);
    { const r = S.el.pips.getBoundingClientRect(), o = root.getBoundingClientRect(); el.style.left = (r.left - o.left + r.width / 2) + 'px'; el.style.top = (r.top - o.top - 22) + 'px'; }   // off the diamonds
    root.appendChild(el); el.addEventListener('animationend', () => el.remove());
  }
  // the Ciatu diamonds echo (the owner, 11 Dec 2026: "a nice echo animation when they are gained or consumed"), in the way of the picked banner (echo() below): every diamond that
  // came throws three outlines of its shape outward, pink and white, and pops; every one spent flashes white and its outlines fall away and shrink. Several go one after the other.
  function pipEcho(had, n) {
    if (!S?.el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const pips = S.el.pips.querySelectorAll(':scope > i'), gain = n > had, lo = Math.min(had, n), hi = Math.max(had, n);
    for (let k = lo; k < hi; k++) {
      const pip = pips[k]; if (!pip) continue;
      const at = (gain ? k - lo : hi - 1 - k) * 70, w = pip.offsetWidth, cx = pip.offsetLeft + w / 2, cy = pip.offsetTop + pip.offsetHeight / 2;
      for (let j = 0; j < 3; j++) {
        const e = document.createElement('b'); e.className = 'sf-pipecho' + ((j + (gain ? 0 : 1)) % 2 ? ' w' : '');
        e.style.cssText = `left:${cx - w / 2}px;top:${cy - w / 2}px;width:${w}px;height:${w}px`;
        S.el.pips.appendChild(e);
        const to = gain ? { scale: String(3 + j * 1.6), opacity: 0, translate: '0 0' } : { scale: String(0.3), opacity: 0, translate: `${(j - 1) * w * 1.4}px ${w * (2.2 + j * 0.6)}px` };
        e.animate([{ scale: gain ? '1' : String(1.5 + j * 0.3), opacity: 0.95, translate: '0 0' }, to], { duration: gain ? 620 : 460, delay: at + 40 + j * 110, easing: gain ? 'cubic-bezier(.2, .8, .2, 1)' : 'cubic-bezier(.5, 0, .8, .6)', fill: 'both' }).onfinish = () => e.remove();
      }
      pip.animate(gain ? [{ scale: '.4', backgroundColor: '#fff', borderColor: '#fff' }, { scale: '1.7', backgroundColor: '#fff', borderColor: '#fff', offset: 0.35 }, { scale: '1' }] : [{ scale: '1.5', backgroundColor: '#fff', borderColor: '#fff' }, { scale: '1.5', backgroundColor: '#fff', borderColor: '#fff', offset: 0.3 }, { scale: '.72' }], { duration: 360, delay: at, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
    }
  }
  function useFood(id) {
    if (!ready() || S.cur || !allowed(S.duel,id) || !game.spisa.count(id)) return;
    const target = S.target?.k ?? 0;
    if (S.coop?.guest) return coop.requestFood(id,target);
    resolveFood(id,target);
    if (S.coop && !S.duel.over) coop.sync();
  }
  function resolveFood(id,target) {
    const bag=game.spisa;
    if (!allowed(S.duel,id) || !bag.take(id)) return;
    const cost=eat(S.duel,id,target);
    if (S.pvp) {
      const y=S.duel.you;
      pvpSend([PVP.FOOD,CODES.indexOf(id),y.food.uses,u8(y.pac),y.food.glasses]);
    }
    if (alcohol[id]) bag.drink(alcohol[id]);
    if (['ascarettu','azzusa','autista'].includes(id)) bag.clearAbbu();
    S.shownYou=S.duel.you.pac;
    if (cost) {
      S.youBar=1-cost;
      S.eating=true;
      S.lastSide='you';
    }
    if (id==='pietro' && S.foes[target]) {
      const a=S.foes[target].a;
      tw(a,'f',-.45,.12);
      later(.25,()=>tw(a,'f',0,.24));
    }
    play('sf-heal',1);
    paintBars(); paintPanel(); paintAtb();
    if (S.duel.over) ko('them');
  }
  function choose(i) {
    if (S?.pantry?.open()) return;
    if (!S || S.phase !== 'fight') return;
    const id = moveAt(i);
    if (!ready()) return refuse(i, S.cur || queued('you') ? null : 'wait');
    if (MOVES[id].heal && !healAvailable(S.duel)) return refuse(i, S.duel.you.healUsed ? 'used' : 'full');
    if (!canUse(S.duel, id)) return refuse(i, 'ciatu', costOf(S.duel, id));
    if (!S.target || S.duel.foes[S.target.k].down) S.target = liveFoes()[0];
    S.queue.push({ side: 'you', move: id, foe: S.target }); play('sf-pick', 1); echo(S.el.cards[i]); paintPanel();
  }
  // a move picked: three copies of its banner's shape grow out from behind it and fade, one after the other (the sound echoes with them: sf-pick)
  function echo(card) {
    if (!card || !S?.el?.fan || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tf = getComputedStyle(card).transform;
    for (let i = 0; i < 3; i++) {
      const e = document.createElement('i'); e.className = 'sf-echo';
      e.style.cssText = `left:${card.offsetLeft}px;top:${card.offsetTop}px;width:${card.offsetWidth}px;height:${card.offsetHeight}px;transform:${tf}`;
      S.el.fan.appendChild(e);
      e.animate([{ scale: '1', opacity: 0.75, translate: '0 0' }, { scale: `${1.3 + i * 0.22} ${1.7 + i * 0.5}`, opacity: 0, translate: `${10 + i * 6}px 0` }], { duration: 460, delay: 60 + i * 90, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'both' }).onfinish = () => e.remove();
    }
  }
  // a tap that does nothing says why (the owner, 10 Dec 2026: "sometimes I tap a move and nothing happens"): the card shakes, the banner says what is missing
  // and the bar or the Ciatu diamonds blink. Waiting for the bar to fill, or short of breath; during a hit (or with one already picked) only the shake.
  function refuse(i, why, cost) {
    const b = S.el.cards[i];
    if (b && !matchMedia('(prefers-reduced-motion: reduce)').matches) b.animate([{ translate: '0 0' }, { translate: '-7px 0' }, { translate: '6px 0' }, { translate: '-4px 0' }, { translate: '2px 0' }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' });
    play('sf-nope', 1);
    if (!why) return;
    const short = why === 'ciatu' ? cost - S.duel.you.sciatu : 0;
    if (why === 'used' || why === 'full') {
      setTurn('no', T('Na vuata a sciarra', 'Once per duel'), why === 'used' ? T('Già usata', 'Already used') : T('Panza piena', 'Full health'));
    } else setTurn('no', why === 'ciatu' ? T(`Ci voli ${cost} ciatu · aspiatta a barra`, `Needs ${cost} breath · wait for the bar`) : T('Aspiatta ca s’inchi a barra', 'Wait for your bar to fill'),
      why === 'ciatu' ? T(short > 1 ? `Ti mancanu ${short} ciatu` : 'Ti manca ciatu', short > 1 ? `${short} breath short` : 'Out of breath') : T('Un è prontu', 'Not ready'));
    const el = why === 'ciatu' ? S.el.pips : why === 'wait' ? S.el.aYou.parentElement : b;
    el.classList.remove('nag'); void el.offsetWidth; el.classList.add('nag');
    const k = S.nagK = (S.nagK || 0) + 1;
    later(1.8, () => { if (!S || S.nagK !== k) return; el.classList.remove('nag'); if (S.el.turn.classList.contains('no')) { S.el.turn.dataset.k = ''; paintPanel(); } });
  }
  function unNag() {   // the bar has filled: what the last refusal asked for has come (or the reason is a new one), so the banner goes back to the turn
    for (const el of [S.el.pips, S.el.aYou.parentElement]) el.classList.remove('nag');
    S.nagK = (S.nagK || 0) + 1; S.el.turn.dataset.k = '';
  }
  function next() {
    if (!S || S.cur || S.phase !== 'fight') return;
    if (S.fleeReq) { S.fleeReq = false; if (flee(S.duel)) return runAway(); }
    if (S.coop && coop.next()) return;
    let q;
    while (S.queue.length) {
      { const yi = S.queue.findIndex(x => x.side === 'you'), fi = S.queue.findIndex(x => x.side !== 'you'), behind = S.pvp && S.queue.filter(x => x.remote).length > 1;   // (another player's hits already landed on their screen: two waiting here go before my next move, or my moves hold their hits back and the two games drift seconds apart)
        q = S.queue.splice(yi >= 0 && !behind && !(S.lastSide === 'you' && fi >= 0) ? yi : fi >= 0 ? fi : yi, 1)[0]; }   // the player's pick goes first, but nobody acts twice in a row while the other side waits
      const foe = q.side === 'you' ? (S.duel.foes[q.foe.k].down ? liveFoes()[0] : q.foe) : q.side;
      if (!foe || (q.side !== 'you' && (S.duel.foes[foe.k].down || !foe.inPlace))) continue;
      if (S.coop?.guest && q.side === 'you') return coop.pick(q.move, foe);
      // A resolved move can change the cost of the reply while an NPC is queued.
      if (!S.pvp && q.side !== 'you' && !foeCan(coop.defender(), foe.k)) continue;
      if (S.coop && q.side !== 'you' && coop.redirect(foe)) return;
      const ev = q.remote ? actRemote(S.duel, foe.k, q.remote.move, q.remote.hits, q.remote.push) : act(S.duel, q.side === 'you' ? 'you' : 'them', q.move, foe.k);
      if (!ev) continue;
      if (q.remote) ev.seq = q.remote.seq;
      S.lastSide = q.side === 'you' ? 'you' : 'them'; S.cur = q;
      if (q.side === 'you') S.target = foe;
      else if (q.remote) foe.bar = MOVES[ev.move].refill || 0;
      ev.foe = foe; run(ev); return;
    }
    paintPanel();
  }
  // the pacing (the owner, 6 Dec 2026: defence gave "0 time to understand", the attack prompt was somewhere else): every prompt lives in the moves' row.
  // Your move: the card stays lit a moment, then the charge bar. Their move: the turn banner names it, the foe leans back with its balloon, and the same bar in pink.
  function run(ev) {
    const mv = MOVES[ev.move], mine = ev.side === 'you', def = mine ? ev.foe : 'you';
    if (mine && ev.counter) S.counters = (S.counters || 0) + 1;
    if (mine && S.coach && !ev.self && !S.coop) {
      S.coach = false;
      ev.lesson = true;
      try { localStorage.setItem('pd.sfida.styleTip', '1'); } catch {}
    }
    if (mine && ev.repeat) {
      const c = chest(ev.foe);
      shout(c.x, c.y + 0.8, c.z, T('Sempri a stessa cosa fai?', 'That one again?'));
    }
    setTurn(mine ? 'you' : 'foe', mine ? nm(mv) : `${foeName(ev.foe)} · ${nm(mv)}`);
    { const t = (ev.self ? '' : svg(mv.style) + ' ') + esc(nm(mv)); dom('sf-call ' + (mine ? 'you' : 'them'), `<i>${t}</i><i>${t}</i><i>${t}</i><b>${t}</b>`, 1.1); }
    paintPanel();
    setShot(mv.kind === 'shout' ? 'shout' : 'attack', mine ? 'you' : ev.foe);
    const go = () => { if (!S) return; if (!mine) tw(ev.foe.a, 'roll', 0, 0.2); if (ev.move === 'timpesta') return playStorm(ev); ({ slap: playSlap, trick: playTrick, stare: playStare, horn: playHorn, breath: playBreath, throw: playThrow, kick: playKick, slipper: playTappina, tube: playTube, headbutt: playHeadbutt, bonk: playBonk }[mv.kind] || playShout)(ev); };
    if (ev.self) return later(0.3, go);   // a breather: nothing to time
    if (mine) return later(0.2, () => { if (!S) return; if (S.pvp) pvpHit(ev); go(); });   // no charge to tap: the hit goes as it is
    // their hit: the warning over their head, then it lands. Nobody blocks by hand (the owner, 11 Dec 2026: "remove the tap to para, it's also very confusing"): the Parata stat takes its share off (guard)
    const a = ev.foe.a;
    S.tele = ev.foe; ev.foe.el.int.innerHTML = `${esc(nm(mv))}! <em>${ev.total}</em><span class="bang"><b>!</b></span>`; ev.foe.el.int.hidden = false;
    tw(a, 'f', -0.3, 0.5); tw(a, 'roll', -0.14, 0.5);
    later(0.7, () => { if (!S) return; const n = guard(S.duel, ev, 'strong'); if (n) { const em = ev.foe.el.int.querySelector('em'); if (em) em.textContent = ev.total; S.shownYou = Math.max(S.shownYou, S.duel.you.pac); paintBars(); } go(); });
  }
  function done(ev) {
    if (!S) return;
    S.cur = null; S.tele = null;
    if (S.coop) coop.after(ev);
    if (S.pvp) { if (ev.side === 'them') pvpSend([PVP.OUCH, ev.seq, u8(ev.total), u8(S.duel.you.pac)]); else if (ev.self) pvpSend([PVP.PAC, u8(S.duel.you.pac), u8(S.duel.you.max)]); }   // what their hit really took (my parries are mine to judge); a breather: my new Pacienza
    S.shownYou = S.duel.you.pac; for (const f of S.foes) f.shown = S.duel.foes[f.k].pac; paintBars();
    if (S.duel.over) return ko(S.duel.over, ev);
    if (ev.lesson && BEATS[MOVES[ev.move].style]) {
      const c = chest('you'), style = MOVES[ev.move].style;
      pop(c.x, c.y, c.z, styleName(style), T('Batti ', 'Beats ') + styleName(BEATS[style]), 'strong');
    }
    if (S.target && S.duel.foes[S.target.k].down) S.target = liveFoes()[0] || null;
    setShot('idle'); paintPanel();
  }
  // one hit lands on def ('you' or a foe)
  const LAND = { slap: 'sf-hit', trick: 'sf-tumble', shout: 'sf-vhit', horn: 'sf-vhit', stare: 'sf-shiver', throw: 'sf-sock', kick: 'sf-slice', slipper: 'sf-tappina', tube: 'sf-tube', headbutt: 'sf-bonk', bonk: 'sf-bonk' };   // what a hit of each kind sounds like where it lands
  const WORD = { slap: 'PAF!', tube: 'PÒNK!', headbutt: 'TÒC!', bonk: 'BONK!', kick: 'ZAC!', throw: 'PUH!', trick: 'SBAM!', stare: 'BRRR...', shout: '', arriviessa: 'SCIAF!', scuppuluni: 'TÀ!', timpulata: 'SBAM!', timpuluni: 'SBAM!', sfuttuta: 'AH! AH! AH!', abbanniata: 'AAAAH!' };
  function impact(def, k, ev, last, x = {}) {
    if (!S) return;
    if (isYou(def) && S.tele) { S.tele.el.int.hidden = true; S.tele = null; }   // the balloon goes when the hit lands
    const n = ev.hits[k], p = chest(def), mk = ev.ms ? ev.ms[k] : ev.m, strong = mk > 1, weak = mk < 1, big = !x.soft && (strong || MOVES[ev.move].big), r = rulesOf(def);
    if (isYou(def)) S.shownYou = Math.max(r.pac, S.shownYou - n); else def.shown = Math.max(r.pac, def.shown - n);
    const sub = !last ? '' : ev.repeat ? T('Ripetuta −30%', 'Repeat −30%') : strong ? T('Risposta +25%', 'Counter +25%') : weak ? T(S.pvp ? 'Danni −15%' : 'Danni −35%', S.pvp ? 'Damage −15%' : 'Damage −35%') : ev.drained ? T('−1 ciatu', '−1 breath') : '';
    pop(p.x, p.y + 0.55, p.z, `−${n}`, sub, (strong && last ? 'strong ' : weak ? 'weak ' : '') + (isYou(def) ? 'theirs' : 'mine'));
    burst(p, big);
    if (big && ['slap', 'bonk', 'kick'].includes(MOVES[ev.move].kind)) { for (let i = 0; i < 3; i++) spawn(art().tooth, { x: p.x, y: p.y + 0.35, z: p.z, s0: 0.2, s1: 0.2, life: 0.9, vx: rnd(-2.5, 2.5), vy: rnd(3, 5.5), vz: rnd(-2.5, 2.5), g: 12, add: false, solid: true, spin: rnd(-12, 12) }); later(0.8, () => S && play('sf-tink', 0.5)); }   // teeth
    const o = animOf(def), way = x.fwd ? -1 : 1; o.f = x.fwd ? o.f + (big ? 0.55 : 0.3) : Math.max(-0.9, o.f - (big ? 0.55 : 0.3)); if (!x.stay) tw(o, 'f', 0, 0.45, k => 1 - (1 - k) * (1 - k));   // stay: he stays where it threw him (the feint)
    gesture(o, 'flinch', .38);
    o.roll = way * back(def) * (big ? 0.42 : 0.26); tw(o, 'roll', 0, 0.4);
    slowmo(big ? 0.11 : 0.06, 0.04);
    S.trauma = Math.min(1, S.trauma + (big ? 0.5 : 0.28)); S.punch = big ? 0.45 : 0.25;
    { const w = x.word !== undefined ? x.word : WORD[ev.move] || WORD[MOVES[ev.move].kind]; if (w) ono(def, w, (big || x.loud ? 'big ' : '') + (MOVES[ev.move].kind === 'throw' ? 'green' : MOVES[ev.move].kind === 'stare' ? 'cold' : ''), big ? 0.85 : 0.65); if (big || x.loud) inv(); }
    play(x.snd || LAND[MOVES[ev.move].kind] || 'sf-hit', big ? 1 : 0.85); if (strong) play('sf-crit', 1);
    if (isYou(def)) { hurt(); shake?.(0.35); } else if (big) flash();
    plateHit(def); paintBars();
    cheer(big ? 0.7 : 0.35, big ? undefined : false);
    if (last) pubBlow(def, ev);
    // a foe out of the fight before the end: down it goes, the fight goes on
    if (last && !isYou(def) && r.down && !S.duel.over) later(0.05, () => knockDown(def, false));
  }
  // a foe goes down: flies back, spins and lands flat with stars (the last one gets the big KO in ko())
  function knockDown(foe, final) {
    const o = foe.a, land = (() => { const keep = o.f; o.f = -2.1; const p = posOf(foe); o.f = keep; return p; })();
    gesture(o, 'air', .72);
    tw(o, 'f', -2.1, 0.7, k => k * (2 - k)); hop(o, 1.0, 0.7); tw(o, 'roll', -(Math.PI * 2 + Math.PI / 2), 0.7, k => k);
    if (!final) { const c = chest(foe); pop(c.x, c.y + 0.6, c.z, 'KO!', '', 'strong'); play('sf-ko', 0.6); cheer(0.9); }
    later(0.72, () => { if (!S) return; o.roll = -Math.PI / 2; dust(land.x, land.z, 8); play('sf-land', 1); hop(o, 0.15, 0.25); layDown(foe, land, -Math.PI / 2); });
    foe.el?.int && (foe.el.int.hidden = true);
    return land;
  }
  // the hand moves, each its own (the owner, 11 Dec 2026: "they were approximately built in haste"). how: the hand's swing (src/sciarra/slap.js); snd: where it lands;
  // wind: the arm goes back for that long first, with a rising whoosh; twirl: the one hit is spun round; behind: the slapper runs past and flicks the back of the head,
  // so the head goes forward; twirl: turns (a backhand spins him the other way); alt: forehand, backhand, forehand; last: the sound of the last hit of several
  const HAND = {
    buaffa: { snd: 'sf-hit', twirl: 1 },
    arriviessa: { how: { back: true }, snd: 'sf-back', twirl: -4, spinSnd: true },   // spun like a top
    timpulata: { how: { big: 2.3 }, snd: 'sf-big', wind: 0.6, launch: true, power: true },   // the screen darkens, the hand grows, and he leaves through the sky
    timpuluni: { how: { big: 1.6 }, snd: 'sf-big', wind: 0.34, twirl: 2 },   // (a foe's: no trip to the sky for the player at every third move)
    scuppuluni: { how: { flick: true }, snd: 'sf-flick', behind: true, bob: true },   // the head bobs like a spring
    boccia: { snd: 'sf-hit', alt: true },
  };
  // the Timpesta ri timpulati (the owner, 11 Dec 2026: "should be like an actual slapstorm"): the sky goes dark, thunder, and round each one it hits a cloud of hands
  // whirls, every hand slapping, while he is lifted off the ground and spun; lightning on the hit that counts, then on to the next one. Three counted hits (the rules'),
  // some thirty slaps heard
  function playStorm(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk), A = art(), hits = ev.hits, PER = 0.7;
    const tg = ev.targets ? ev.targets.map(k => S.foes.find(f => f.k === k)) : null, p0 = posOf(atk);
    over('sf-dark', 0.5 + PER * hits.length + 1.3); play('sf-thunder', 1); flash(); bolt(def); S.trauma = Math.min(1, S.trauma + 0.4);
    play('sf-dash', 0.8); o.run = 1; tw(o, 'f', gap(atk, def) - REACH, 0.24, k => k * (2 - k)); dust(p0.x, p0.z, 4);
    later(0.3, () => {
      if (!S) return; o.run = 0; over('sf-lines', PER * hits.length);
      hits.forEach((n, k) => later(k * PER, () => {
        if (!S) return;
        const to = tg ? tg[k] : def, lastOn = tg ? tg.lastIndexOf(to) === k : k === hits.length - 1, od = animOf(to), last = k === hits.length - 1;
        if (tg && k && to !== tg[k - 1]) { S.target = to; tw(o, 'f', gap('you', to) - REACH, 0.12, q => q * (2 - q)); play('sf-dash', 0.5); }
        const c = chest(to);
        for (let i = 0; i < 9; i++) spawn(A.hand, { x: 0, y: 0, z: 0, s0: 0.5, s1: 0.8, life: PER * 0.85, add: false, solid: true, rot: i * 0.7, spin: (i % 2 ? 1 : -1) * 10, orbit: { x: c.x, y: c.y - 0.45 + i * 0.15, z: c.z, r: 0.7 + (i % 3) * 0.14, a: i * 0.7, w: (i % 2 ? 1 : -1) * (15 + i * 1.3) } });   // the cloud of hands
        for (let i = 0; i < 10; i++) later(i * PER * 0.08, () => {   // and every one of them lands
          if (!S) return; const q = chest(to);
          if (i % 3 === 0) gesture(o, i % 2 ? 'backhand' : 'slap', PER*.24);
          play('sf-pat', 0.6 + 0.4 * Math.random()); if (i % 3 === 0) play('swish', 0.5);
          spawn(A.spark, { x: q.x + rnd(-0.55, 0.55), y: q.y + rnd(-0.5, 0.65), z: q.z + rnd(-0.3, 0.3), s0: 0.35, s1: 0.9, life: 0.13, rot: rnd(0, 3) });
          spawn(A.dust, { x: q.x + rnd(-0.6, 0.6), y: q.y + rnd(-0.7, 0.3), z: q.z, s0: 0.3, s1: 0.9, life: 0.4, vx: rnd(-1, 1), vy: rnd(0.2, 1), add: false, op: 0.6 });
          od.roll = rnd(-0.6, 0.6); S.trauma = Math.min(1, S.trauma + 0.07); o.roll = rnd(-0.25, 0.25);
        });
        hop(od, 0.7, PER * 0.85); twirl(to, 4, PER * 0.85); hop(o, 0.25, PER * 0.8); twirl(atk, 2, PER * 0.8);
        later(PER * 0.82, () => {   // the one that counts, under a flash of lightning
          if (!S) return; od.roll = 0; o.roll = 0; bolt(to); play('sf-thunder', 0.6);
          impact(to, k, ev, lastOn, { snd: last ? 'sf-big' : 'sf-hit', word: ['TÀ!', 'TÀ! TÀ!', 'TÀ! TÀ! TÀ!'][Math.min(k, 2)], loud: true });
          if (last && up(to)) later(0.22, () => {   // and one more for the road: a hand the size of a door, from the sky
            if (!S || !up(to)) return; const c = chest(to), d = 0.12; spawn(A.hand, { x: c.x, y: c.y + 3.2, z: c.z, s0: 3.0, s1: 3.0, life: d, vy: -2.6 / d, add: false, solid: true, rot: 3.14 });
            later(d, () => { if (!S || !up(to)) return; bolt(to); inv(); ono(to, 'BUM!', 'big', 0.9); play('sf-thunder', 1); hammer(to, 0.6); });
          });
        });
      }));
      later(PER * hits.length + 1.3, () => {
        if (!S) return; if (tg && !S.duel.foes[def.k].down) S.target = def; tw(o, 'f', 0, 0.42); hop(o, 0.55, 0.42);
        later(0.42, () => { if (!S) return; const p = posOf(atk); dust(p.x, p.z, 4); play('sf-land', 0.8); later(0.25, () => done(ev)); });
      });
    });
  }
  // the FF step-in: dash to the target, slap (once or more), hop back to the mark
  function playSlap(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk), od = animOf(def), h = HAND[ev.move] || HAND.buaffa;
    const dist = h.behind ? gap(atk, def) + 0.6 : gap(atk, def) - REACH, wind = h.wind || 0, tail = h.launch ? 0.75 : h.spinSnd ? 0.3 : 0;
    const p0 = posOf(atk);
    play('sf-dash', 0.8); o.run = 1; tw(o, 'f', dist, 0.26, k => k * (2 - k));
    if (h.behind) { od.hold = true; tw(o, 's', 0.55, 0.26); }   // round the camera's side of him, to stand behind
    for (let i = 0; i < 3; i++) later(0.04 + i * 0.06, () => { if (!S) return; const p = posOf(atk); streak(p.x, floorY(p.x, p.z) + 0.9 + rnd(-0.3, 0.3), p.z); });
    dust(p0.x, p0.z, 3);
    const pile = MOVES[ev.move].pile ? liveFoes().filter(g => g !== atk) : [];   // a Boccia: the others pile in too
    for (const g of pile) { g.a.run = 1; tw(g.a, 'f', gap(g, def) - REACH - 0.3, 0.3, k => k * (2 - k)); }
    // a Timpesta over several foes (ev.targets): the slapper steps to the next foe between hits, and each foe's own last hit is the one that can KO it
    const tg = ev.targets ? ev.targets.map(k => S.foes.find(f => f.k === k)) : null, gp = tg ? 0.62 : h.alt ? 0.34 : 0.45, hits = ev.hits;
    later(0.28, () => {
      if (!S) return; o.run = 0;
      if (wind) { tw(o, 'roll', back(atk) * 0.38, wind * 0.6); tw(o, 'f', dist - 0.3, wind * 0.6); hop(o, 0.14, wind); play(h.power ? 'sf-power' : 'sf-windup', 1); }   // the arm goes all the way back
      if (h.power) { over('sf-dark', wind + 0.5); over('sf-lines', wind + 0.2); const c = chest(atk); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = 1.6; later(i * 0.03, () => S && spawn(art().spark, { x: c.x + Math.cos(a) * r, y: c.y + 0.4 + Math.sin(a) * r, z: c.z, s0: 0.3, s1: 0.06, life: 0.3, vx: -Math.cos(a) * r / 0.3, vy: -Math.sin(a) * r / 0.3, color: 0xffcf4a })); } }   // strength gathers: sparks fly in to the hand
      hits.forEach((n, k) => later(wind + k * gp, () => {
        if (!S) return;
        const to = tg ? tg[k] : def, lastOn = tg ? tg.lastIndexOf(to) === k : k === hits.length - 1;
        const strike = () => {
          if (!S) return;
          const how = h.alt ? { back: k % 2 === 1 } : h.how, snd = h.last && k === hits.length - 1 ? h.last : h.snd;
          const contact = () => {
            impact(to, k, ev, lastOn, { snd, fwd: h.behind });
            if (lastOn && up(to)) {
              if (h.launch) { flash(); launch(to); }
              else if (h.twirl) { twirl(to, h.twirl, 0.3 + 0.2 * Math.abs(h.twirl)); if (h.spinSnd) { play('sf-spin', 1); { const c = chest(to); for (let i = 0; i < 12; i++) spawn(art().dust, { x: 0, y: 0, z: 0, s0: 0.3 + i * 0.05, s1: 0.5 + i * 0.07, life: 1.0, add: false, op: 0.7, orbit: { x: c.x, y: c.y - 0.9 + i * 0.17, z: c.z, r: 0.25 + i * 0.06, a: i * 1.3, w: 15 } }); } later(0.3 + 0.2 * Math.abs(h.twirl), () => { if (!S) return; const od2 = animOf(to); for (let i = 0; i < 5; i++) later(i * 0.08, () => { if (S) od2.roll = (i % 2 ? 1 : -1) * 0.18; }); later(0.42, () => { if (S) od2.roll = 0; }); }); } }   // and he sways, dizzy
              if (h.bob) { const od2 = animOf(to); for (let i = 0; i < 6; i++) later(0.05 + i * 0.1, () => { if (!S) return; hop(od2, 0.3 - i * 0.045, 0.09); play('boing', 0.6 - i * 0.08); }); }
            }
            return chest(to);
          };
          if (wind) { tw(o, 'f', dist, 0.08); o.roll = -back(atk) * 0.3; tw(o, 'roll', 0, 0.35); }   // and the whole body comes through with it
          gesture(o, how?.back ? 'backhand' : h.power || h.alt ? 'punch' : 'slap', .33);
          for (const g of pile) gesture(g.a, 'punch', .33);
          if (mine) { if (!swing(contact, how)) contact(); else play('swish', wind ? 1 : 0.7); }
          else { S.hander = atk; if (theirHand.start(contact, how)) play('swish', wind ? 1 : 0.7); else contact(); }
          o.lift = 0; hop(o, 0.12, 0.2); for (const g of pile) { g.a.run = 0; hop(g.a, 0.12, 0.2); }
        };
        if (tg && k && to !== tg[k - 1]) { S.target = to; o.run = 1; tw(o, 'f', gap('you', to) - REACH, 0.2, q => q * (2 - q)); play('sf-dash', 0.5); later(0.2, () => { if (S) o.run = 0; strike(); }); }
        else strike();
      }));
      later(wind + gp * (hits.length - 1) + 0.5 + tail, () => {   // back to the mark with a hop
        if (!S) return; if (tg && !S.duel.foes[def.k].down) S.target = def; tw(o, 'f', 0, 0.42); hop(o, 0.55, 0.42); for (const g of pile) { tw(g.a, 'f', 0, 0.42); hop(g.a, 0.55, 0.42); }
        if (h.behind) { tw(o, 's', 0, 0.42); od.hold = false; }
        later(0.42, () => { if (!S) return; const p = posOf(atk); dust(p.x, p.z, 4); play('sf-land', 0.8); later(0.25, () => done(ev)); });
      });
    });
  }
  // a feint: the player shows a hand, hops aside with a turn, the target lunges at nothing (a slide whistle), goes flat on its face and rolls
  function playTrick(ev) {
    const you = S.youA, foe = ev.foe, fa = foe.a;
    shout(car.x, floorY(car.x, car.z) + 1.9, car.z, T('Ccà sugnu!', 'Over here!'));
    gesture(you, 'slap', .33); tw(you, 'f', 0.35, 0.12); play('sf-fake', 1);   // the hand shown
    later(0.16, () => { if (!S) return; tw(you, 'f', 0, 0.2); tw(you, 's', -1.1, 0.25); hop(you, 0.4, 0.3); twirl('you', 1, 0.3); play('sf-dash', 0.6); });
    later(0.3, () => { if (!S) return; fa.run = 1; tw(fa, 'f', gap('you', foe) + 0.1, 0.42, k => k * k); play('sf-trip', 1); over('sf-lines', 0.45); });   // past the player, out of the ring and into the crates
    later(0.72, () => {
      if (!S) return; fa.run = 0; impact(foe, 0, ev, true, { fwd: true, stay: true });
      if (!S.duel.foes[foe.k].down) { fa.roll = -back(foe) * 1.4; hop(fa, 0.25, 0.3); later(0.55, () => S && tw(fa, 'roll', 0, 0.35)); }   // flat on his face, then up
      const p = posOf(foe); dust(p.x, p.z, 14); cheer(1, false); play('tock', 1); play('sf-boom', 0.8); S.trauma = Math.min(1, S.trauma + 0.45);
      // a heap of rubbish is there where he falls (the owner, 11 Dec 2026): bags, and what was in them goes up in the air; he gets up with a banana peel on his head
      const A = art(), gy = floorY(p.x, p.z);
      for (let i = 0; i < 6; i++) { const a = i * 1.05, r = i ? 0.55 : 0; spawn(A.bag, { x: p.x + Math.cos(a) * r, y: gy + 0.38 + (i ? 0 : 0.35), z: p.z + Math.sin(a) * r, s0: 0.3, s1: 0.95, life: 1.55, add: false, solid: true, rot: rnd(-0.3, 0.3) }); }
      for (let i = 0; i < 9; i++) { const a = rnd(0, 6.283), m = [A.bag, A.peel, A.bone][i % 3]; spawn(m, { x: p.x, y: gy + 0.6, z: p.z, s0: 0.5, s1: 0.5, life: 1.1, vx: Math.cos(a) * rnd(1.5, 3.5), vy: rnd(4, 8), vz: Math.sin(a) * rnd(1.5, 3.5), g: 13, add: false, spin: rnd(-9, 9), solid: true }); }
      for (let i = 0; i < 6; i++) later(0.1 + i * 0.1, () => S && spawn(A.stink, { x: p.x + rnd(-0.6, 0.6), y: gy + 0.6, z: p.z + rnd(-0.6, 0.6), s0: 0.35, s1: 1.1, life: 1.2, vy: 0.8, add: false, op: 0.8 }));
      play('sf-flies', 1); later(0.25, () => S && play('sf-can', 0.7));
      if (up(foe)) spawn(A.peel, { x: 0, y: 0, z: 0, s0: 0.5, s1: 0.5, life: 2.4, add: false, solid: true, follow: { side: foe, dx: 0, dy: 0.72 } });
      if (up(foe)) { const c = chest(foe); for (let i = 0; i < 4; i++) spawn(art().star, { x: 0, y: 0, z: 0, s0: 0.24, s1: 0.24, life: 1.2, add: false, orbit: { x: c.x, y: c.y + 0.3, z: c.z, r: 0.34, a: i * 1.57, w: 5 } }); later(0.2, () => S && play('sf-twinkle', 0.8)); }
    });
    later(1.5, () => { if (!S) return; if (!S.duel.foes[foe.k].down) { fa.run = 1; tw(fa, 'f', 0, 0.6); later(0.6, () => { if (S) fa.run = 0; }); } later(0.35, () => S && tw(you, 's', 0, 0.35)); });
    later(2.3, () => done(ev));
  }
  // the voice moves, each its own. The Abbanniata: head back, then the cry thrown at everyone in wide amber rings, the street shakes. The mockery: pointing and
  // laughing, three hops and three "Ah!", the crowd joins in and he sinks. A foe's shout: a rough bark and plain rings.
  const VOICE = { abbanniata: { snd: 'sf-abbannia', cry: true, color: 0xffcf4a, s1: 2.1, at: 0.74 }, sfuttuta: { snd: 'sf-sfutti', mock: true, color: 0xf5a9c9, s1: 1.2, at: 0.8 } };
  function playShout(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk), od = animOf(def), v = VOICE[ev.move] || { snd: 'sf-shout', color: 0xffffff, s1: 1.4, at: 0.62 };
    const a = chest(atk), ln = MOVES[ev.move].line, t0 = v.cry ? 0.22 : 0;
    if (v.cry) { tw(o, 'roll', back(atk) * 0.4, 0.2); tw(o, 'f', -0.2, 0.2); play('sf-windup', 0.8); }   // a big breath, head back
    later(t0, () => {
      if (!S) return;
      tw(o, 'f', v.cry ? 0.7 : 0.5, 0.2); o.roll = -back(atk) * 0.15; tw(o, 'roll', 0, 0.8); if (v.cry) hop(o, 0.25, 0.3);
      shout(a.x, a.y + 0.8, a.z, mine ? (ln ? T(ln[0], ln[1]) : T('Oooh!', 'Oi!')) : T('Ma cu ti cunusci?!', 'Who even are you?!'));
      play(v.snd, 1); if (v.cry) S.trauma = Math.min(1, S.trauma + 0.3);
      const ring = (f, n, op) => { for (let i = 0; i < n; i++) later(0.12 + i * 0.09, () => { if (!S) return; const p = chest(atk), q = chest(f), d = 0.5; spawn(art().ring, { x: p.x, y: p.y + 0.3, z: p.z, s0: 0.3, s1: v.s1, life: d, vx: (q.x - p.x) / d, vy: -0.4, vz: (q.z - p.z) / d, op, color: v.color }); }); };
      ring(def, v.cry ? 6 : 4, 0.75);
      if (mine) for (const sp of ev.splash) { const f = S.foes.find(g => g.k === sp.i); if (f) ring(f, v.cry ? 5 : 3, 0.65); }
      if (v.mock) {   // ha, ha, ha: a hop and an "Ah!" each, the crowd laughs with you
        for (let i = 0; i < 3; i++) later(0.36 + i * 0.12, () => { if (!S) return; hop(o, 0.16, 0.11); const p = chest(atk); pop(p.x + rnd(-0.3, 0.3), p.y + 0.7 + i * 0.2, p.z, 'Ah!', '', 'weak'); });
        later(0.5, () => { if (S) { play('sf-laugh', 0.9); cheer(1, false); } });
      }
    });
    later(t0 + v.at, () => {
      if (!S) return; impact(def, 0, ev, true); splash(ev);
      if (v.mock && up(def)) { tw(od, 'size', 0.5, 0.35); play('sf-shrink', 1); later(0.9, () => { if (S) { tw(od, 'size', 1, 0.25, k => k * (2 - k)); play('sf-grow', 0.8); } });   /* he feels this small */ hop(od, -0.14, 0.7); for (let i = 0; i < 6; i++) later(i * 0.07, () => { if (S) od.roll = (i % 2 ? 1 : -1) * 0.1; }); later(0.45, () => { if (S) od.roll = 0; }); }   // he sinks into his shoulders
      if (v.cry) {   // the cry blows them off their feet: back they slide, turning, in the dust
        cheer(0.8); over('sf-lines', 0.5); S.trauma = Math.min(1, S.trauma + 0.4);
        { const p = chest(atk), q = chest(def), dx = q.x - p.x, dz = q.z - p.z, A = art(); for (let i = 0; i < 12; i++) later(i * 0.04, () => S && spawn([A.crate, A.feather, A.peel, A.dust][i % 4], { x: p.x + rnd(-1, 1), y: p.y + rnd(-0.8, 0.9), z: p.z + rnd(-1, 1), s0: 0.45, s1: 0.45, life: 0.8, vx: dx * 2.2, vy: rnd(0, 2), vz: dz * 2.2, g: 3, add: false, spin: rnd(-12, 12) })); }   // everything loose goes with the wind
        for (const f of [def, ...(mine ? ev.splash.map(sp => S.foes.find(g => g.k === sp.i)).filter(Boolean) : [])]) { if (!up(f)) continue; const of = animOf(f); tw(of, 'f', -1.7, 0.3, k => k * (2 - k)); twirl(f, 2, 0.55); hop(of, 0.45, 0.4); const p = posOf(f); dust(p.x, p.z, 6); later(0.75, () => { if (S && up(f)) tw(of, 'f', 0, 0.4); }); }
      }
    });
    later(t0 + v.at + 0.2, () => S && tw(o, 'f', 0, 0.3));
    later(t0 + v.at + (v.cry ? 1.25 : v.mock ? 1.25 : 0.7), () => done(ev));
  }
  // a move that hits everyone: the others standing take theirs as the target takes its own
  function splash(ev) {
    if (!S || !ev.splash?.length) return;
    for (const s of ev.splash) {
      const foe = S.foes.find(f => f.k === s.i); if (!foe) continue;
      const p = chest(foe), o = foe.a;
      foe.shown = Math.max(S.duel.foes[s.i].pac, foe.shown - s.n);
      pop(p.x, p.y + 0.55, p.z, `−${s.n}`, '', 'mine'); burst(p, false); plateHit(foe);
      o.f = Math.max(-0.9, o.f - 0.3); tw(o, 'f', 0, 0.45, k => 1 - (1 - k) * (1 - k));
      if (s.down) later(0.05, () => S && knockDown(foe, false));
    }
    paintBars();
  }
  // the stare (Malataliata): everything slows, the starer walks in close under a low growl, the eye catches the light, and the other one loses his nerve: a rattle, a shake
  // from head to foot, a step back. Their next move is softer
  function playStare(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk), od = animOf(def), a = chest(atk), ln = MOVES[ev.move].line;
    play('sf-stare', 1); slowmo(0.5, 0.6); over('sf-dark', 1.5); dom('sf-eyes', '<i></i><i></i>', 1.15);
    tw(o, 'f', Math.max(0.7, gap(atk, def) - 1.5), 0.5, k => k); tw(o, 'roll', -back(atk) * 0.12, 0.5);   // slowly, leaning in
    shout(a.x, a.y + 0.8, a.z, mine && ln ? T(ln[0], ln[1]) : T('Chi talìi?', 'What you looking at?'));
    later(0.5, () => { if (!S) return; const p = chest(atk), q = chest(def), d = 0.22; spawn(art().spark, { x: p.x, y: p.y + 0.5, z: p.z, s0: 0.3, s1: 1.6, life: 0.35, rot: 0.4 }); play('sf-glint', 1);
      for (let i = 0; i < 5; i++) later(0.08 + i * 0.04, () => S && spawn(art().ring, { x: p.x, y: p.y + 0.5, z: p.z, s0: 0.15, s1: 0.5, life: d, vx: (q.x - p.x) / d, vy: 0, vz: (q.z - p.z) / d, op: 0.9, color: 0xff3b4d })); });   // the look itself crosses the ring, red
    for (let i = 0; i < 8; i++) later(0.62 + i * 0.05, () => { if (S) od.roll = (i % 2 ? 1 : -1) * (0.06 + i * 0.015); });   // the shake grows
    later(1.02, () => {
      if (!S) return; od.roll = 0; impact(def, 0, ev, true);
      if (up(def)) { hop(od, 0.9, 0.4); play('boing', 0.9); later(0.4, () => { if (!S) return; for (let i = 0; i < 6; i++) later(i * 0.05, () => { if (S) od.roll = (i % 2 ? 1 : -1) * 0.12; }); later(0.32, () => { if (S) od.roll = 0; }); }); }   // he jumps out of his skin, and lands shaking
      const q = chest(def); pop(q.x, q.y + 1.0, q.z, T('cchiù moḍḍu', 'softer'), T(`−${ev.push} â prossima`, `−${ev.push} next hit`), 'weak');
      for (let i = 0; i < 9; i++) spawn(art().dust, { x: q.x + rnd(-0.2, 0.2), y: q.y + 0.55, z: q.z, s0: 0.1, s1: 0.22, life: 0.6, vx: rnd(-0.6, 0.6), vy: 1.4, g: 6, add: false, op: 0.9, color: 0x9fd8ff });   // sweat
    });
    later(1.3, () => { if (S) { tw(o, 'f', 0, 0.35); tw(o, 'roll', 0, 0.3); } });
    later(2.0, () => done(ev));
  }
  function playTappina(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you';
    const a = chest(atk), b = chest(def), o = animOf(atk), map = art().tappina;
    const at = (k, h) => ({
      x: a.x + (b.x - a.x) * k + S.nx * 0.42,
      y: a.y + (b.y - a.y) * k + h,
      z: a.z + (b.z - a.z) * k + S.nz * 0.42,
    });
    const foot = at(0.06, -0.86), hand = at(0.12, 0.05), target = at(1, 0.27);
    function arc(p, q, life, height, s0, s1, turns) {
      const g = 8 * height / (life * life);
      spawn(map, { ...p, life, s0, s1, g, add: false, solid: true,
        vx: (q.x - p.x) / life, vy: (q.y - p.y) / life + g * life / 2,
        vz: (q.z - p.z) / life, spin: (mine ? 1 : -1) * turns * 2 * Math.PI / life });
    }
    setShot('idle');
    hop(o, 0.22, 0.3); tw(o, 'roll', back(atk) * 0.32, 0.27);
    play('sf-flick', 0.8); arc(foot, hand, 0.3, 0.12, 0.55, 1.12, 1);
    later(0.3, () => {
      tw(o, 'roll', 0, 0.22); play('swish', 0.9);
      arc(hand, target, 0.46, 0.47, 1.12, 1.25, 1);
    });
    const beyond = at(1 + 1.05 / Math.max(1, gap(atk, def)), 0.58);
    later(0.76, () => {
      impact(def, 0, ev, false, { soft: true });
      ono(def, 'CIÀFF!', 'tappina', 0.38);
      arc(target, beyond, 0.24, 0.25, 1.25, 1.05, 0.5);
    });
    later(1, () => {
      play('boing', 0.6);
      arc(beyond, target, 0.26, 0.1, 1.05, 1.25, 0.5);
    });
    later(1.26, () => {
      impact(def, 1, ev, true);
      ono(def, 'RI-CIÀFF!', 'tappina', 0.58);
      arc(target, foot, 0.42, 0.35, 1.25, 0.55, 1);
    });
    later(1.68, () => { hop(o, 0.12, 0.18); play('sf-flick', 0.55); });
    later(1.88, () => done(ev));
  }

  // the Quasiatta (the owner's move, 8 Dec 2026): the thrower hops on one foot, pulls a shoe off and throws the sock; it spins over in an arc, lands on the face and the target
  // reels in a green cloud. Like the stare, his next hit is softer (push)
  function playThrow(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk), od = animOf(def), a = chest(atk), ln = MOVES[ev.move].line, A = art();
    shout(a.x, a.y + 0.8, a.z, ln ? T(ln[0], ln[1]) : T('Ciàuru!', 'Smell this!'));
    const T0 = 0.75;   // first the shoe comes off (the owner, 11 Dec 2026: "should show the scarpa levata"): pulled at hopping on one foot, it pops off, flies over his shoulder into the crowd
    for (let i = 0; i < 5; i++) later(i * 0.13, () => { if (!S) return; hop(o, 0.2, 0.12); o.roll = (i % 2 ? 1 : -1) * 0.22; play('boing', 0.35); });
    { const p = posOf(atk), gy = floorY(p.x, p.z), fx1 = mine ? S.ux : -S.ux, fz1 = mine ? S.uz : -S.uz; spawn(A.shoe, { x: p.x + fx1 * 0.25, y: gy + 0.3, z: p.z + fz1 * 0.25, s0: 0.55, s1: 0.55, life: 0.5, vy: 1.6, add: false, solid: true, rot: 0.3, spin: 3 });
      later(0.5, () => { if (!S) return; const q = posOf(atk); play('sf-flick', 1); spawn(A.shoe, { x: q.x + fx1 * 0.25, y: gy + 1.1, z: q.z + fz1 * 0.25, s0: 0.55, s1: 0.8, life: 0.8, vx: -fx1 * 4.5, vy: 6, vz: -fz1 * 4.5, g: 13, add: false, solid: true, spin: 16 }); spawn(A.spark, { x: q.x + fx1 * 0.25, y: gy + 1.1, z: q.z + fz1 * 0.25, s0: 0.3, s1: 0.9, life: 0.2 });
        later(0.8, () => { if (!S) return; play('tock', 1); cheer(0.5, false); }); });   // and somebody in the crowd gets it
      later(0.55, () => { if (!S) return; const q = chest(atk); for (let i = 0; i < 5; i++) later(i * 0.04, () => S && spawn(A.stink, { x: q.x + fx1 * 0.25 + rnd(-0.2, 0.2), y: gy + 0.4, z: q.z + fz1 * 0.25, s0: 0.3, s1: 0.9, life: 0.9, vy: 1.1, add: false, op: 0.8 })); }); }   // what was in the shoe
    later(T0 + 0.3, () => { if (!S) return; tw(o, 'roll', back(atk) * 0.35, 0.1); });   // the arm back
    later(T0 + 0.42, () => { if (!S) return; o.roll = -back(atk) * 0.25; tw(o, 'roll', 0, 0.3); gesture(o, 'punch', .33); tw(o, 'f', 0.45, 0.12); hop(o, 0.2, 0.25); play('swish', 1); });
    const FLY = 0.48;
    later(T0 + 0.42, () => {   // the sock: from the thrower's hand to the face, up and over
      if (!S) return; const p = chest(atk), G = 14, y0 = p.y + 0.35;
      for (const f of [def, ...(mine ? ev.splash.map(s => S.foes.find(o => o.k === s.i)).filter(Boolean) : [])]) {   // an all-foes throw: a sock flies to each foe standing
        const q = chest(f), y1 = q.y + 0.4;
        for (let i = 1; i < 7; i++) later(i * FLY / 7, () => { if (!S) return; const k = i / 7; spawn(A.stink, { x: p.x + (q.x - p.x) * k, y: y0 + (y1 - y0) * k + G * FLY * FLY / 2 * k * (1 - k) * 2, z: p.z + (q.z - p.z) * k, s0: 0.25, s1: 0.7, life: 0.6, vy: 0.4, add: false, op: 0.7 }); });   // it leaves a trail
        spawn(A.sock, { x: p.x, y: y0, z: p.z, s0: 0.6, s1: 0.95, life: FLY, lin: true, vx: (q.x - p.x) / FLY, vy: (y1 - y0) / FLY + G * FLY / 2, vz: (q.z - p.z) / FLY, g: G, add: false, spin: mine ? -14 : 14, solid: true });
      }
    });
    later(T0 + 0.42 + FLY, () => {
      if (!S) return; impact(def, 0, ev, true); splash(ev); later(0.12, () => S && play('sf-stink', 1)); cheer(0.5, false); over('sf-tint', 1.3);
      if (up(def)) { later(0.35, () => { if (!S || !up(def)) return; tw(od, 'roll', back(def) * 1.5, 0.3, k => k * k); later(0.3, () => { if (!S) return; const p = posOf(def); dust(p.x, p.z, 6); play('sf-land', 1); play('sf-flies', 1); }); later(0.95, () => { if (!S) return; tw(od, 'roll', 0, 0.12); hop(od, 0.5, 0.35); play('boing', 0.9); }); }); }
      for (const f of [def, ...(mine ? ev.splash.map(s => S.foes.find(o => o.k === s.i)).filter(Boolean) : [])].slice(1)) { const q = chest(f); for (let i = 0; i < 6; i++) { const ang = i / 6 * 6.283; later(i * 0.05, () => S && spawn(A.stink, { x: q.x + Math.cos(ang) * 0.35, y: q.y + 0.3, z: q.z + Math.sin(ang) * 0.35, s0: 0.35, s1: 1.0, life: 1.0, vx: Math.cos(ang) * 0.35, vy: 0.7, vz: Math.sin(ang) * 0.35, add: false, op: 0.8, rot: ang })); } }   // the stink over the others too
      const q = chest(def);
      for (let i = 0; i < 9; i++) { const ang = i / 9 * 6.283; later(i * 0.05, () => S && spawn(A.stink, { x: q.x + Math.cos(ang) * 0.35, y: q.y + 0.3, z: q.z + Math.sin(ang) * 0.35, s0: 0.35, s1: 1.1, life: 1.1, vx: Math.cos(ang) * 0.35, vy: 0.7, vz: Math.sin(ang) * 0.35, add: false, op: 0.8, rot: ang })); }
      spawn(A.sock, { x: q.x, y: q.y + 0.4, z: q.z, s0: 0.5, s1: 0.5, life: 0.7, vy: -0.5, g: 6, add: false, spin: 4 });   // it drops off the face
      for (let i = 0; i < 6; i++) later(0.1 + i * 0.08, () => { if (S) od.roll = (i % 2 ? 1 : -1) * 0.16; });
      later(0.6, () => { if (!S) return; od.roll = 0; if (ev.push) pop(q.x, q.y + 1.0, q.z, T('cchiù moḍḍu', 'softer'), T(`−${ev.push} â prossima`, `−${ev.push} next hit`), 'weak'); });
    });
    later(T0 + 1.25, () => S && tw(o, 'f', 0, 0.3));
    later(T0 + 2.75, () => done(ev));
  }
  // the toenail kick (the owner's move, 9 Dec 2026): the kicker runs in, jumps leaning back and swings a bare foot across the face; the nail leaves a cut in the air and he reels
  function playKick(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk), od = animOf(def), a = chest(atk), ln = MOVES[ev.move].line, A = art();
    const dist = gap(atk, def) - REACH - 0.25, p0 = posOf(atk), tilt = mine ? -1 : 1;
    shout(a.x, a.y + 0.8, a.z, ln ? T(ln[0], ln[1]) : T('Talìa ccà!', 'Look here!'));
    for (let i = 0; i < 2; i++) later(i * 0.14, () => { if (!S) return; hop(o, 0.14, 0.12); o.roll = (i % 2 ? 1 : -1) * 0.15; });   // the shoe kicked off, on one foot
    later(0.3, () => { if (!S) return; o.roll = 0; play('sf-dash', 0.8); o.run = 1; tw(o, 'f', dist, 0.24, k => k * (2 - k)); dust(p0.x, p0.z, 3); });
    later(0.54, () => {   // the jump, leaning back, and the foot comes round
      if (!S) return; o.run = 0; gesture(o, 'kick', .5); hop(o, 1.1, 0.5); o.roll = tilt * 0.7; tw(o, 'roll', 0, 0.5); twirl(atk, 2, 0.45); slowmo(0.1, 0.35); over('sf-dark', 1.5); over('sf-lines', 0.5);   // up, leaning far back, the whole body turning with the leg
      const p = chest(atk), q = chest(def), dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l, d = 0.22, y = q.y + 0.35;
      spawn(A.foot, { x: q.x - sx * 0.7 - dx / l * 0.15, y: y - 0.15, z: q.z - sz * 0.7 - dz / l * 0.15, s0: 0.6, s1: 0.6, life: d, vx: sx * 1.4 / d, vy: 0.5, vz: sz * 1.4 / d, add: false, solid: true, rot: tilt * 0.3, spin: -tilt * 3 });
      play('swish', 1);
    });
    for (let i = 0; i < 5; i++) later(0.65 + i * 0.07, () => { if (!S) return; const el = dom('sf-cut', '', 0.55); el.style.rotate = [-22, 31, -58, 12, 74][i] * (mine ? 1 : -1) + 'deg'; el.style.top = [46, 40, 50, 55, 44][i] + '%'; play('sf-slice', 0.8); if (!i) slowmo(0.5, 0.1); S.trauma = Math.min(1, S.trauma + 0.12); const q = chest(def); spawn(A.slash, { x: q.x + rnd(-0.3, 0.3), y: q.y + rnd(0, 0.6), z: q.z, s0: 0.8, s1: 1.8, life: 0.35, op: 0.9, rot: rnd(-1.5, 1.5) }); });   // five cuts, across everything; the world holds its breath   // the cut, across everything; the world holds its breath
    later(1.12, () => {
      if (!S) return; impact(def, 0, ev, true, { snd: 'sf-big', loud: true }); if (up(def)) { twirl(def, -3, 0.8); hop(animOf(def), 0.8, 0.6); play('sf-spin', 0.8); }
      const q = chest(def); spawn(A.slash, { x: q.x, y: q.y + 0.35, z: q.z, s0: 0.9, s1: 1.6, life: 0.5, op: 0.95, rot: tilt * 0.35 }); later(0.07, () => S && spawn(A.slash, { x: q.x, y: q.y + 0.3, z: q.z, s0: 1.1, s1: 2.2, life: 0.4, op: 0.5, rot: tilt * 0.35 }));   // the cut, and its echo
      S.trauma = Math.min(1, S.trauma + 0.25);
      for (let i = 0; i < 6; i++) later(0.06 + i * 0.07, () => { if (S) od.roll = (i % 2 ? 1 : -1) * 0.2; });
      later(0.5, () => { if (S) od.roll = 0; });
    });
    later(1.7, () => { if (!S) return; tw(o, 'f', 0, 0.42); hop(o, 0.45, 0.42); later(0.42, () => { if (!S) return; const p = posOf(atk); dust(p.x, p.z, 4); play('sf-land', 0.8); }); });
    later(2.45, () => done(ev));
  }
  function playHeadbutt(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk);
    play('sf-dash', .7);
    o.run = 1;
    tw(o, 'f', gap(atk, def) - .80, .21);
    later(.21, () => {
      if (!S) return;
      o.run = 0;
      gesture(o, 'headbutt', .42);
      play('swish', .65);
    });
    later(.35, () => {
      if (!S) return;
      impact(def, 0, ev, true);
      tw(o, 'f', 0, .4);
      hop(o, .16, .32);
    });
    later(.93, () => done(ev));
  }
  // the Pignatello (the owner's move, 9 Dec 2026): the puncher steps in, raises a closed fist high and brings it straight down on the top of the head; the target ducks under it,
  // sees stars and, like the stare, his next hit is softer (push)
  const front = (def, atk) => { const q = chest(def), p = chest(atk), l = Math.hypot(p.x - q.x, p.z - q.z) || 1; return { x: q.x + (p.x - q.x) / l * 0.35, y: q.y, z: q.z + (p.z - q.z) / l * 0.35 }; };   // just in front of the head, on the puncher's side, so the head does not hide the fist
  let tube, tubeFrame, spinner;
  function stopTube() {
    if (!spinner) return;
    spinner.spin = 0;
    scene.remove(tube.prop);
    spinner = tubeFrame = null;
  }
  function playTube(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you';
    const a = chest(atk), yaw = mine ? S.a : S.a + Math.PI;
    // Start with the open bell visible from the side camera.
    const dir = Math.cos(yaw) * S.nx - Math.sin(yaw) * S.nz > 0 ? -1 : 1;
    const contactAngle = f => {
      const p = chest(f), delta = Math.atan2(p.x - a.x, p.z - a.z) - yaw;
      return dir * Math.atan2(Math.sin(delta), Math.cos(delta));
    };
    const start = S.clock, contacts = [{ angle: contactAngle(def) }];
    let length = gap(atk, def);
    for (const hit of ev.splash || []) {
      const f = S.foes.find(g => g.k === hit.i);
      if (!f) continue;
      contacts.push({ angle: contactAngle(f), hit });
      length = Math.max(length, gap(atk, f));
    }
    contacts.sort((x, y) => x.angle - y.angle);
    tube ??= makeTubo();
    const { prop } = tube;
    scene.add(prop);
    spinner = animOf(atk);
    setShot('idle');
    play('sf-power', 0.55);
    later(0.38, () => play('swish', 1));
    tubeFrame = () => {
      const t = S.clock - start, p = chest(atk);
      const reveal = clamp01(t / 0.26), turn = sm(clamp01((t - 0.32) / 1.14));
      const scale = sm(reveal) + 0.13 * Math.sin(Math.PI * reveal) - sm(clamp01((t - 1.46) / 0.18));
      const angle = turn * Math.PI * 2 - 1.17;
      spinner.spin = dir * turn * Math.PI * 2;
      prop.position.set(p.x, p.y - 0.27, p.z);
      prop.rotation.set(-0.035 * (1 - sm(clamp01(t / 0.53))), yaw + dir * angle, 0, 'YXZ');
      prop.scale.setScalar(scale);
      // Telescope out of the reveal pose so the bell never fills the lens.
      const reach = sm(clamp01((1.17 - Math.abs(angle)) / 0.55));
      tube.extend(length * (0.42 + 0.58 * reach));
      // Cross every angle even on a slow frame. Damage was resolved once by act().
      while (contacts.length && angle >= contacts[0].angle) {
        const { hit } = contacts.shift();
        if (!hit) impact(def, 0, ev, true, { loud: true });
        else { splash({ splash: [hit] }); play('sf-tube', 0.8); }
      }
      if (t >= 1.64) { stopTube(); done(ev); }
    };
    tubeFrame();
  }

  function playBonk(ev) {
    const mine = ev.side === 'you', atk = mine ? 'you' : ev.foe, def = mine ? ev.foe : 'you', o = animOf(atk), od = animOf(def), A = art(), dist = gap(atk, def) - REACH;
    play('sf-dash', 0.7); o.run = 1; tw(o, 'f', dist, 0.24, k => k * (2 - k));
    let fx0 = null;
    later(0.26, () => {   // the fist goes up
      if (!S) return; o.run = 0; hop(o, 0.9, 0.4); o.roll = back(atk) * 0.3; play('sf-power', 0.9); over('sf-dark', 0.9);
      const q = front(def, atk); spawn(A.fist, { x: q.x, y: q.y + 1.6, z: q.z, s0: 0.78, s1: 1.9, life: 0.3, lin: true, vy: 2.2,   /* the fist goes up and grows, big as an anvil */ add: false, solid: true }); fx0 = fx[fx.length - 1];
    });
    later(0.56, () => {   // and comes straight down on the head
      if (!S) return; gesture(o, 'punch', .33); if (fx0) fx0.t = fx0.life; o.roll = -back(atk) * 0.3; tw(o, 'roll', 0, 0.3); play('swish', 0.9);
      const q = front(def, atk), d = 0.1; spawn(A.fist, { x: q.x, y: q.y + 2.4, z: q.z, s0: 1.9, s1: 1.9, life: d, vy: -1.7 / d, add: false, solid: true });
    });
    later(0.66, () => {
      if (!S) return; impact(def, 0, ev, true, { loud: true }); S.trauma = Math.min(1, S.trauma + 0.2); { const c = chest(def); spawn(A.ring, { x: c.x, y: c.y - 0.85, z: c.z, s0: 0.5, s1: 4, life: 0.4, op: 0.9 }); }
      const q = chest(def), f = front(def, atk); spawn(A.fist, { x: f.x, y: f.y + 0.7, z: f.z, s0: 1.9, s1: 1.2, life: 0.35, vy: 2.4, g: 8, add: false }); flash();   // it bounces off
      if (up(def)) hammer(def, 0.7); else hop(od, -0.3, 0.45); later(0.2, () => S && play('sf-twinkle', 1));   // down into the ground like a nail
      for (let i = 0; i < 6; i++) later(0.3 + i * 0.09, () => { if (S) od.roll = (i % 2 ? 1 : -1) * 0.14; }); later(0.9, () => { if (S) od.roll = 0; });   // and he sways, seeing stars
      for (let i = 0; i < 5; i++) spawn(A.star, { x: 0, y: 0, z: 0, s0: 0.24, s1: 0.24, life: 1.4, add: false, orbit: { x: q.x, y: q.y + 0.6, z: q.z, r: 0.34, a: i * 1.257, w: 5 } });
      later(0.55, () => { if (!S) return; if (ev.push) pop(q.x, q.y + 1.2, q.z, T('cchiù moḍḍu', 'softer'), T(`−${ev.push} â prossima`, `−${ev.push} next hit`), 'weak'); });
    });
    later(1.05, () => { if (!S) return; tw(o, 'f', 0, 0.42); hop(o, 0.45, 0.42); later(0.42, () => { if (!S) return; const p = posOf(atk); dust(p.x, p.z, 4); play('sf-land', 0.8); }); });
    later(2.15, () => done(ev));
  }
  // the horn (Clacsonata): your parked ride blasts, rings of sound roll from it over every foe
  function playHorn(ev) {
    const foe = ev.foe, l = parked?.(), from = l ? { x: l.x, y: floorY(l.x, l.z) + 1.0, z: l.z } : chest('you');
    play('go', 1); S.trauma = Math.min(1, S.trauma + 0.3);
    shout(from.x, from.y + 0.9, from.z, T('PIIII-PÒ!', 'HONK HONK!'));
    const all = [foe, ...ev.splash.map(s => S.foes.find(f => f.k === s.i)).filter(Boolean)];
    for (const f of all) for (let i = 0; i < 4; i++) later(i * 0.08, () => { if (!S) return; const q = chest(f), d = 0.42; spawn(art().ring, { ...from, s0: 0.4, s1: 1.8, life: d, vx: (q.x - from.x) / d, vy: (q.y - from.y) / d, vz: (q.z - from.z) / d, op: 0.75, color: 0xffd25e }); });
    later(0.5, () => { impact(foe, 0, ev, true); splash(ev); });
    later(1.3, () => done(ev));
  }
  // the Reddibull (it was a breath out, Rifiatu, under a drink's name): a step back, the can comes up and cracks open, three gulps with the head back, the empty can
  // goes over the shoulder and tinkles away, and the player jumps, good as new: some patience and breath back
  function playBreath(ev) {
    const o = S.youA, A = art();
    // the can is held in front of the face, on the side the player looks to, and tipped toward the mouth (the owner, 11 Dec 2026: it "should be drunk from the other side":
    // it was tipped one way whichever way the player faced)
    const t = S.target ? S.target.mark : S.them0, m = S.you, dl = Math.hypot(t.x - m.x, t.z - m.z) || 1, fx_ = (t.x - m.x) / dl, fz_ = (t.z - m.z) / dl;
    const right = toScreen(m.x + fx_, floorY(m.x, m.z) + 1, m.z + fz_).x >= toScreen(m.x, floorY(m.x, m.z) + 1, m.z).x, tip = right ? -1.0 : 1.0;   // which way the player looks on screen
    const near = q => ({ x: q.x + fx_ * 0.5 + S.nx * 0.2, z: q.z + fz_ * 0.5 + S.nz * 0.2 });   // (the head leans back a little under it)
    tw(o, 'f', -0.4, 0.3); hop(o, 0.1, 0.3); play('sf-can', 1);
    { const q = chest('you'), n = near(q); spawn(A.can, { ...n, y: q.y - 0.25, s0: 0.6, s1: 0.6, life: 0.34, vy: 1.9, add: false, solid: true }); }
    later(0.34, () => {   // at the mouth, tipped: three gulps
      if (!S) return; const q = chest('you'), n = near(q);
      spawn(A.can, { ...n, y: q.y + 0.06, s0: 0.6, s1: 0.6, life: 0.56, add: false, solid: true, rot: tip });
      tw(o, 'roll', back('you') * 0.14, 0.12);
      for (let i = 0; i < 3; i++) later(0.03 + i * 0.15, () => { if (S) hop(o, 0.06, 0.12); });
    });
    later(0.9, () => {   // over the shoulder
      if (!S) return; const q = chest('you'), n = near(q);
      tw(o, 'roll', 0, 0.15);
      spawn(A.can, { ...n, y: q.y + 0.06, s0: 0.6, s1: 0.6, life: 0.75, vx: -fx_ * 2.8, vy: 3.4, vz: -fz_ * 2.8, g: 11, add: false, spin: tip * 13, rot: tip });
      later(0.6, () => S && play('sf-tink', 0.9));
    });
    later(1.0, () => {   // and it gives you wings (the owner, 11 Dec 2026: "we HAVE to add wings to the player"): they open, he rises beating them in a column of light, hangs there, and drops
      if (!S) return; const q = chest('you');
      shout(q.x, q.y + 0.8, q.z, T('Aaah!', 'Aaah!'));
      S.shownYou = S.duel.you.pac; paintBars(); paintPanel(); play('sf-heal', 1); play('sf-rocket', 0.8); over('sf-lines', 0.8); over('sf-dark', 2.0); cheer(0.7, false); flash();
      for (const dx of [-0.62, 0.62]) spawn(A.wing, { x: 0, y: 0, z: 0, s0: 1.15, s1: 1.15, life: 2.05, add: false, solid: true, follow: { side: 'you', dx, dy: -0.2, far: 0.3, flap: 13 } });
      hop(o, 0.85, 2.0);
      for (let i = 0; i < 6; i++) later(0.1 + i * 0.26, () => S && play('swish', 0.6));   // the wings beat
      pop(q.x, q.y + 0.6, q.z, `+${ev.healed}`, ev.gained ? T(`+${ev.gained} ciatu`, `+${ev.gained} breath`) : '', 'tap paratu');
      for (let i = 0; i < 36; i++) later(i * 0.05, () => { if (!S) return; const c = chest('you'), a = i * 0.8; spawn(i % 3 ? A.spark : A.feather, { x: c.x + Math.cos(a) * 0.5, y: c.y + (i % 3 ? -0.3 : 0.3), z: c.z + Math.sin(a) * 0.5, s0: i % 3 ? 0.3 : 0.28, s1: i % 3 ? 0.05 : 0.28, life: i % 3 ? 0.7 : 1.2, vx: i % 3 ? 0 : rnd(-0.8, 0.8), vy: i % 3 ? -3 : -1.1, add: !!(i % 3), spin: i % 3 ? 0 : rnd(-5, 5), color: i % 3 ? 0x9fe8ff : 0xffffff }); });   // light under him, feathers falling
      spawn(A.ring, { ...q, s0: 0.4, s1: 2.4, life: 0.4, op: 0.7, color: 0x9fe8ff });
      later(0.6, () => { if (!S) return; const c = chest('you'); play('sf-full', 1); spawn(A.ring, { ...c, y: c.y + 0.75, s0: 0.5, s1: 0.75, life: 1.1, op: 0.95, color: 0xffe066, solid: true }); });   // and a halo, why not
    });
    later(3.0, () => { if (!S) return; const p = posOf('you'), q = chest('you'); dust(p.x, p.z, 10); play('sf-boom', 0.7); S.trauma = Math.min(1, S.trauma + 0.3); spawn(A.ring, { ...q, y: q.y - 0.9, s0: 0.5, s1: 3.2, life: 0.45, op: 0.8, color: 0x9fe8ff }); tw(o, 'f', 0, 0.35); });
    later(3.5, () => done(ev));
  }
  function slowmo(d, k) { if (!S) return; if (S.slow <= 0 || k <= S.slowK) { S.slow = d; S.slowK = k; } }

  // the end of the fight: the last foe (or the player) flies, spins, lands flat with stars; the winner hops; the crowd goes wild
  // ---------------------------------------------------------------- what the players near me are told of my fight (src/sciarra/watch.js; sent by src/online/online.js in my info and my states)
  let pubE = 0, pubLeft = 0, pubTurn = 0;
  function pubBlow(def, ev) {   // a blow has landed on def: who, how, and what def has left
    const kind = kindCode(ev.move); if (!S || S.pvp || !kind) return;
    const k = isYou(def) ? ev.foe?.k : def.k, r = rulesOf(def); if (!(k >= 0 && k < 8)) return;
    pubTurn ^= 1; pubE = blowCode(pubTurn, !isYou(def), k, kind); pubLeft = r.down ? 0 : leftOf(r.pac, r.max);
  }
  const pub = () => { if (!S || S.pvp || S.coop?.guest) return null; const info = fightInfo(S.type, S.pubVar | 0, S.foes.length); return info ? { info, roll: blowRoll(pubE), left: pubLeft } : null; };
  const watch = createWatch({ scene, pedestrians, floorY, shout, play, makeArena, burst, car, STREET, MARK, RING_R, mine: () => !!S });
  const coop = createCoop({
    resolveFood, state: () => S, watch, car, radius: RING_R, root, begin, close,
    available: () => !S && !pending && !G && game.state === 'play',
    notice: () => dispatchEvent(new CustomEvent('pd-toast', { detail: { text: T('Sciarra un dispunìbbili', 'Sciarra unavailable') } })),
    refresh() {
      for (const f of S.foes) f.shown = S.duel.foes[f.k].pac;
      paintBars(); paintPanel();
    },
    lose() { S.duel.over = 'them'; ko('them'); },
    playMove(ev, foe) {
      const mine = ev.side === 'you';
      if (mine) S.target = foe;
      else foe.bar = 0;
      S.cur = { side: mine ? 'you' : foe, move: ev.move, foe };
      ev.foe = foe; run(ev);
    },
    partner(foe, move, incoming = false) {
      const name = S.coop.name;
      S.cur = { side: incoming ? foe : 'ally', move };
      banner(incoming ? foeName(foe) + ' → ' + name : name, incoming ? 'them' : 'you', nm(MOVES[move]));
      for (const f of S.foes) {
        const r = S.duel.foes[f.k], n = f.shown - r.pac;
        if (n <= 0) continue;
        const p = chest(f);
        pop(p.x, p.y + 0.55, p.z, '−' + n, name, 'mine'); burst(p, false); plateHit(f); play(move === 'tappina' ? 'sf-tappina' : move === 'tubbiciantu' ? 'sf-tube' : 'sf-hit', 0.85);
        if (!S.coop.guest) pubBlow(f, { move });
        if (r.down && !f.done && (!S.duel.over || f !== foe)) knockDown(f, false);
        f.shown = r.pac;
      }
      paintBars(); paintPanel();
      later(0.85, () => done({ partner: true, foe }));
    }
  });
  // lending a hand (src/sciarra/watch.js): my slap on a foe of somebody else's ring goes to that player's game; theirs on mine comes in here
  let helpSend = null, helpAt = 0;
  function helpSlap(x, z, fx, fz) {
    const t = watch.strike(x, z, fx, fz); if (!t) return null;
    const now = performance.now(); if (helpSend && now - helpAt > 700) { helpAt = now; helpSend(t.h, t.k); }   // (the relay lets two messages a second through)
    return { x: t.x, y: t.y, z: t.z };
  }
  const HELP_DMG = 4, HELP_GAP_S = 0.6;   // a little less than a Buaffa; the last point of a foe is the fighter's to take, so a helper never ends a fight in the middle of a move
  function helpIn(name, k) {
    if (!S || S.pvp || S.coop || S.phase !== 'fight' || S.duel.over || S.t - (S.helpT ?? -9) < HELP_GAP_S) return false;
    const foe = S.foes.find(f => f.k === k && f.inPlace && !S.duel.foes[k]?.down); if (!foe) return false;
    const r = S.duel.foes[k], n = Math.max(0, Math.min(HELP_DMG, r.pac - 1)), p = chest(foe); S.helpT = S.t;
    r.pac -= n; foe.shown = r.pac;
    pop(p.x, p.y + 0.55, p.z, `−${n}`, name, 'mine'); burst(p, false); play('sf-hit', 0.85); plateHit(foe); paintBars(); cheer(0.4, false);
    if (!S.cur) { const o = foe.a; o.f = Math.max(-0.9, o.f - 0.3); tw(o, 'f', 0, 0.45); }
    pubTurn ^= 1; pubE = blowCode(pubTurn, true, k, 1); pubLeft = leftOf(r.pac, r.max);
    if (!S.helped) { S.helped = true; banner(T(`${name} ti runa na manu!`, `${name} lends a hand!`), 'you'); later(1.6, () => { if (S && !S.duel.over && S.phase === 'fight') join(); }); }   // DRAFT line; and the other side calls a cousin, to keep it even
    return true;
  }
  function ko(winner, ev) {
    if (winner === 'them' && S.duel.you.pac <= 0) game.spisa?.knockout();
    if (S.coop) {
      if (winner === 'you') S.coop.ended = true;
      else if (S.coop.guest) coop.end();
      else coop.lost();
    }
    if (S.pvp && winner === 'them') pvpSend([PVP.KO, 0]);
    S.phase = 'ko'; root.classList.remove('sf-fight'); paintPanel(); paintAtb();
    for (const f of S.foes) f.el.int.hidden = true;
    slowmo(0.9, 0.3);
    bigBanner('KO!'); play('sf-ko', 1); play('sf-cheer', 1); flash(); S.trauma = 0.6; S.punch = 0.4;
    cheer(1);
    if (winner === 'you') {
      const foe = ev?.foe || S.foes.filter(f => !f.done).pop() || S.foes[0], land = foe.done ? { x: foe.c.x, z: foe.c.z } : knockDown(foe, true);
      S.koAt = land; setShot('ko', foe);
      later(1.0, () => { if (!S) return; hop(S.youA, 0.5, 0.45); cheer(1); });
      later(1.6, () => { if (!S) return; hop(S.youA, 0.5, 0.45); });
      later(2.4, () => { if (!S) return; setShot('end'); const t = TYPES[S.type]; shout(land.x, floorY(land.x, land.z) + 0.9, land.z, T(t.lost[0], t.lost[1])); });
    } else {
      const lo = S.youA, land = (() => { const keep = lo.f; lo.f = -2.1; const p = posOf('you'); lo.f = keep; return p; })();
      S.koAt = land; setShot('ko', 'you');
      gesture(lo, 'air', .72);
      tw(lo, 'f', -2.1, 0.7, k => k * (2 - k)); hop(lo, 1.0, 0.7); tw(lo, 'roll', Math.PI * 2 + Math.PI / 2, 0.7, k => k);
      later(0.72, () => {
        if (!S) return; gesture(lo, 'down', 0); lo.roll = Math.PI / 2; dust(land.x, land.z, 8); play('sf-land', 1); hop(lo, 0.15, 0.25);
        koStars(land, -37 * LPC_PX, 2.28, car, lo.body);  // falls left, gets back up at finish()
      });
      for (const f of liveFoes()) later(1.0 + Math.random() * 0.4, () => S && hop(f.a, 0.5, 0.45));
      later(1.6, () => { if (!S) return; const t = TYPES[S.type], f = liveFoes()[0]; if (f) { const c = chest(f); shout(c.x, c.y + 0.9, c.z, T(t.won[0], t.won[1])); } });
      later(2.4, () => S && setShot('end'));
    }
    later(3.0, finish);
  }
  function runAway() {
    coop.end();
    if (S.pvp) pvpSend([PVP.KO, 1]);
    S.phase = 'ko'; root.classList.remove('sf-fight'); paintPanel(); paintAtb();
    play('sf-boo', 1); setShot('end');
    const f = liveFoes()[0]; if (f?.c) shout(f.c.x, f.c.y + 1.9, f.c.z, T('Scappa, scappa!', 'Off you run!'));
    S.youA.run = 1; tw(S.youA, 'f', -6, 1.4, k => k);
    later(1.5, () => { if (S) { S.youA.run = 0; finish(); } });
  }
  // the end card: no rematch (the owner: the beaten stay down); just carry on
  function finish() {
    if (!S) return;
    const d = S.duel, won = d.over === 'you', fled = d.over === 'fled', n = d.foes.filter(f => f.down).length;
    if (S.pvp) return finishPvp(won, fled);
    if (won) addWin(n, d.district.level);
    const pay = winPay(n, d.district.level), bonus = pay - winPay(n);
    // THE FERMO (the owner, 11 Dec 2026): a Sciarra lost in the street costs money, by the quarter's level (src/player/vehicle-events.js answers with what was taken; nothing in
    // a quiet quarter or with empty pockets). Running off costs a quarter of it. One that began as a fermo and was won counts for the goals ('pd-fermo-won', src/progress/goals.js).
    // Running off (Scappuatta) costs a little: FLEE_SHARE of what losing would have (the owner, 11 Dec 2026: "with scappuatta you should lose some little money"; it cost nothing, so a fermo going badly was always left with a full wallet)
    const lost = !won && !fled, fermo = { level: 1, lost: 0, share: fled ? FLEE_SHARE : 1 };
    if ((lost || fled) && S.street) dispatchEvent(new CustomEvent('pd-fermo-lost', { detail: fermo }));
    if (won && S.fermo) dispatchEvent(new CustomEvent('pd-fermo-won', { detail: { n } }));
    const robbed = lost && S.street && fermo.level > 1;
    S.phase = 'end'; paintPanel();
    const el = document.createElement('div'); el.className = 'sf-end';
    el.innerHTML = `<h2>${esc(won ? T('Vincisti!', 'You won!') : fled ? T('Scappasti', 'You ran') : robbed ? T('Ti fìciru u Fiaimmu!', 'Ti fìciru u Fiaimmu!') :   /* the owner's words and spelling, 11 Dec 2026 */ T('Persi', 'You lost'))}</h2>
      <p>${esc(won ? (n > 1 ? T(`${n} KO. A strata è tò.`, `${n} KOs. The street is yours.`) : T('KO. Arresta ḍḍà nterra.', 'KO. He stays down there.')) : fled ? T('A prossima vuata.', 'Next time.') : robbed ? (fermo.lost > 0 ? T('Ti futtieru i pìcciuli.', 'They took your money.') : T('Ti iju bona: eri sienza pìcciuli.', 'Lucky you were broke.')) : T('Ti finìu a panza.', 'You ran out of HP.'))}</p>
      ${lost && d.you.pac <= 0 ? '<p>'+T('Mezza vita. Mancia quarchi cosa dâ Sacchiatta.', 'Half health. Eat something from your Sacchiatta.')+'</p>' : ''}
      ${won ? `<p class="sf-new">+€${pay}${bonus ? ' · ' + T('Bonus avvirsariu', 'Opponent bonus') + ' €' + bonus + ' ' + T('cuntatu', 'included') : ''}<br>${T('Risposti', 'Counters')} ${S.counters || 0} · ${T('Vittori', 'Wins')} ${wins()} · ${T('Livellu', 'Level')} ${d.you.perks.lv.toFixed(1)}</p>` : (robbed || fled) && fermo.lost > 0 ? `<p class="sf-new sf-robbed">−€${fermo.lost}</p>` : ''}
      <div><button type="button" data-do="out">${esc(T('Cuntinua', 'Carry on'))}</button></div>`;
    root.appendChild(el); S.endEl = el; S.endFocus = 0; paintEnd();
    el.querySelector('[data-do=out]').addEventListener('click', close);
  }
  // against another player: no money (no farming), a win or a loss on the record (src/sciarra/mossi.js pvpRecord, on the challenge card)
  function finishPvp(won, fled) {
    const draw = !!S.pvpDraw && !won && !fled, r = draw ? pvpRecord() : pvpAdd(won), who = S.pvp.name, why = S.pvpWhy;
    S.phase = 'end'; paintPanel();
    const el = document.createElement('div'); el.className = 'sf-end';   // (the two lines of a draw: the owner's OK, 12 Dec 2026)
    el.innerHTML = `<h2>${esc(draw ? T('Pari', 'A draw') : won ? T('Vincisti!', 'You won!') : fled ? T('Scappasti', 'You ran') : T('Persi', 'You lost'))}</h2>
      <p>${esc(draw ? T(`Nterra tutti dui: un cunta ppì nuḍḍu.`, `Both down: it counts for nobody.`) : won ? (why === 1 ? T(`${who} scappò.`, `${who} ran off.`) : why === 2 ? T(`${who} si nni iù.`, `${who} left.`) : T(`${who} arresta ḍḍà nterra.`, `${who} stays down there.`)) : fled ? T('A prossima vuata.', 'Next time.') : T(`${who} ti vincìu.`, `${who} beat you.`))}</p>
      <p class="sf-new">${T('Risposti', 'Counters')} ${S.counters || 0} · PvP · <b>${r.w}–${r.l}</b></p>
      <div><button type="button" data-do="out">${esc(T('Cuntinua', 'Carry on'))}</button></div>`;
    root.appendChild(el); S.endEl = el; S.endFocus = 0; paintEnd();
    el.querySelector('[data-do=out]').addEventListener('click', close);
  }
  // ---------------------------------------------------------------- PvP: the other player's side of the fight comes over the network (src/online/sciarra-net.js)
  function pvpSend(bytes) { try { S?.pvp?.send(Uint8Array.from(bytes)); } catch (e) { /* the link is gone: their side times out */ } }
  function pvpHit(ev) {   // my charged hit: what each blow takes off, worked out here; they judge their parry and answer with what it really took
    const seq = S.pvpSeq = (S.pvpSeq + 1) & 255, h = ev.hits.map(u8);
    S.pvpSent[seq] = { total: ev.total, hits: ev.hits.slice(), at: performance.now() };
    pvpSend([PVP.HIT, seq, POOL.indexOf(ev.move), h[0] || 0, h[1] || 0, h[2] || 0, u8(ev.push || 0)]);
  }
  function creditBreath(n) {
    if (S.pvpAt!==null) S.pvpBud=Math.min(SCIATU_MAX,S.pvpBud+n);
  }
  // A message of the fight from the other player.
  function pvpIn(b) {
    if (earlyPackets && b?.length && b.length<=7 && earlyPackets.length<8) {
      earlyPackets.push(b.slice());
      return true;
    }
    if (!S?.pvp || !b || !b.length) return false;
    const foe = S.foes[0], r = S.duel.foes[0]; if (!foe || !r) return false;
    const remote=S.pvpFood;
    if (b[0] === PVP.FOOD && b.length===5 && S.pvp.items && !S.duel.over) {
      if (!S.pvpPacSeen) return pvpVoid('food');
      if (b[1]===255 && !remote && !b[2]) {
        S.pvpFood=remoteMeal(r.max,b[3],b[4]);
        return !!S.pvpFood || pvpVoid('food');
      }
      const used=remote && replayItem(remote,b,S.pvpPac);
      if (!used) return pvpVoid('food');
      creditBreath(used.breath);
      S.pvpPac=b[3];
      foe.shown=r.pac=pvpSeen(b[3]);
      if (used.weak) S.duel.you.weak=Math.max(S.duel.you.weak,used.weak);
      if (used.cost) foe.bar=1-used.cost;
      const c=chest(foe);
      pop(c.x,c.y+.75,c.z,ITEMS[used.id].name, 'Sacchiatta '+b[2]+'/'+FIGHT_ITEM_LIMIT,'meal');
      paintPanel(); paintBars(); paintAtb();
      return true; // the sixth glass also sends the normal KO packet
    }
    if (b[0] === PVP.HIT && b.length === 7) {
      const move = POOL[b[2]]; if (!move || S.duel.over) return false;
      const mv = MOVES[move], n = mv.hits || 1, hits = [b[3], b[4], b[5]].slice(0, n), now = performance.now() / 1000;
      // the limits (the owner, 11 Dec 2026): no blow bigger than the move does at top Forza fully charged, no push the move does not have, no move that hits nobody,
      // and no more breath spent than their bar can have given (their Velocitudini, sent with the challenge; PVP_SLACK_S for the network). Breath saved up may go in a burst
      // (the simple fight, 11 Dec 2026), so it is a budget and not a wait between moves: it starts full (a blessed player does), every bar of theirs adds what the best Ciatu
      // gets, a move takes its cost (at least 1, less what it gives back), and going under by more than the slack ends the fight as not valid
      if (mv.target === 'self' || hits.some((h, i) => h > maxBlow(move, PVP_TOP_DMG * drinkPower(remote?.you.food), i === n - 1)) || b[6] > (mv.push || 0)) return pvpVoid('hit');
      S.pvpBud = S.pvpAt == null ? SCIATU_MAX : Math.min(SCIATU_MAX, S.pvpBud + (now - S.pvpAt) / r.atb * PVP_TOP_FILL * (remote?.you.food.coffee ? COFFEE_RATE : 1)); S.pvpAt = now;
      S.pvpBud -= Math.max(1, mv.cost) - (mv.refill || 0);
      if (S.pvpBud < -(PVP_SLACK_S / r.atb * PVP_TOP_FILL + 0.5)) return pvpVoid('fast');
      if (remote) {
        const hp=replayTurn(remote,S.pvpPac,true);
        creditBreath(remote.you.sciatu);
        if (hp!==S.pvpPac) {
          S.pvpPac=hp;
          foe.shown=r.pac=pvpSeen(hp);
          paintBars();
        }
      }
      S.queue.push({ side: foe, remote: { seq: b[1], move, hits, push: b[6] } });
      return true;
    }
    if (b[0] === PVP.OUCH && b.length === 4) {
      const sent = S.pvpSent[b[1]]; delete S.pvpSent[b[1]]; if (sent) S.pvpHeard = performance.now();
      // what my hit took: never less than the best block leaves, and their Panza goes down by it
      if (!sent) return false;
      if (b[2] < minTaken(shieldHits(sent.hits,remote?.you.food)) || b[3] > Math.max(0, S.pvpPac - b[2])) return pvpVoid('ouch');   // (S.pvpPac: the Panza they last told, where this game's own count runs ahead of their block)
      S.pvpPac = b[3]; r.pac = b[3] <= 0 ? 0 : pvpSeen(b[3]); foe.shown = Math.min(foe.shown ?? r.pac, Math.max(r.pac, 0)); if (foe.shown < r.pac) foe.shown = r.pac;
      if (sent !== undefined && b[2] < sent.total && foe.c) { const c = chest(foe); pop(c.x, c.y + 0.9, c.z, T('Paratu!', 'Blocked!'), `−${b[2]}`, 'tap paratu'); }
      paintBars();
      if (r.pac <= 0) { S.pvpWhy = 0; return pvpWon(); }   // down: no waiting for their KO
      return true;
    }
    if (b[0] === PVP.PAC && b.length === 3) {
      // At the start allow the meal bonus only if negotiated. Later allow a single Reddibull and confirmed timed regeneration.
      const before=remote ? replayTurn(remote,S.pvpPac,false) : S.pvpPac;
      if (remote) creditBreath(remote.you.sciatu);
      if (b[2] > PVP_PAC_MAX + (S.pvp.items ? MEAL_MAX : 0) || b[1] > b[2] || (S.pvpPacSeen && (b[2] !== r.max || b[1] > before + PVP_HEAL_MAX))) return pvpVoid('pac');
      if (S.pvpPacSeen && b[1] > before) {
        if (r.healUsed) return pvpVoid('pac');
        r.healUsed = true;
      }
      S.pvpPacSeen = true; S.pvpPac = b[1]; r.max = Math.max(1, b[2]); r.pac = pvpSeen(Math.max(1, b[1])); foe.shown = r.pac; paintBars(); return true;
    }
    if (b[0] === PVP.KO && b.length === 2) {
      // both down: their last hit was already on its way when mine landed, so each game has its own player on the ground when the other's KO comes. Each used to count a loss
      // and nobody a win (two real games, 12 Dec 2026); it is a draw, on nobody's record
      if (b[1] === 0 && S.duel.over === 'them') { if (!S.pvpDraw) { S.pvpDraw = true; if (S.phase === 'end' && S.endEl) { pvpAdd(false, -1); S.endEl.remove(); S.endEl = null; finishPvp(false, false); } } return true; }
      if (b[1] === 3) return pvpLost();   // they stayed while I was away (src/online/sciarra-net.js): theirs
      if (S.duel.over) return true;   // already over here (their KO for a fight I won because they were away)
      S.pvpWhy = b[1]; return pvpWon();
    }
    return false;
  }
  // the rival's Panza on my screen: what they last told, less my hits their game has not played yet (it told that number before them: the bar jumped back up to it and down again)
  function pvpSeen(told) { let n = Math.min(S.duel.foes[0].max, told); for (const k in S.pvpSent) n -= S.pvpSent[k].total; return Math.max(1, n); }
  function pvpWon() {
    if (!S?.pvp || !rivalDown(S.duel)) return false;
    paintBars();
    if (!S.cur && S.phase === 'fight') ko('you', null);   // mid-move: done() ends it
    return true;
  }
  // the other player left the game or went out of reach: it counts as a win, they run
  function pvpGone() { if (!S?.pvp) return false; S.pvpWhy = 2; if (S.phase === 'intro') { S.duel.over = 'you'; close(); return true; } return pvpWon(); }
  // I was away in the middle: the game paused, the page in the background, the connection gone. The one who stayed has the win (pvpGone on their side), so it is a loss here.
  // It was "not valid" for the one who stayed, 15 s later, and a win for the one who paused (three real games, 12 Dec 2026): a pause was a way out of a fight going badly
  function pvpLost() {
    if (!S?.pvp || S.duel.over) return false;
    S.duel.over = 'them'; S.queue.length = 0;
    if (S.phase === 'intro') { close(); return true; }
    if (!S.cur && S.phase === 'fight') ko('them', null);   // mid-move: done() ends it
    return true;
  }
  // the other game sent something no honest game can (pvpIn): the fight stops here and counts for nobody's record (the owner, 11 Dec 2026). Their side is told I left
  function pvpVoid(why) {
    if (!S?.pvp || S.duel.over) return false;
    console.warn('[sciarra] fight void:', why);
    stopTube(); pvpSend([PVP.KO, 2]); S.duel.over = 'void'; S.queue.length = 0; timers.length = 0; tweens.length = 0; S.cur = null; S.tele = null; setShot('end');
    S.phase = 'end'; root.classList.remove('sf-fight'); paintPanel(); paintAtb(); for (const f of S.foes) f.el.int.hidden = true;
    const el = document.createElement('div'); el.className = 'sf-end';   // DRAFT lines (Cademia Siciliana check)
    el.innerHTML = `<h2>${esc(T('Sciarra annullata', 'Fight void'))}</h2>
      <p>${esc(T(`Cosi strani râ banna ri ${S.pvp.name}: un cunta ppì nuḍḍu.`, `Something was off on ${S.pvp.name}'s side: it counts for nobody.`))}</p>
      <div><button type="button" data-do="out">${esc(T('Cuntinua', 'Carry on'))}</button></div>`;
    root.appendChild(el); S.endEl = el; S.endFocus = 0; paintEnd();
    el.querySelector('[data-do=out]').addEventListener('click', close);
    return true;
  }
  function paintEnd() { if (!S?.endEl) return; [...S.endEl.querySelectorAll('button')].forEach(b => b.classList.toggle('focus', S.padSeen)); }

  // ---------------------------------------------------------------- the Sciarra in the street: whoever you made angry comes after you
  // A landed reply to the player's slap starts the fight. A bump or an unprovoked
  // street stop still allows 1–3 hits. Slap a pursuer and the ring opens at once.
  // The street's heat and nearby mates determine numbers. Outrun them, step out of the
  // way of every swing for CHASE_S seconds or get in the vehicle and they give up. Never in the Albero Falcone's quiet circle, never within COOL_S of the last fight (the
  // time the camera takes to come back: it was 25 seconds, and with the street round the ring emptied a second Sciarra was very hard to start, the owner, 11 Dec 2026).
  const HEAT_S = 120, COOL_S = 5, SEARCH_R = 110, BACK_D = 1.15, CHASE_V = 6.5, CHASE_S = 14, CHASE_FAR = 24, SWING_GAP = 0.9, STUN_S = 0.55;
  const slaps = []; let lastEnd = -1e9, pending = false, G = null, stun = 0, kx = 0, kz = 0;   // G: the one after you { id, c, v, phase: 'chase'|'swing'|'go', t, need, hits, wait }
  const heat = () => { const now = performance.now() / 1000; while (slaps.length && now - slaps[0] > HEAT_S) slaps.shift(); return slaps.length; };
  const STREET_OFF = /[?&]nosciarra\b/.test(location.search);
  setStreetHeat(heat);
  const stim0 = pedestrians.stimulus?.bind(pedestrians);
  if (stim0) pedestrians.stimulus = (kind, x, z, ...rest) => {
    const out = stim0(kind, x, z, ...rest);
    if (kind === 'slap' && car.onFoot && Math.hypot(x - car.x, z - car.z) < 4) slaps.push(performance.now() / 1000);   // the heat only: who answers is rolled by the quarter's temper once the one slapped is back on their feet (src/streetlife/pedestrians.js afterSlap)
    return out;
  };
  // a job asks for a Sciarra now (src/jobs/job-civic.js: the offender slapped): { x, z, variants } -> detail.ok when the ring opens. No chance, no runway: it always starts if a ring fits
  addEventListener('pd-sfida-want', e => {
    const d = e.detail; if (!d || d.ok || S || pending || game.state !== 'play') return;
    if (G) { const g = G; G = null; car.sciarraThreat = 0; pedestrians.remove(g.id); }
    const ring = findRing(car.x, car.z); if (!ring) return;
    d.ok = true; pending = true;
    shout(d.x, floorY(d.x, d.z) + 1.9, d.z, T('Ah sì? E sciarra sia!', 'Oh yeah? A fight it is!'));
    setTimeout(() => { pending = false; if (S || game.state !== 'play') { dispatchEvent(new CustomEvent('pd-sfida-end', { detail: { won: false, failed: true } })); return; } transition(() => { if (!begin('picciottu', { x: ring.x, z: ring.z, a: ring.a, variants: d.variants, street: true, opponent: Math.min(CIVIC_TIER, rollOpponent(dangerAt(ring.x, ring.z))) })) dispatchEvent(new CustomEvent('pd-sfida-end', { detail: { won: false, failed: true } })); }); }, 350);
  });
  addEventListener('pd-grudge', e => {
    const d = e.detail;
    if (d.ok) return;
    // A scripted crowd member already responds via brawl.js if the street
    // roll fails. Route that same reply through the ring when available.
    if (maybeFight(d.x, d.z, d.v, d.mates || 0, !!(d.sure || d.crowd), !!d.retaliation,d)) d.ok = true;
  }, true);
  // the player's slap finds the one daring them before anybody of the crowd (src/jobs/civic-hook.js, read by src/main.js slapContact)
  strikeHooks.push((x, z, fx, fz) => {
    const driver = rage.strike();
    if (driver) return {x:driver.x, y:floorY(driver.x,driver.z)+1.2, z:driver.z};
    if (!G || G.phase === 'go' || !G.c) return null;
    if (Math.hypot(G.c.x - x, G.c.z - z) > 2.4) return null;   // right by you: any slap while they are on you is for them, and it starts there and then
    const at = { x: G.c.x, y: floorY(G.c.x, G.c.z) + 1.2, z: G.c.z }; fight(); return at;
  });
  const canRun = () => !(STREET_OFF || S || pending || G || game.state !== 'play' || !car.onFoot || performance.now() / 1000 - lastEnd < COOL_S || nearAlbero(car.x, car.z, 40));
  // a slap (x, z: where it landed) or a grudge (v: the person, already out of the crowd): maybe somebody takes it up. True when the runway starts
  function maybeFight(x, z, v, mates = 0, sure = false, retaliation = true, person) {   // mates: a pub crowd's own, who join the one slapped at its door (src/streetlife/pedestrians.js); sure: the odds were rolled already
    if (!canRun()) return false;
    if (!sure && Math.random() >= Math.min(0.95, streetOdds(x, z).back + (v != null ? 0.3 : 0))) return false;   // by the quarter's temper (the owner, 11 Dec 2026; it was half the time everywhere, 6 Dec)
    if (v == null && !pedestrians.recruit) return false;
    const self = v != null || Math.random() < 0.5;   // the one slapped, or someone near stepping in for them
    // Claim the chase slot synchronously. The crowd only releases the
    // original after the hand-off succeeds.
    function claim() {
      let p = v != null ? person || { v, x, z } : (pedestrians.recruit(x, z, self ? 3 : 9, 1, self ? null : (px, pz) => Math.hypot(px - x, pz - z) < 0.9) || [])[0];
      if (!p) return;
      const id = pedestrians.spawnScripted(p.v, p.x, p.z); if (id < 0) return;
      carryLook(pedestrians.puppet(id),p);
      G = chaser(id, p.v, { self, mates, retaliation });
      shout(p.x, floorY(p.x, p.z) + 1.9, p.z, self ? T('Ma chi fai?!', 'What are you doing?!') : T('Oi! Lassalu stari!', 'Oi! Leave him alone!'));
      comeUp();
      return true;
    }
    if (v!=null) return claim();
    pending=true;
    setTimeout(()=>{pending=false;if(canRun())claim();},1100);
    return true;
  }
  function carryLook(actor,person) {
    if (person?.appearanceId==null) return;
    actor.appearanceId=person.appearanceId;
    if(person.size) actor.size=person.size;
  }
  const chaser = (id, v, more) => Object.assign({ id, tier: rollOpponent(dangerAt(car.x, car.z)), c: pedestrians.puppet(id), v, phase: 'chase', t: 0, need: more.retaliation ? 1 : 1 + ((Math.random() * 3) | 0), hits: 0, wait: 0 }, more);
  function comeUp() {
    car.sciarraThreat = G.tier;
    const c = G.c, dx = c.x - car.x, dz = c.z - car.z, d = Math.hypot(dx, dz) || 1;
    pedestrians.walkTo(G.id, car.x + dx / d * BACK_D, car.z + dz / d * BACK_D, runSpeed(c.appearanceId??G.id,CHASE_V));
  }
  // in reach: they swing. It lands unless the player has stepped out of reach by then; a slap that lands knocks the player a step back, and the last one they had in mind starts the Sciarra
  function slapBack() {
    const g = G; g.phase = 'swing'; pedestrians.face(g.id, car.x, car.z); pedestrians.walkTo(g.id, g.c.x, g.c.z, CHASE_V);
    if(g.driverWho!=null)rage.swing();
    g.swingTime = 0; g.c.fight = {pose:'slap',phase:0};
    theirHand.start(() => {
      if (G !== g) return null;
      const dx = car.x - g.c.x, dz = car.z - g.c.z, d = Math.hypot(dx, dz) || 1;
      if (d > BACK_D + 0.9 || !car.onFoot) return null;   // you got out of the way
      g.hits++; g.t = 0;
      play('slap', 1); shake?.(0.45); play('sf-hit', 0.6);
      stun = STUN_S; kx = dx / d * 4.5; kz = dz / d * 4.5;
      car.th = Math.atan2(-dx, -dz);   // the player turns to face whoever slapped them
      return { x: car.x, y: floorY(car.x, car.z) + 1.45, z: car.z };
    });
  }
  function letGo() {
    const g = G; G = null; car.sciarraThreat = 0; if (!g) return;
    theirHand.cancel(); g.c.fight = null;
    const ax = g.c.x - car.x, az = g.c.z - car.z, d = Math.hypot(ax, az) || 1;
    pedestrians.walkTo(g.id, g.c.x + ax / d * 25, g.c.z + az / d * 25, 1.4, () => pedestrians.remove(g.id)); setTimeout(() => pedestrians.remove(g.id), 20000);
  }
  // their last slap landed, or the player's on them: the Sciarra starts, with the one who came after you and, the hotter the street, more of the people round
  function fight() {
    const g = G; G = null; car.sciarraThreat = 0; if (!g) return;
    theirHand.cancel(); g.c.fight = null;
    const ring = findRing(car.x, car.z); if (!ring) { shout(g.c.x, floorY(g.c.x, g.c.z) + 1.9, g.c.z, T('Ahi!', 'Ow!')); G = g; g.phase = 'go'; letGo(); return; }
    const h = heat(), want = Math.max(1, Math.min(MAX_FOES, Math.max(1 + Math.floor(h / 3), 1 + (g.mates || 0), g.fermo || 0))), gx = g.c.x, gz = g.c.z;
    pending = true;
    shout(gx, floorY(gx, gz) + 1.9, gz, want > 1 ? T('Picciuatti, tutti supra a iḍḍu!', 'Lads, get him!') : T('Ah sì? E sciarra sia!', 'Oh yeah? A fight it is!'));
    setTimeout(() => {
      if (S || game.state !== 'play') { pending = false; pedestrians.remove(g.id); return; }
      if (g.fermo) transWord = T('Ti fìciru u Fiaimmu!', 'Ti fìciru u Fiaimmu!');   // the owner's words and spelling, 11 Dec 2026
      transition(() => {   // the people round are taken out of the crowd as the slashes cover the screen, and come back as the foes in the ring
        pending = false;
        pedestrians.remove(g.id);
        if (S || game.state !== 'play') return;
        const got = want > 1 ? pedestrians.recruit?.(gx, gz, g.fermo ? 30 : 14, want - 1, null, !!g.fermo) || [] : [];
        const vs = [g.v].concat(got.map(p => p.v)); while (g.fermo && vs.length < want) vs.push(null);   // the fermo comes in its numbers: whoever the street did not give comes from round the corner
        begin('picciottu', { x: ring.x, z: ring.z, a: ring.a, variants: vs, people:[g.c,...got], opponent: g.tier, street: true, tight: !!ring.tight, fermo: !!g.fermo });
      });
    }, 350);
  }
  // THE FERMO (the owner, 11 Dec 2026: "it really happens in the worst neighbourhoods if you walk alone"). On foot in a quarter of level 3 or more, every so often (STREET.accost,
  // sooner by night) someone tough of the street comes after the player shouting, like anyone made angry (1 to 3 slaps, then the Sciarra), with as many as the quarter sends (STREET.gang). Get back in
  // the vehicle or outrun them before they reach you and it comes to nothing. Never during a mission, a Sciarra or its runway, in the first FERMO_GRACE seconds on foot, within
  // FERMO_COOL of the last fight, or where nobody is about. Lose that Sciarra (or any in the street) and they take your money: finish().
  const FERMO_GRACE = 20, FERMO_COOL = 60, FERMO_SAY = [['Chi talìi?!', 'What are you looking at?!'], ['Oh! Cu sì tu?', 'Oi! Who are you?'], ['Unni vai, bieḍḍu?', 'Where are you off to, pretty boy?']];   // DRAFTS for the owner
  let footT = 0, evBusy = false;
  addEventListener('pd-event-busy', e => { evBusy = !!e.detail; });
  const rage = createRoadRage({
    traffic, car, peds:pedestrians, solid, driverClear, stolenId, pullOver,
    inChallenge:()=>!!(G || pending || S),
    available:() => !STREET_OFF && !S && !pending && !G && !evBusy && !car.flightLocked &&
      game.state === 'play' && performance.now()/1000-lastEnd >= COOL_S && !nearAlbero(car.x,car.z,40),
    say:(a,it,en) => shout(a.x, floorY(a.x,a.z)+1.9, a.z, T(it,en)),
    challenge(id,variant,hit) {
      if (!canRun() || evBusy) return false;
      G = chaser(id, variant, {self:true, mates:0, retaliation:true,driverWho:pedestrians.puppet(id).appearanceId});
      if (hit) fight(); else comeUp();
      return true;
    }
  });
  addEventListener('pd-horn',rage.horn);
  if (DEBUG) window.pdDriverEncounter = rage.inspect;
  function updateFermo(dt) {
    if (!car.onFoot) { footT = 0; return; }
    footT += dt;
    if (footT < FERMO_GRACE || evBusy || !canRun() || performance.now() / 1000 - lastEnd < FERMO_COOL) return;
    const o = streetOdds(car.x, car.z);
    if (!o.accost || Math.random() >= dt / o.accost) return;
    const p = (pedestrians.recruit?.(car.x, car.z, 22, 1, (px, pz) => Math.hypot(px - car.x, pz - car.z) < 5, true) || [])[0];   // from a few steps off, so that they are seen coming
    if (!p) return;
    const id = pedestrians.spawnScripted(p.v, p.x, p.z); if (id < 0) return;
    carryLook(pedestrians.puppet(id),p);
    G = chaser(id, p.v, { self: true, mates: 0 });
    G.fermo = streetOdds(p.x, p.z, G.tier).gang;
    const l = FERMO_SAY[(Math.random() * FERMO_SAY.length) | 0];
    shout(p.x, floorY(p.x, p.z) + 1.9, p.z, T(l[0], l[1])); play('sf-boo', 0.5);
    comeUp();
  }
  if (DEBUG) window.pdFermo = () => { footT = 1e3; lastEnd = -1e9; const o = streetOdds(car.x, car.z); return { odds: o, G: G && { phase: G.phase, fermo: G.fermo } }; };   // test hook: no grace, no cooldown
  function updateRunway(dt) {
    if (stun > 0) stun -= dt;
    if (!G) return;
    const g = G; g.t += dt; if (!g.c) return letGo();
    const d = Math.hypot(g.c.x - car.x, g.c.z - car.z);
    if (!car.onFoot) return letGo();
    if (g.phase === 'go') return;
    theirHand.update(dt, g.c.x, g.c.y, g.c.z, Math.atan2(car.x - g.c.x, car.z - g.c.z));
    if (g.phase === 'swing') {
      pedestrians.face(g.id, car.x, car.z);
      g.swingTime += dt;
      const phase = theirHand.progress();
      if (phase >= 0) g.c.fight.phase = phase;
      else g.c.fight = null;
      // Contact is decided by the hand, never a wall-clock timer. Let the
      // hand and impact star finish, even on a slow or paused device.
      if (theirHand.busy()) return;
      if (g.hits >= g.need) return fight();
      if (g.swingTime >= .65) { g.phase = 'chase'; g.wait = SWING_GAP; }
      return;
    }
    if (g.t > CHASE_S || d > CHASE_FAR) { shout(g.c.x, floorY(g.c.x, g.c.z) + 1.9, g.c.z, T('Accussì mi piaci.', 'That\'s what I thought.')); return letGo(); }
    if (g.wait > 0) g.wait -= dt;
    if (d < BACK_D + 0.35) { if (g.wait <= 0) slapBack(); else pedestrians.face(g.id, car.x, car.z); }
    else comeUp();
  }
  // the nearest open area for a ring: a centre whose whole circle (RING_R + room for the crowd) is walkable ground on the same level, nearer is better, carriageway or grass
  // (walkAt class 2) costs a little more than paving, never in the Albero Falcone's quiet circle. Returns { x, z, a } (a: the fight's axis, across the way the player came) or null
  function findRing(px, pz) {
    const R = RING_R + 1.2, probe = []; for (const r of [0, 2, 3.6, R]) for (let k = 0, n = r ? Math.round(r * 2.2) : 1; k < n; k++) probe.push([Math.cos(k / n * 6.283) * r, Math.sin(k / n * 6.283) * r]);
    let best = null; const lapa = parked?.();
    for (let r = 0; r <= SEARCH_R; r += 2) {
      for (let k = 0, n = r ? Math.round(r * 1.6) : 1; k < n; k++) {
        const x = px + Math.cos(k / n * 6.283) * r, z = pz + Math.sin(k / n * 6.283) * r;
        if (nearAlbero(x, z, 25 + R)) continue;
        if (lapa && Math.hypot(x - lapa.x, z - lapa.z) < R + 2.6) continue;   // never round the vehicle the player just got out of
        const y0 = floorY(x, z); let road = 0, ok = true;
        for (const [dx, dz] of probe) { const w = pedestrians.walkAt(x + dx, z + dz); if (!w || Math.abs(floorY(x + dx, z + dz) - y0) > 0.45) { ok = false; break; } if (w === 2) road++; }
        if (!ok || fixed?.(x, z, RING_R + 0.4)) continue;   // nothing that stays put (a tree, a pole, a kiosk) inside the circle
        const cost = r + road / probe.length * 12;
        if (!best || cost < best.cost) best = { x, z, cost, a: Math.atan2(x - px, z - pz) + Math.PI / 2 };
      }
      if (best && best.cost <= r) break;   // nothing further out can beat it
    }
    if (!best) best = squeezeRing(px, pz, probe);
    if (DEBUG && best) console.log('[sfida] ring at', best.x.toFixed(1), best.z.toFixed(1), 'cost', best.cost.toFixed(1), best.tight ? 'tight' : '');
    return best;
  }
  // the old town's lanes and most pub doors have no room for the whole circle (9 of the 12 pubs, 6 Dec 2026): then the ring goes in the street itself, its axis along the lane,
  // where both fighters' marks and the line between them stand on walkable ground and as much of the circle as can be is open (the chalk runs up the walls, as in a real alley)
  function squeezeRing(px, pz, probe) {
    let best = null; const lapa = parked?.(), REACH = MARK + 1.6;
    for (let r = 0; r <= 24; r += 1.5) {
      for (let k = 0, n = r ? Math.round(r * 2) : 1; k < n; k++) {
        const x = px + Math.cos(k / n * 6.283) * r, z = pz + Math.sin(k / n * 6.283) * r;
        if (nearAlbero(x, z, 30) || !pedestrians.walkAt(x, z)) continue;
        if (lapa && Math.hypot(x - lapa.x, z - lapa.z) < MARK + 2.6) continue;
        const y0 = floorY(x, z), okAt = (qx, qz) => pedestrians.walkAt(qx, qz) && Math.abs(floorY(qx, qz) - y0) <= 0.45;
        let open = 0; for (const [dx, dz] of probe) if (okAt(x + dx, z + dz)) open++;
        const frac = open / probe.length; if (frac < 0.4) continue;
        let axis = null, axisRoom = -1;
        for (let j = 0; j < 8; j++) {   // the fight's axis: the way with room for both marks and a step behind them
          const a = j / 8 * Math.PI, ux = Math.sin(a), uz = Math.cos(a); let room = 0, ok = true;
          for (let t = 0.5; t <= REACH; t += 0.5) { if (!okAt(x + ux * t, z + uz * t) || !okAt(x - ux * t, z - uz * t)) { ok = false; break; } }
          if (!ok || fixed?.(x + ux * MARK, z + uz * MARK, 0.6) || fixed?.(x - ux * MARK, z - uz * MARK, 0.6)) continue;   // no pole or tree on a fighter's mark
          for (const s of [-1.2, 1.2]) for (const t of [0, MARK]) if (okAt(x + uz * s + ux * t, z - ux * s + uz * t)) room++;
          if (room > axisRoom) { axisRoom = room; axis = a; }
        }
        if (axis === null) continue;
        const cost = r + (1 - frac) * 20 - axisRoom;
        if (!best || cost < best.cost) best = { x, z, cost, a: axis, tight: true };
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- input: keys and the pad (the touch screen uses the buttons themselves)
  addEventListener('keydown', e => {
    if (!S || game.state !== 'play' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (S.pantry?.open() || (S.pantry && ['Digit5','Numpad5'].includes(e.code))) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.isTrusted) return;
      if (e.code.startsWith('Arrow')) S.pantry.step(/Left|Up/.test(e.code) ? -1 : 1);
      else if (!e.repeat && /^(Enter|Space|NumpadEnter)$/.test(e.code)) S.pantry.confirm();
      else if (!e.repeat && /^(Escape|Digit5|Numpad5)$/.test(e.code)) S.pantry.toggle();
      return;
    }
    if (S.infoEl && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeInfo(); return; }
    if (!/^(Escape|KeyP|Tab|F\d+)$/.test(e.code)) e.stopImmediatePropagation();
    if (!e.isTrusted) return;   // the keys src/ui/gamepad.js makes for the pad's buttons: the fight reads the pad itself (pollPad), so A counted twice and LB and RB undid themselves   // nothing else of the street hears the keys (walk, jump, slap, call, the digits' teleports); the pause still does
    if (S.endEl) { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); close(); } return; }
    if (e.code === 'KeyI' && S.phase === 'fight' && !e.repeat) { info(S.focus); return; }
    if (S.infoEl && !e.repeat) { closeInfo(); return; }
    if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.repeat) { cycleTarget(e.code === 'KeyE' ? 1 : -1); return; }
    const n = /^(Digit|Numpad)[1-4]$/.test(e.code) ? Number(e.code.slice(-1)) - 1 : undefined;
    if (n !== undefined && !e.repeat) { e.preventDefault(); choose(n); return; }
    if (e.code === 'KeyR') { S.fleeHeld.key = true; e.preventDefault(); return; }
    const mv = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.code];
    if (mv) { e.preventDefault(); S.padSeen = true; S.focus = (S.focus + mv + 4) % 4; if (S.fanOn) play('sf-move', 1); paintFocus(); return; }
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !e.repeat) { e.preventDefault(); choose(S.focus); }
  }, true);
  addEventListener('keyup', e => { if (!e.isTrusted) return; if (S && e.code === 'KeyR') S.fleeHeld.key = false; });
  addEventListener('blur', () => { if (S) S.fleeHeld.key = S.fleeHeld.pointer = false; });
  function pollPad() {
    const gp = readPad(S.padIndex);
    if (!gp) { if (S.padIndex != null) { S.pad = {}; S.padIndex = null; } S.fleeHeld.pad = false; return; }
    S.padIndex = gp.index;
    const b = i => !!gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4), ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    const now = { a: b(0), bb: b(1), x: b(2), y: b(3), lb: b(4), rb: b(5), l: b(14) || ax < -0.5, r: b(15) || ax > 0.5, u: b(12) || ay < -0.5, d: b(13) || ay > 0.5 };
    const was = S.pad, edge = k => now[k] && !was[k]; S.pad = now;
    if (!S.padSeen && Object.values(now).some(Boolean)) { S.padSeen = true; paintFocus(); S.pantry?.paint(); }
    if (S.endEl) { if (edge('a')) close(); return; }
    if (!now.bb) S.blockFlee = false;
    if (S.pantry && (S.pantry.open() || edge('x'))) {
      S.fleeHeld.pad=false;
      if (now.bb) S.blockFlee=true;
      if (edge('bb')) S.pantry.close();
      else if (edge('x')) S.pantry.toggle();
      else if (edge('a')) S.pantry.confirm();
      else if (edge('l')||edge('u')) S.pantry.step(-1);
      else if (edge('r')||edge('d')) S.pantry.step(1);
      return;
    }
    if (S.infoEl && now.bb) S.blockFlee = true;
    if (edge('y') && S.phase === 'fight') { info(S.focus); return; }
    if (S.infoEl) {
      if (edge('a') || edge('bb')) closeInfo();
      S.fleeHeld.pad = false;
      return;
    }
    S.fleeHeld.pad = now.bb && !S.blockFlee;
    if (edge('lb') || edge('rb')) cycleTarget(edge('rb') ? 1 : -1);
    const mv = edge('l') || edge('u') ? -1 : edge('r') || edge('d') ? 1 : 0;
    if (mv) { S.focus = (S.focus + mv + 4) % 4; if (S.fanOn) play('sf-move', 1); paintFocus(); }
    if (edge('a')) choose(S.focus);
  }

  // ---------------------------------------------------------------- every frame
  function update(dt) {
    if (leaving) leaving.t += dt;
    if (blessT > 0 && game.state === 'play') blessT = Math.max(0, blessT - dt);
    if (game.state === 'play') { updateDowned(dt); updateRunway(dt); rage.update(dt); watch.update(dt, watching); if (!S) { updateFx(dt); if (!rage.inspect()) updateFermo(dt); } }
    if (grab) { const g = grab; queueMicrotask(() => { if (grab === g) g(snapshot()); }); }   // the frame drawn right after this update, for the shatter
    if (!S) return;
    // tall screens (4:5, 9:16): the lens widens so it sees as much across as a 1.4:1 screen, rather than the camera backing out of the ring's cleared space
    // (the owner, 7 Dec 2026: both fighters and the moves beside the player, at every aspect); put back in close()
    { if (S.fov0 == null) S.fov0 = camera.fov; const a = Math.max(0.3, innerWidth / innerHeight), f = a < 1.4 ? Math.min(100, 2 * Math.atan(Math.tan(S.fov0 * Math.PI / 360) * 1.4 / a) * 180 / Math.PI) : S.fov0;
      if (Math.abs(camera.fov - f) > 0.05) { camera.fov = f; camera.updateProjectionMatrix(); } }
    const paused = game.state !== 'play';
    if (!paused) clearShot(dt);
    root.hidden = paused;
    if (paused) return;
    holdTraffic();
    if ((S.clearT -= dt) <= 0) clearRing();
    S.t += dt;
    pollPad(); if (!S) return;
    if ((S.infoEl || S.pantry?.open()) && !S.pvp && !S.coop) return;   // a move's help is open: the fight waits, bars, foes and timers, until it closes (the owner, 11 Dec 2026: "we should stop the game so the player has the time to read"); not between two players, where the other one's clock cannot stop
    // hit-stop and slow motion: the fight's own time
    let sdt = dt; if (S.slow > 0) { S.slow -= dt; sdt = dt * S.slowK; }
    S.sdt = sdt; S.clock += sdt;
    for (let i = 0; i < timers.length; i++) { const k = timers[i]; k.t -= sdt; if (k.t <= 0) { timers.splice(i--, 1); k.fn(); if (!S) return; } }
    for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += sdt; const k = clamp01(w.t / w.d); if (w.k !== 'lift') w.o[w.k] = w.a + (w.b - w.a) * w.e(k); if (k >= 1) tweens.splice(i, 1); }
    for (const o of [S.youA, ...S.foes.map(f => f.a)]) if (o.hopD > 0) { o.hopT += sdt; const k = clamp01(o.hopT / o.hopD); o.lift = o.hopH * 4 * k * (1 - k); if (k >= 1) { o.hopD = 0; o.lift = 0; } }
    tubeFrame?.();
    // the ATB clock
    if (S.phase === 'fight') {
      // THE SIMPLE FIGHT (src/sciarra/sfida-rules.js): every bar fills by itself, gives one breath when full and starts again; the clock never stops
      {
        if (S.eating || S.duel.you.sciatu < SCIATU_MAX) { S.youBar += sdt * rate(S.duel.you) / S.duel.you.atb; if (S.youBar >= 1) { S.youBar = 0;
          if (S.eating) { S.eating=false; paintPanel(); }
          const n = fill(S.duel, 'you'); if (n) { play('sf-ready', 0.6); unNag(); paintPanel(); breathIn(n); } } }
        else S.youBar = 1;
        if (S.pvp) { const foe = S.foes[0], r = S.duel.foes[0]; if (foe && !r.down && foe.inPlace && !(S.cur && S.cur.side === foe)) foe.bar = Math.min(1, foe.bar + sdt * (S.pvpFood ? rate(S.pvpFood.you) : 1) / r.atb); }   // their bar as this game reckons it (their Velocitudini came with the challenge): full, it waits for their HIT
        if (!S.pvp && !S.coop?.guest) for (const foe of S.foes) {   // (PvP: the other player moves when their HIT comes)
          const r = S.duel.foes[foe.k]; if (r.down || !foe.inPlace) continue;   // a foe's bar gives it breath the same way; it plays its next move once it can pay for it
          if (r.sciatu < SCIATU_MAX) { foe.bar += sdt / r.atb; if (foe.bar >= 1) { foe.bar = 0; if (fill(S.duel, foe.k)) paintBars(); } } else foe.bar = 1;
          if (!queued(foe) && !(S.cur && S.cur.side === foe) && foeCan(coop.defender(), foe.k)) S.queue.push({ side: foe });
        }
        // somebody calls a cousin (the timer runs during moves too: it ran only between them, so cousins almost never came, the balance sims 7 Dec 2026)
        // by the quarter's temper (the owner, 11 Dec 2026: it went by the slaps given lately): how likely at each check, and how many over one fight (src/city/danger.js STREET).
        // First after 4 to 8 s, then every 8 to 14: at 9 to 15 and 10 to 18 a lone foe was down before anyone came (the sims of 11 Dec 2026)
        if (!S.pvp && !S.coop && (S.joinT -= sdt) <= 0 && !S.cur) { S.joinT = rnd(8, 14) * (S.odds.level >= 5 ? 0.65 : 1); if (S.joins < S.odds.cap && S.duel.foes.length < S.odds.total && Math.random() < S.odds.join) join(); }   // never an endless stream (the owner, 11 Dec 2026, of the ZEN): so many joiners, and so many people in the fight from start to end, by the quarter
      }
      // a hit of mine they never answered. Their game plays my hits one at a time between its own moves, so an honest answer to the third hit in a row can be later than PVP_OUCH_S
      // (two real games, 12 Dec 2026: an answer 16 s late ended a fair fight as not valid, on the side that was winning): what no honest game does is go that long with a hit waiting and no answer to any
      if (S.pvp) { const now = performance.now(); for (const k in S.pvpSent) if (now - Math.max(S.pvpSent[k].at, S.pvpHeard || 0) > PVP_OUCH_S * 1000) { pvpVoid('silent'); break; } }
      next();
    }
    paintAtb();
    // the crowd's bounces run out
    for (const m of S.crowd) if (m.t > 0 && (m.t -= dt) <= 0) pedestrians.setBounce(m.id, false);
    // the player: on the mark plus the show's offsets, facing the target (walk cells while dashing)
    const py = posOf('you');
    car.x = py.x; car.z = py.z; car.vx = car.vz = 0; car.vf = S.youA.run ? 5 : 0;
    const idle = S.phase === 'fight' && !S.cur;
    for (const foe of S.foes) {
      const c = foe.c; if (!c || foe.done) continue;
      if (!foe.inPlace && S.phase !== 'intro' && (!foe.k || S.t - (foe.born || 0) > 5)) foe.inPlace = true;   // stuck on the way in: there it is
      if (foe.inPlace) {
        foe.inPlace = true;
        const pt = posOf(foe); c.state = 'stand'; c.x = pt.x; c.z = pt.z;
        c.pose = foe.a.run ? 1 + (Math.floor(S.t * 12) & 3) : -1;
        const bob = idle ? 0.03 * (1 + Math.sin(S.t * 5.2 + foe.k)) + (foe.bar > 0.85 ? 0.06 * Math.abs(Math.sin(S.t * 9)) : 0) : 0;
        c.lift = foe.a.lift - foe.a.sink + bob; c.roll = foe.a.roll; c.fight = pose(foe.a);
        if (!S.rival) { if (foe.size0 == null) foe.size0 = c.size || 1; c.size = foe.size0 * foe.a.size; }   // (PvP: the street person under their picture is hidden by its size)
      }
      if (!foe.a.hold || foe.th0 == null) foe.th0 = Math.atan2(car.x - c.x, car.z - c.z);
      c.th = foe.th0 + foe.a.spin;
      { const s = toScreen(c.x, c.y + c.lift + 2.05, c.z); foe.sx = s.x; foe.sy = s.y; foe.sok = s.ok; foe.el.p.style.visibility = s.ok ? '' : 'hidden'; }   // the foe's name and health over its head (placed by placePlates below)
      if (!foe.el.int.hidden) { const s = toScreen(c.x, c.y + c.lift + 2.05, c.z);   /* same point as the name chip; the CSS lifts it above */ foe.el.int.style.left = Math.round(s.x) + 'px'; foe.el.int.style.top = Math.round(s.y - (foe.lift || 0)) + 'px'; foe.el.int.style.visibility = s.ok ? '' : 'hidden'; }
    }
    if (S.rival) { const f0 = S.foes[0], c = f0?.c; S.rival.update(c, c && (c.pose >= 1 ? c.pose - 1 : c.state === 'walk' ? Math.floor(S.t * 8) & 3 : -1), sdt); }
    placePlates(); fanPlace();
    const tc = S.target?.c, hc = (S.hander || S.target)?.c;
    if (hc) theirHand.update(sdt, hc.x, hc.y, hc.z, hc.th);
    if (!S.youA.hold || S.th0 == null) S.th0 = S.phase === 'ko' && S.duel.over === 'fled' ? Math.atan2(-S.ux, -S.uz) : tc ? Math.atan2(tc.x - car.x, tc.z - car.z) : (S.th0 ?? car.th);
    car.th = S.th0 + S.youA.spin;
    pose(S.youA, true);
    // the target's marker, over its head while you choose (only with more than one foe standing)
    const showMark = S.phase === 'fight' && !S.cur && tc && liveFoes().length > 1;
    S.el.mark.hidden = !showMark;
    if (showMark) { const s = toScreen(tc.x, tc.y + tc.lift + 2.75, tc.z); S.el.mark.style.left = Math.round(s.x) + 'px'; S.el.mark.style.top = Math.round(s.y - (S.target.lift || 0)) + 'px'; }
    S.youBob = idle ? 0.025 * (1 + Math.sin(S.t * 4.6 + 1)) + (ready() ? 0.07 * Math.abs(Math.sin(S.t * 7)) : 0) : 0;
    { const held = S.phase === 'fight' && (S.fleeHeld.pointer || S.fleeHeld.key || S.fleeHeld.pad); S.fleeT = held ? S.fleeT + dt / fleeHold(S.duel) : 0; if (S.fleeT >= 1) { S.fleeT = 0; S.fleeReq = true; } }   // Scappuatta: held, longer the more foes stand
    S.el.fleeBar.style.width = (Math.min(1, S.fleeT) * 100).toFixed(1) + '%';
    S.shot.t += dt;
    updateFx(sdt); updatePops(dt);
  }

  // ---------------------------------------------------------------- the camera: shots, eased toward, with a little shake and punch
  function setShot(name, side = 'you') { if (S) S.shot = { name, t: 0, side }; }
  const _p = new THREE.Vector3(), _l = new THREE.Vector3(), _q = new THREE.Quaternion();
  function shotPose(out, look) {
    const s = S.shot, C = { x: S.cx, y: floorY(S.cx, S.cz), z: S.cz }, u = { x: S.ux, z: S.uz }, n = { x: S.nx, z: S.nz };
    const K = S.camK, at = (bx, by, bz, du, dn, h) => out.set(bx + u.x * du + n.x * dn * K, by + h + (1 - K) * 1.4, bz + u.z * du + n.z * dn * K);   // a narrow street: nearer and a little higher
    const wide = (S.foes.length > 1 ? 0.9 : 0) + (S.foes.length > 2 ? 0.6 : 0);   // more foes: a step back
    let rate = 3;
    // calm on purpose (the owner, 6 Dec 2026: "way too jarring"): every shot is a variation of the side view, eased slowly, no swings round the fighters
    if (s.name === 'intro') {   // a wide, high view of the ring settling down into the side view
      const k = sm(clamp01(s.t / 3));
      at(C.x, C.y, C.z, 0.3 * wide, CAM.side + wide + 3 * (1 - k), CAM.up + 2.2 * (1 - k));
      look.set(C.x, C.y + CAM.look, C.z); rate = 1.6;
    } else if (s.name === 'attack' || s.name === 'shout') {   // a gentle push in, a little toward the one attacking
      const du = isYou(s.side) ? -0.5 : 0.5;
      at(C.x, C.y, C.z, du + 0.3 * wide, CAM.side - 0.9 + wide * 0.7, CAM.up - 0.1);
      look.set(C.x - u.x * du * 0.6, C.y + CAM.look, C.z - u.z * du * 0.6); rate = 1.5;
    } else if (s.name === 'ko') {   // closer on the one on the ground, drifting slowly
      const L = S.koAt, a = Math.sin(s.t * 0.25) * 0.35, ly = floorY(L.x, L.z), r = 3.6 * S.camK;   // a slow sway on the camera's side, not a turn round (which could go into a wall)
      out.set(L.x + (n.x * Math.cos(a) + u.x * Math.sin(a)) * r, ly + 1.4 + (1 - S.camK) * 1.2, L.z + (n.z * Math.cos(a) + u.z * Math.sin(a)) * r);
      look.set(L.x, ly + 0.5, L.z); rate = 1.3;
    } else if (s.name === 'end') {   // back and up a little
      at(C.x, C.y, C.z, 0, CAM.side + 2.2 + wide, CAM.up + 1.2); look.set(C.x, C.y + 0.8, C.z); rate = 1.2;
    } else {   // idle: the side view, breathing a little
      // further out and looking a little higher (the owner, 7 Dec 2026: "move the fighters a bit", then "the camera should probably be further out"): the fighters sit lower, the fan above the gap
      const V = view(), fd = V.du, asp = innerWidth / innerHeight, off = (asp >= 1.2 ? 0.3 * wide - 0.7 : 0.3 * wide) - V.off;   // fanPlace: room for the moves beside you; tall screens keep the pair centred
      // both fighters always in shot (the coordinator's 540x900 check, 7 Dec 2026: the foe was out of frame on tall screens): far enough back that the
      // horizontal field of view holds both marks, the foes' step back and a margin, whatever the aspect
      const tanH = Math.tan(camera.fov * Math.PI / 360) * asp, need = (MARK + 1.1 + wide + Math.abs(off) + 0.3) / Math.max(0.05, tanH) / S.camK;
      at(C.x, C.y, C.z, Math.sin(S.t * 0.25) * 0.3 * Math.min(1, asp) + off, Math.max(CAM.side + wide + (innerHeight < 500 ? 0.9 : 1.7) + fd, need + fd), CAM.up + 0.35 + Math.sin(S.t * 0.4) * 0.04);
      look.set(C.x + u.x * off, C.y + CAM.look + 0.4, C.z + u.z * off); rate = 1.6;
    }
    return rate;
  }
  function camera_(cam, dt, chase) {
    if (S) {
      const rate = shotPose(_p, _l), k = 1 - Math.exp(-rate * dt);
      S.cam.p.lerp(_p, k); S.cam.look.lerp(_l, k);
      S.trauma = Math.max(0, S.trauma - dt * 1.6); S.punch = Math.max(0, S.punch - dt * 2.5);
      cam.position.copy(S.cam.p);
      // never inside a wall: a ray from what it looks at to where it is, five times a second; something solid in between and the camera comes in front of it (fast), then eases back out
      if ((S.camT -= dt) <= 0) { S.camT = 0.2; const len = S.cam.look.distanceTo(S.cam.p); S.camFitT = len > 0.05 ? Math.max(0.15, Math.min(1, (freeAlong(S.cam.look, S.cam.p) - 0.35) / len)) : 1; }
      S.camFit += (S.camFitT - S.camFit) * Math.min(1, dt * (S.camFitT < S.camFit ? 14 : 2.5));
      if (S.camFit < 0.999) cam.position.lerpVectors(S.cam.look, S.cam.p, S.camFit);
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
    coop, pub, watchPlayers: list => { watching = list; }, watchDebug: () => watch.debug(), helpSlap, helpIn, helpOut: fn => { helpSend = fn; }, watchNear: () => (!S ? watch.near(car.x, car.z) : null), watchBeside: () => (car.onFoot && !S ? watch.beside(car.x, car.z) : null),
    start, close,
    active: () => !!S,
    body: () => S?.youA.body,
    findRing, pvpIn, pvpGone, pvpLost, pvpWith: () => S?.pvp?.handle ?? null, busy: () => !!(S || pending || G), heat, maybeFight, runway: () => G && { phase: G.phase, t: +G.t.toFixed(2), x: G.c?.x, z: G.c?.z, need: G.need, hits: G.hits, fermo: G.fermo || 0 }, join: () => S && join(),
    debug: () => S && { fan: S.fanDbg, blessed: S.duel.blessed, phase: S.phase, t: +S.t.toFixed(2), bars: { you: S.youBar, them: S.foes.map(f => f.bar) }, queue: S.queue.length, cur: S.cur && (S.cur.side === 'you' ? 'you' : 'them'), shot: S.shot.name, wait: waitMode, foes: S.foes.map(f => [f.k, f.inPlace, S.duel.foes[f.k].pac, S.duel.foes[f.k].down]), duel: S.duel, crowd: S.crowd.length, downed: downed.length, swept: S.swept, wind: S.wind && { v: +S.wind.v.toFixed(3), held: S.wind.held, taps: S.wind.taps, top: +S.wind.top.toFixed(3) }, home: !!S.home },
    downed: () => downed.length, downedInfo: () => downed.map(o => ({ id: o.id, x: o.x, z: o.z, roll: o.c?.roll, st: o.c?.state, cx: o.c?.x, stars: o.stars.map(f => [f.t.toFixed(1), f.life, fx.includes(f)]) })),
    choose,
    camOn: () => !!S || !!leaving,
    camera: camera_,
    lean: () => (S ? S.youA.roll : stun > 0 ? Math.sin((1 - stun / STUN_S) * Math.PI) * 1.2 * Math.sign(kx || 1) : 0),
    stunned: () => (stun > 0 && !S ? { vx: kx * stun / STUN_S, vz: kz * stun / STUN_S } : null),   // a slap of the one after you knocks the walker a step back (src/main.js)
    lift: () => (S ? S.youA.lift - S.youA.sink + (S.youBob || 0) : 0),
    update,
  };
}
