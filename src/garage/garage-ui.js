// The Garage screen, in two steps (and a side room for the driver). Owned by the driving work; src/ui/ui.js (the shell) mounts it into its 'garage' screen and forwards enter/leave,
// the language and the Back key (garageUI.back()). The place itself (workshop, turntable, camera, lights) is src/garage/garage-scene.js: this file only
// tells it which look to show and where to look.
//   Step 1  BASE: pick one of the bases (lape, scooters, the hatchback) with its description and handling bars, a live 3D view, the price when locked.
//   Step 2  CUSTOMISE: one tab per category (colour, wheels, stance, trim, exhaust, spoiler, neon, stickers, horn, extras), only what fits that base.
//           Hovering or focusing an option previews it on the model; clicking an owned option fits it, clicking a new one asks to buy it.
//   Picciuattu: live 3D wardrobe, tattoos, moves and stats. The sprite composer still supplies legacy seats.
// Every base keeps its own setup (src/garage/garage.js). Money comes from fares ("Turisti affamati" credits src/garage/garage.js).
// Test links: ?ui=garage&gveh=vespa&gstep=2&gcat=neon&gfix (still camera) &gnight / &gday (the workshop's light); &gstep=driver&gtab=clothes opens the driver screen (&gdrv=rnd: a random driver)
import { vp } from '../core/viewport.js';
import { clean as cleanLook, randomDriverLook, opts as wardrobe, tattoos, suits } from '../player/character/garage.js';
import { driver } from './driver.js';
const picciuattu = () => (driver.spec()?.body === 'female' ? ['Picciuatta', 'Picciuatta'] : ['Picciuattu', 'Picciuattu']);   // was Autista (the owner, 7 Dec 2026)
import { slideIn, goingOut } from '../ui/menu-anim.js';
import { garage, VEHICLE_FROM, VEHICLES, LIVERIES, PALETTE, categoriesFor, partOpts, partById, vehicleById, customLivery, parseLivery, TREES, treeNodes, treeNode, nodeFinishes, partFinishes, nodeLook, STAT_TICKS, STATS } from './garage.js';
import { nextMissingPart, ownedParts } from '../progress/garage-parts.js';
import { esc } from '../core/esc.js';
import { sfx } from '../audio/sfx.js';
import { echo, onPress, inScroller } from '../ui/press.js';


import { eur } from '../core/money.js';
import * as mossi from '../sciarra/mossi.js';
import * as skills from '../sciarra/skills.js';   // the player's five Sciarra stats (the Sciarra tab), the owner 7 Dec 2026   // the Sciarra moves: owned, the four on (the Mossi tab of Autista)
import { MOVES, POOL } from '../sciarra/sfida-rules.js';   // a debt (src/garage/garage.js charge) shows with a minus sign

const S = {
  pick: ['Pìgghiati u mezzu', 'Choose your ride'], custom: ['Cancia', 'Customise'], step: ['Passu', 'Step'],
  speed: ['Vilocità', 'Speed'], accel: ['Ripresa', 'Accel'], grip: ['Tinuta', 'Grip'],
  tier: ['Liveḍḍu', 'Tier'], perTick: ['ppì ogni tacca', 'per tick'], ticks: ['tacchi rê pezzi', 'ticks from parts'], finish: ['Finitura', 'Finish'], finFrom: ['Si rapi ô liveḍḍu', 'Opens at tier'], withThis: ['Cu chistu', 'With this'], statHint: ['Tocca na statìstica ppì sapiri chi fa', 'Tap a stat to see what it does'],
  back: ['Arrieri', 'Back'], vehicles: ['Mezzi', 'Vehicles'], next: ['Cancia', 'Customise'], done: ['Fattu', 'Done'],
  sale: ['Arrotino: quarchi cosa a mità prezzu', 'Arrotino: a few things half price'], need: ['Ci vonnu avutri', 'Need'], bought: ['Accattatu!', 'Bought!'],
  stock: ['Ri serie', 'Stock'], mine: ['Tò', 'Owned'], inUse: ['Muntatu', 'In use'], none: ['Nianti', 'None'],
  livery: ['Livrea', 'Livery'], body: ['Carrozzeria', 'Body colour'], trim: ['Dettagli', 'Details'], auto: ['Originale', 'Original'],
  earn: ['Guadagna euru cu i missioni', 'Earn euros in Hungry tourists'],
  set: ['montati', 'fitted'], drag: ['Trascina ppì giriari', 'Drag to turn'], first: ['Prima accatta', 'First buy'],
  ob_name: ['Nomu', 'Name'], get ob_driver() { return picciuattu(); }, ob_vehicle: ['Mezzu', 'Ride'], ob_radio: ['Radio', 'Radio'], ob_online: ['Online', 'Online'],
  obGo: ['Amunì', 'Go'], obKeep: ['Avanti', 'Next'], obSeen: ['Accussì ti vìrinu', 'This is how they see you'], obWhyName: ['Scrivi un nomu ppì gghiri avanti', 'Type a name to go on'], obWhy: ['Scegghi una ppì gghiri avanti', 'Pick one to go on'], obName: ['Comu ti chiami?', 'What’s your name?'], obNameNote: ['Si ghiuochi online, l’avutri u vìrinu. Megghiu un soprannome.', 'If you play online, the others see it. A nickname is better.'],
  obWho: ['Cu sì?', 'Who are you?'], obRide: ['A tò lapa', 'Your ride'], obGiftNote: ['Un pezzu tû rialamu nuavutri.', 'One part is on us.'], obPick: ['U rialu: pìgghiatinni unu', 'Your present: pick one'], obFree: ['Aggratis', 'Free'],
  obMore: ['L’avutri mezzi i sblocchi nô Garage.', 'More rides unlock in the Garage.'], obGiftTab: ['U rialu', 'Present'],
  obRadio: ['Chi radio senti?', 'Which radio?'], obListen: ['Tocca ppì sèntiri', 'Tap to listen'], obOnAir: ['Sta sunannu', 'On air'], obNet: ['Sulu o câ genti?', 'Alone or with people?'],
  obOnline: ['Guidi cu l’avutri ca ghiuòcanu.', 'Drive with the other players in town.'], obOnline2: ['Vìrinu u tò nomu e unni sì.', 'They see your name and where you are.'], obOffline: ['Guidi sulu: un ti viri nuḍḍu.', 'Drive alone: nobody sees you.'], obOffline2: ['U poi cangiari nta Opzioni.', 'You can change it in Options.'], obPriv: ['Privacy e dati', 'Privacy and data'],
  gMezzi: ['Mezzi', 'Rides'], gStile: ['Stili', 'Style'], gSono: ['Sonu', 'Sound'], gRoba: ['Roba', 'Gear'], gPoteri: ['Puteri', 'Powers'],
  driver: ['U tò autista', 'Your driver'], who: ['Cu guida?', 'Who drives?'], get driverBtn() { return picciuattu(); }, random: ['A cummegghé', 'Random'], loading: ['Un mumentu…', 'One moment…'],
  nameL: ['Nomu', 'Name'], nameP: ['Scrivi u tò nomu', 'Type your name'],
  tMastria: ['Paliaistra', 'Paliaistra'], kAgain: ['Tocca arrè ppì accattari', 'Tap again to buy'], kMax: ['Ô màssimu', 'Maxed'], kLevel: ['Liveḍḍu', 'Level'], kLevels: ['Liveḍḍi', 'Levels'], kMore: ['Ogni liveḍḍu costa cchiossai', 'Each level costs more'],
  gLook: ['Fiura', 'Look'], gPlay: ['Jocu', 'Play'],   // the two groups of the column (the owner, 7 Dec 2026: appearance vs gameplay; DRAFTS)
  tMossi: ['Mossi', 'Moves'], mSlot: ['Mossa', 'Move'], mFree: ['gratis', 'free'], mUnlock: ['Ppì sbluccalla', 'To unlock'], mBreath: ['Ciatu', 'Breath'], mPick: ['Scegghi na mossa ppì sta casella', 'Pick a move for this slot'],
  tInk: ['Tatuaggi', 'Ink'], braces: ['Bretelle', 'Braces'], leftArm: ['Braccio sx', 'Left arm'], rightArm: ['Braccio dx', 'Right arm'],
  leftLeg: ['Gamba sx', 'Left leg'], rightLeg: ['Gamba dx', 'Right leg'], faceInk: ['Viso', 'Face'], neckInk: ['Collo', 'Neck'],
  broad: ['Pacchiuni', 'Broad build'], tall: ['Luangu a matula', 'Tall build'], scar: ['Faccia tagghiata', 'Facial scar'], tags: ['Piastrine', 'Dog tags'],
  suit: ['Corpo intero', 'Full body'], bare: ['Anteprima a pelle scoperta', 'Preview with limbs exposed'],
  tBody: ['Aspettu', 'Look'], tHair: ['Capiḍḍi', 'Hair'], tHead: ['Testa', 'Head'], tClothes: ['Vistiti', 'Clothes'],
  sBody: ['Corporatura', 'Build'], sAge: ['Età', 'Age'], sSkin: ['Peḍḍi', 'Skin'], sEye: ['Occhi', 'Eyes'], sHair: ['Tagghi', 'Style'], sHairCol: ['Culuri', 'Colour'], sBeard: ['Vaibba', 'Beard'],
  sGlasses: ['Occhiali', 'Glasses'], sHat: ['Cappeḍḍu', 'Hat'], sHatCol: ['Culuri rû cappeḍḍu', 'Hat colour'], sTop: ['Magghia', 'Top'], sTopCol: ['Culuri râ magghia', 'Top colour'],
  sBottom: ['Sutta', 'Bottom'], sBotCol: ['Culuri', 'Colour'], sShoes: ['Scaippi', 'Shoes'], sShoeCol: ['Culuri ri scaippi', 'Shoe colour'], sExtra: ['Extra', 'Extras'],
  man: ['Màsculu', 'Man'], woman: ['Fìmmina', 'Woman'], young: ['Picciuottu', 'Young'], older: ['Granni', 'Older'],
  scarf: ['Sciaippa rosanero', 'Rosanero scarf'], chain: ['Catina r’oru', 'Gold chain'], earring: ['Ricchinu', 'Earring'], tattoo: ['Tatuaggi', 'Tattoos'], leather: ['Giubbottu ri peḍḍi', 'Leather jacket'],
};
const SHORT = { cassone: ['Cassone', 'Cargo'], autobus: ['Autobus', 'Bus'], tascia: ['Tascia', 'Hatch'], scooterone: ['Scooterone', 'Big scooter'], motorino: ['Motorino', 'Minibike'] };
const ORDER = ['calessino', 'cassone', 'camion', 'autobus', 'lapa50', 'tascia', 'vespa', 'scooterone', 'motorino'];
const BODY_IDS = ['rosso', 'arancio', 'giallo', 'lime', 'verde', 'azzurro', 'blu', 'viola', 'rosa', 'bianco', 'grigio', 'nero'];
const TRIM_IDS = ['nero', 'bianco', 'rosa', 'oro', 'bordeaux', 'grigio', 'rosso', 'blu'];

// The player's name lives in the multiplayer store (src/online/online.js reads it): localStorage palermoDrive.net.v1 = { name, offline }. We only ever change `name` and keep `offline` as it is; a missing or corrupt value reads as {}.
const NET_KEY = 'palermoDrive.net.v1', NAME_MAX = 16;
let nameMem = null;   // when storage is unavailable the name still lasts for this visit
// plain text only: whitespace collapsed, control / format (zero-width, direction marks and overrides) / separator / lone surrogate characters and blank-looking fillers removed, at most 16 UTF-16 units (net.js's limit) without cutting a pair in half
export function cleanName(v) {
  let t = String(v == null ? '' : v).replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu, '').trim().slice(0, NAME_MAX);
  if (/[\ud800-\udbff]$/.test(t)) t = t.slice(0, -1);
  return t.trim();
}
function netStore() { try { const o = JSON.parse(localStorage.getItem(NET_KEY) || 'null'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
export function readName() { if (nameMem !== null) return nameMem; const n = netStore().name; return typeof n === 'string' ? cleanName(n) : ''; }
export function writeName(name) {
  nameMem = name;
  try { localStorage.setItem(NET_KEY, JSON.stringify({ ...netStore(), name, offline: !!netStore().offline })); nameMem = null; } catch (e) { /* private mode: kept in memory */ }
  try { window.dispatchEvent(new CustomEvent('pd-name')); } catch (e) { /* ignore */ }   // src/online/online.js re-reads the store
}

const CSS = `
/* The garage is laid out on an 844 x 390 drawing: --u is one pixel of it. Top bar (tabs, wallet), the place itself in the middle, a band of choices below. */
#pd-ui .pd-s-garage { padding: 0; display: block; }
#pd-ui .pd-card.pd-garage { position: absolute; inset: 0; width: auto; max-height: none; display: block; padding: 0; border-radius: 0; background: none; box-shadow: none; pointer-events: none; }
#pd-ui .pd-card.pd-garage::before { display: none; }
#pd-ui[data-screen=garage] .pd-scrim { opacity: 0; }
.gx-root { --u: min(calc(var(--vh, 1vh) * 100 / 390), calc(var(--vw, 1vw) * 100 / 844)); --ink: rgba(20,12,17,.96); --ln: rgba(255,249,246,.2); --p: #f48fbc; position: absolute; inset: 0; color: #fff9f6; font-family: var(--pd-cond); pointer-events: none; }
.gx-root button { font-family: var(--pd-cond); color: inherit; cursor: pointer; touch-action: manipulation; }
.pd-screen.on .gx-root :is(button, input, .gx-body, .gx-rail, .gx-turn) { pointer-events: auto; }
.gx-root button:focus { outline: none; }
.pd-kb .gx-root button:focus { outline: 3px solid #fff; outline-offset: -1px; }
.gx-top { position: absolute; left: 0; right: 0; top: 0; height: calc(var(--u) * 54 + var(--pad-t)); padding: env(safe-area-inset-top, 0px) var(--pad-r) 0 var(--pad-l); display: flex; align-items: stretch; background: var(--ink); }
#pd-ui .gx-top [data-gx=back] { position: static; min-width: 0; min-height: 0; margin: 0; width: calc(var(--u) * 40); border: 0; background: none; box-shadow: none; padding: 0; font: 700 calc(var(--u) * 28)/1 var(--pd-cond); }
.gx-title { align-self: center; margin: 0 calc(var(--u) * 20) 0 calc(var(--u) * 6); font: 400 calc(var(--u) * 19)/1 var(--pd-race); white-space: nowrap; }
.gx-tabs { display: flex; min-width: 0; flex: 1 1 auto; }
.gx-tabs button { flex: 0 0 auto; border: 0; background: none; padding: calc(var(--u) * 6) calc(var(--u) * 13) 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: calc(var(--u) * 3); font-weight: 700; font-size: calc(var(--u) * 17); line-height: 1; border-bottom: 2px solid transparent; opacity: .75; }
.gx-tabs button[aria-pressed=true] { opacity: 1; border-bottom-color: var(--p); }
.gx-tabs small { font-size: calc(var(--u) * 11); opacity: .7; }
.gx-spent { position: fixed; z-index: 9999; font: 400 15px/1 var(--pd-race); color: #f48fbc; white-space: nowrap; pointer-events: none; text-shadow: 0 1px 3px rgba(0,0,0,.6); animation: gx-spent 1.4s cubic-bezier(.2, .8, .2, 1) forwards; }
@keyframes gx-spent { 0% { opacity: 0; translate: 0 -4px; } 12% { opacity: 1; } 65% { opacity: 1; } 100% { opacity: 0; translate: 0 18px; } }
@media (prefers-reduced-motion: reduce) { .gx-spent { animation: gx-spentfade 1.4s forwards; } @keyframes gx-spentfade { 0%, 70% { opacity: 1; } 100% { opacity: 0; } } }
.gx-cash { align-self: center; margin: 0 calc(var(--u) * 16); font: 400 calc(var(--u) * 19)/1 var(--pd-race); white-space: nowrap; }
.gx-cash.neg { color: #ff5a4a; }
.gx-cash.pop { color: var(--p); }
.gx-band { position: absolute; left: 0; right: 0; bottom: 0; height: calc(var(--u) * 184 + var(--pad-b)); background: var(--ink); border-top: 1px solid var(--ln); }
.gx-view { position: absolute; left: var(--pad-l); right: var(--pad-r); top: calc(var(--u) * 54 + var(--pad-t)); bottom: calc(var(--u) * 184 + var(--pad-b)); }
.gx-info { position: absolute; left: calc(var(--u) * 14); top: calc(var(--u) * 4); bottom: calc(var(--u) * 4); width: calc(var(--u) * 262); display: flex; flex-direction: column; justify-content: center; align-items: flex-start; gap: calc(var(--u) * 5); text-shadow: 0 1px 6px #000, 0 0 14px #000; }
.gx-info h2 { margin: 0; font: 400 calc(var(--u) * 24)/1.05 var(--pd-race); }
.gx-info p { margin: 0; font-weight: 600; font-size: calc(var(--u) * 13); line-height: 1.15; }
.gx-buy { margin-top: calc(var(--u) * 6); width: calc(var(--u) * 150); min-height: calc(var(--u) * 40); border: 0; border-radius: calc(var(--u) * 4); background: var(--p); color: #140c11 !important; font-weight: 700; font-size: calc(var(--u) * 17); text-shadow: none; }
.gx-need { margin-top: calc(var(--u) * 6); width: calc(var(--u) * 150); min-height: calc(var(--u) * 40); box-sizing: border-box; display: flex; align-items: center; justify-content: center; border-radius: calc(var(--u) * 4); background: rgba(20,12,17,.75); box-shadow: inset 0 0 0 1px var(--ln); font-weight: 700; font-size: calc(var(--u) * 14); }
.gx-need b { color: var(--p); margin-left: .35em; }
.pd-screen.on .gx-need { pointer-events: auto; }
.gx-need.gx-nope { background: rgba(255,70,70,.45); box-shadow: inset 0 0 0 1px #ff5a5a; animation: gx-shake .5s ease-in-out; }
.gx-need.gx-nope b { color: #fff; }
@keyframes gx-shake { 0%, 100% { transform: translateX(0); } 15% { transform: translateX(-8px); } 35% { transform: translateX(7px); } 55% { transform: translateX(-5px); } 75% { transform: translateX(3px); } }
@media (prefers-reduced-motion: reduce) { .gx-need.gx-nope { animation: none; } }
.gx-side { position: absolute; right: calc(var(--u) * 20); top: calc(var(--u) * 10); bottom: calc(var(--u) * 10); display: flex; flex-direction: column; align-items: flex-end; justify-content: center; gap: calc(var(--u) * 8); }
.gx-sx { display: flex; flex-direction: column; align-items: flex-end; gap: calc(var(--u) * 8); }
.gx-side .gx-pay .gx-buy, .gx-side .gx-pay .gx-need { margin-top: 0; }
.gx-buy, .gx-act { display: inline-flex; align-items: center; justify-content: center; }
.gx-hint { font-weight: 600; font-size: calc(var(--u) * 13); opacity: .85; text-shadow: 0 1px 6px #000; }
.gx-act { min-width: calc(var(--u) * 96); min-height: calc(var(--u) * 32); padding: 0 calc(var(--u) * 12); border: 0; border-radius: calc(var(--u) * 4); background: rgba(20,12,17,.8); box-shadow: inset 0 0 0 1px var(--ln); font-weight: 700; font-size: calc(var(--u) * 14); }

/* the tree of vehicles */
.gx-tree { position: absolute; left: max(var(--pad-l), calc((100% - var(--u) * 844) / 2)); top: 0; width: calc(var(--u) * 844); height: calc(var(--u) * 184); }
.gx-tree > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.gx-tree > svg path { fill: none; stroke: rgba(255,249,246,.3); stroke-width: 1.5; }
.gx-tree > svg path.on { stroke: var(--p); }
.gx-node { position: absolute; width: calc(var(--u) * 164); height: calc(var(--u) * 54); display: flex; align-items: center; gap: calc(var(--u) * 8); padding: 0 calc(var(--u) * 4) 0 0; overflow: hidden; text-align: left; border: 0; border-radius: calc(var(--u) * 4); background: #24171f; box-shadow: inset 0 0 0 1px var(--ln); }
.gx-node img { width: calc(var(--u) * 90); height: 100%; object-fit: cover; flex: 0 0 auto; }
.gx-node span { min-width: 0; display: flex; flex-direction: column; gap: calc(var(--u) * 3); font-weight: 700; font-size: calc(var(--u) * 13.5); line-height: 1; white-space: nowrap; }
.gx-node small { font-size: calc(var(--u) * 12.5); opacity: .75; }
.gx-node.locked img { filter: grayscale(1) brightness(.5); }
.gx-node.locked span { opacity: .6; }
.gx-node[aria-pressed=true] { background: #3b2431; box-shadow: inset 0 0 0 1.5px var(--p); }

/* the rail of sections and their choices */
.gx-rail { position: absolute; left: calc(var(--pad-l) + var(--u) * 20); top: calc(var(--u) * 6); bottom: calc(var(--pad-b) + var(--u) * 6); width: calc(var(--u) * 120); overflow-y: auto; touch-action: pan-y; scrollbar-width: none; display: flex; flex-direction: column; gap: calc(var(--u) * 4); }
.gx-rail button { flex: 0 0 auto; min-height: calc(var(--u) * 38); padding: 0 calc(var(--u) * 12); text-align: left; border: 0; border-radius: calc(var(--u) * 4); background: none; font-weight: 700; font-size: calc(var(--u) * 15); opacity: .75; }
.gx-rail button[aria-pressed=true] { background: #3b2431; opacity: 1; }
.gx-body { position: absolute; left: calc(var(--pad-l) + var(--u) * 160); right: calc(var(--pad-r) + var(--u) * 20); top: calc(var(--u) * 6); bottom: calc(var(--pad-b) + var(--u) * 6); overflow-y: auto; overflow-x: hidden; touch-action: pan-y; scrollbar-width: thin; display: flex; flex-direction: column; gap: calc(var(--u) * 8); }
.gx-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: calc(var(--u) * 6); grid-auto-rows: calc(var(--u) * 80); flex: 0 0 auto; }
.gx-grid.gx-two { grid-template-columns: repeat(2, 1fr); grid-auto-rows: calc(var(--u) * 70); }
.gx-card { position: relative; min-width: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start; gap: calc(var(--u) * 3); padding: calc(var(--u) * 6) calc(var(--u) * 8); text-align: left; border: 0; border-radius: calc(var(--u) * 4); background: #24171f; box-shadow: inset 0 0 0 1px var(--ln); font-weight: 700; font-size: calc(var(--u) * 13.5); line-height: 1.05; }
.gx-card[aria-pressed=true] { background: #3b2431; box-shadow: inset 0 0 0 1.5px var(--p); }
.gx-card.gx-pend { box-shadow: inset 0 0 0 1.5px #fff; }
.gx-card .gx-tag { font-size: calc(var(--u) * 12); opacity: .75; }
.gx-card canvas { position: absolute; left: 50%; top: 0; height: 100%; aspect-ratio: 1; transform: translateX(-50%); image-rendering: pixelated; }
.gx-card.pic { text-shadow: 0 1px 4px #000, 0 0 8px #000; }
.gx-card.pic .l { position: relative; }
.gx-card.pic.face canvas { height: 260%; top: -48%; left: 70%; }   /* hair, beards, glasses, hats: the head at about 2x, set to the right */
.gx-card.pic.face .l { max-width: 52%; z-index: 1; }   /* the name in its own lane, bottom left, clear of the head */
.gx-sec { display: flex; flex-direction: column; gap: calc(var(--u) * 6); flex: 0 0 auto; }
.gx-sn { font-weight: 700; font-size: calc(var(--u) * 13); }
.gx-sn small { margin-left: 8px; font-size: inherit; opacity: .7; }
.gx-chips { display: flex; flex-wrap: wrap; gap: calc(var(--u) * 8); padding: 2px; }
.gx-chip { position: relative; width: calc(var(--u) * 36); height: calc(var(--u) * 36); padding: 0; border: 0; border-radius: calc(var(--u) * 4); background: var(--sw); box-shadow: inset 0 0 0 1px rgba(255,255,255,.3); }
.gx-chip[aria-pressed=true] { box-shadow: 0 0 0 2px var(--p), inset 0 0 0 2px #140c11; }
.gx-chip.none { background: repeating-linear-gradient(135deg, #2a1c23 0 5px, #3d2a34 5px 10px); }
.gx-dot { display: inline-block; width: .8em; height: .8em; margin-right: 6px; border-radius: 50%; background: var(--dot); vertical-align: -.05em; }
.gx-dot.rb { background: conic-gradient(#ff2f9e, #ffb020, #37ff6a, #18e6ff, #9b4dff, #ff2f9e); }
.gx-wait { padding: 18px 4px; text-align: center; font-weight: 700; font-size: calc(var(--u) * 15); }

/* the driver: the person on a turntable over the blurred workshop, the two other sides faint beside */
/* The real rig stands on the shared WebGL canvas under this transparent viewport. */
.gx-root.drv .gx-view::before { content:''; position:absolute; inset:0; background:radial-gradient(ellipse 45% 110% at 55% 58%, transparent 20%, #130c168c 95%),linear-gradient(115deg,#180e1988 35%,transparent 35%,transparent 68%,#180e1955 68%); pointer-events:none; }
.gx-root.drv .gx-info { justify-content:flex-end; bottom:calc(var(--u)*10); }
.gx-turn { position:absolute; inset:0 0 0 10%; touch-action:none; cursor:grab; }
.gx-turn.grounded::before { content:''; position:absolute; bottom:3%; left:50%; transform:translateX(-50%); width:calc(var(--u)*116); height:8%; background:radial-gradient(ellipse,#0e09159c,transparent 69%); }
.gx-turn:active { cursor:grabbing; }
.gx-turn button { position:absolute; top:50%; transform:translateY(-50%); width:calc(var(--u)*40); height:calc(var(--u)*40); border-radius:50%; background:#ffffff12; border:1px solid #ffffff30; font-size:calc(var(--u)*26); line-height:1; }
.gx-turn button.l { right:calc(50% + var(--u)*94); } .gx-turn button.r { left:calc(50% + var(--u)*94); }
#pd-ui .gx-root.drv .gx-card.pic canvas { top:0; left:auto; right:0; transform:none; width:auto; height:100%; image-rendering:auto; border-radius:50%; }
#pd-ui .gx-root.drv .gx-card.pic .l { max-width:59%; text-align:left; }
#pd-ui .pd-screen .gx-root.drv .gx-band { background:#180f16; }
.gx-root.drv .gx-what small { color:#ffd778; font-size:calc(var(--u)*13); }
.gx-name { display: flex; flex-direction: column; gap: calc(var(--u) * 3); font-weight: 600; font-size: calc(var(--u) * 12); }
.gx-name input { width: calc(var(--u) * 150); box-sizing: border-box; min-height: calc(var(--u) * 28); padding: 0 8px; border: 0; border-radius: calc(var(--u) * 4); outline: none; color: #fff; background: rgba(20,12,17,.75); box-shadow: inset 0 0 0 1px var(--ln); font: 700 calc(var(--u) * 14)/1 var(--pd-cond); }
.gx-name input:focus { box-shadow: inset 0 0 0 1.5px var(--p); }
.gx-root [hidden] { display: none !important; }
/* the first-run screens */
.gx-root.ob .gx-title { margin: 0; width: 0; }
.gx-root.ob .gx-cash { margin-left: auto; }
.gx-step { margin: 0; background: none; border: 0; border-radius: 0; color: inherit; font-family: inherit; line-height: 1.1; cursor: pointer; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: calc(var(--u) * 3); padding: calc(var(--u) * 6) calc(var(--u) * 11) 0; font-weight: 700; font-size: calc(var(--u) * 16); border-bottom: 2px solid transparent; opacity: .7; }
.gx-step small { font-size: calc(var(--u) * 11); }
.gx-step.done { color: var(--p); opacity: 1; }
.gx-step.on { opacity: 1; border-bottom-color: var(--p); }
.gx-ok { width: calc(var(--u) * 150); height: calc(var(--u) * 38); border: 0; border-radius: calc(var(--u) * 4); background: var(--p); color: #140c11 !important; font: 400 calc(var(--u) * 17)/1 var(--pd-race) !important; text-transform: uppercase; }
.gx-ok i { display: inline-block; margin-left: .4em; font-style: normal; }
.gx-ok.jiggle { animation: gx-jiggle 1.5s ease-in-out .35s infinite; }
.gx-ok.jiggle i { animation: gx-nudge 1.5s ease-in-out .35s infinite; }
@keyframes gx-jiggle { 0%, 42%, 100% { transform: none; } 6% { transform: rotate(-4deg) scale(1.07); } 12% { transform: rotate(4deg) scale(1.07); } 18% { transform: rotate(-3deg) scale(1.05); } 24% { transform: rotate(3deg) scale(1.04); } 31% { transform: rotate(-1deg); } }
@keyframes gx-nudge { 0%, 40%, 100% { transform: none; } 12%, 28% { transform: translateX(5px); } 20% { transform: none; } }
@media (prefers-reduced-motion: reduce) { .gx-ok.jiggle, .gx-ok.jiggle i { animation: none; } }
.gx-root.ob .gx-cash { display: flex; align-items: center; gap: calc(var(--u) * 12); }
.gx-why { white-space: normal; font: 700 calc(var(--u) * 13)/1.15 var(--pd-cond); opacity: .8; text-align: right; max-width: calc(var(--u) * 190); line-height: 1.15; }
.gx-ok:disabled { background: #3a2c34; color: #9a8890 !important; cursor: default; }
.gx-ob { position: absolute; left: 0; right: 0; bottom: 0; top: calc(var(--u) * 54 + var(--pad-t)); padding: calc(var(--u) * 14) calc(var(--pad-r) + var(--u) * 20) calc(var(--pad-b) + var(--u) * 10) calc(var(--pad-l) + var(--u) * 20); box-sizing: border-box; display: flex; flex-direction: column; align-items: flex-start; gap: calc(var(--u) * 12); background: #140c11 center / cover; }
.pd-screen.on .gx-ob { pointer-events: auto; }
.gx-ob h2 { margin: 0; font: 400 calc(var(--u) * 28)/1.05 var(--pd-race); }
.gx-ob[data-step=name] { padding-top: calc(var(--u) * 30); }
.gx-tagpv { position: absolute; left: calc(var(--pad-l) + var(--u) * 560); top: calc(var(--u) * 90); display: flex; flex-direction: column; align-items: center; gap: calc(var(--u) * 8); opacity: 0; transition: opacity .2s; }
.gx-tagpv.on { opacity: 1; }
.gx-tagpv small { font: 700 calc(var(--u) * 12)/1 var(--pd-cond); letter-spacing: .08em; text-transform: uppercase; opacity: .7; }
.gx-tagpv b { padding: calc(var(--u) * 5) calc(var(--u) * 12); border-radius: calc(var(--u) * 6); background: #2a1621; box-shadow: inset 0 0 0 1.5px #f48fbc; font: 700 calc(var(--u) * 20)/1 var(--pd-cond); }
.gx-tagpv i { width: 1.5px; height: calc(var(--u) * 40); background: linear-gradient(#f48fbc, transparent); }
.gx-ob p { margin: 0; font-weight: 600; font-size: calc(var(--u) * 13); opacity: .8; }
.gx-obname { width: calc(var(--u) * 440); height: calc(var(--u) * 56); box-sizing: border-box; padding: 0 calc(var(--u) * 14); border: 0; border-radius: calc(var(--u) * 4); outline: none; background: #3a2330; box-shadow: inset 0 0 0 1px var(--p); color: #fff; font: 400 calc(var(--u) * 24)/1 var(--pd-race); }
.gx-obrow { align-self: stretch; display: grid; grid-template-columns: repeat(3, 1fr); gap: calc(var(--u) * 12); }
.gx-obrow.net { grid-template-columns: 2.1fr 1fr; align-items: end; }
.gx-obsw { align-self: stretch; display: flex; align-items: center; gap: calc(var(--u) * 22); padding: calc(var(--u) * 22) calc(var(--u) * 26); border: 0; border-radius: calc(var(--u) * 6); background: rgba(32,19,27,.9); box-shadow: inset 0 0 0 1px rgba(245,169,201,.35); color: #fff9f6; text-align: left; cursor: pointer; font: inherit; pointer-events: auto; }
.gx-obsw[aria-checked="true"] { box-shadow: inset 0 0 0 1px var(--p); }
.gx-swk { flex: none; position: relative; width: calc(var(--u) * 84); height: calc(var(--u) * 44); border-radius: calc(var(--u) * 22); background: rgba(255,255,255,.18); transition: background .18s; }
.gx-swk i { position: absolute; top: calc(var(--u) * 4); left: calc(var(--u) * 4); width: calc(var(--u) * 36); height: calc(var(--u) * 36); border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.5); transition: transform .18s; }
.gx-obsw[aria-checked="true"] .gx-swk { background: #f48fbc; }
.gx-obsw[aria-checked="true"] .gx-swk i { transform: translateX(calc(var(--u) * 40)); }
.gx-swt { display: flex; flex-direction: column; gap: calc(var(--u) * 6); font-size: calc(var(--u) * 17); }
.gx-swt b { font: 400 calc(var(--u) * 36)/1 var(--pd-race); }
.gx-obcard { min-height: calc(var(--u) * 160); display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start; gap: calc(var(--u) * 6); padding: calc(var(--u) * 14); text-align: left; border: 0; border-radius: calc(var(--u) * 4); background: rgba(32,19,27,.94); box-shadow: inset 0 0 0 1px var(--ln); font-weight: 700; font-size: calc(var(--u) * 14); }
.gx-obrow .gx-obcard { background: linear-gradient(180deg, rgba(20,10,16,0) 20%, rgba(32,19,27,.96) 62%), url(assets/ui/menu/amuni.jpg) center top / cover; text-shadow: 0 1px 6px #000; }
.gx-obrow .gx-obcard:nth-child(2) { background-image: linear-gradient(180deg, rgba(20,10,16,0) 20%, rgba(32,19,27,.96) 62%), url(assets/ui/menu/missioni.jpg); }
.gx-obrow .gx-obcard:nth-child(3), .gx-obrow.net .gx-obcard:nth-child(2) { background-image: linear-gradient(180deg, rgba(20,10,16,0) 20%, rgba(32,19,27,.96) 62%), url(assets/ui/menu/garage.jpg); }
.gx-obrow.net .gx-obcard:first-child { background-image: linear-gradient(180deg, rgba(20,10,16,0) 20%, rgba(32,19,27,.96) 70%), url(assets/ui/menu/missioni.jpg); }
.gx-obcard b { font: 400 calc(var(--u) * 21)/1.1 var(--pd-race); }
.gx-obcard.big { min-height: calc(var(--u) * 210); font-size: calc(var(--u) * 19); box-shadow: inset 0 0 0 1px var(--p); }
.gx-obcard.big b { font-size: calc(var(--u) * 40); }
.gx-obcard[aria-pressed=true] { box-shadow: inset 0 0 0 2px var(--p); }
.gx-ob p.gx-rights { font-size: calc(var(--u) * 11.5); line-height: 1.35; }
.gx-priv { overflow-y: auto; min-height: 0; flex: 1 1 auto; display: flex; flex-direction: column; gap: 8px; touch-action: pan-y; }
.gx-obride { position: absolute; left: calc(var(--pad-l) + var(--u) * 20); right: calc(var(--pad-r) + var(--u) * 20); top: calc(var(--u) * 12); bottom: calc(var(--pad-b) + var(--u) * 10); display: flex; gap: calc(var(--u) * 12); }
.gx-obride.col { flex-direction: column; gap: calc(var(--u) * 10); font-weight: 700; font-size: calc(var(--u) * 15); }
.pd-screen.on .gx-obride { pointer-events: auto; }
.gx-body.gx-obpaint { gap: calc(var(--u) * 4); }
.gx-body.gx-obpaint .gx-chip { width: calc(var(--u) * 31); height: calc(var(--u) * 31); }
.gx-body.gx-obpaint .gx-sec { gap: calc(var(--u) * 3); }
.gx-body.gx-obpaint.wide { left: calc(var(--pad-l) + var(--u) * 20); }
/* the vehicle's side of the Garage: the sections stand in a column on the left, a short drawer of choices lies under the vehicle, every section laid out as a line or a tree */
.gx-root.side { --colw: calc(var(--pad-l) + var(--u) * 124); --bh: calc(var(--u) * 138 + var(--pad-b)); }
#pd-ui .pd-screen .gx-root.side .gx-top { right: auto; bottom: 0; width: var(--colw); height: auto; flex-direction: column; box-sizing: border-box; padding: var(--pad-t) 0 var(--pad-b) var(--pad-l); border-right: 1px solid var(--ln); }
.gx-root.side .gx-title { display: none; }
#pd-ui .pd-hubbed .gx-root.side .gx-top [data-gx=back] { display: none; }
#pd-ui .gx-root.side .gx-top [data-gx=back] { width: 100%; min-height: calc(var(--u) * 34); }
#pd-ui .pd-screen .gx-root.side .gx-tabs { flex: 0 0 auto; flex-direction: column; gap: calc(var(--u) * 3); padding: calc(var(--u) * 8) calc(var(--u) * 8); }
#pd-ui .pd-screen .gx-root.side .gx-tabs button { flex-direction: row; justify-content: space-between; min-height: calc(var(--u) * 42); padding: 0 calc(var(--u) * 10); border: 0; border-radius: calc(var(--u) * 5); font-size: calc(var(--u) * 16); }
#pd-ui .pd-screen .gx-root.side .gx-tabs button[aria-pressed=true] { background: #3b2431; box-shadow: inset 3px 0 0 var(--p); }
#pd-ui .pd-screen .gx-root.side .gx-cash { margin: auto 0 calc(var(--u) * 10); align-self: center; }
.gx-root.side .gx-band { left: var(--colw); height: var(--bh); }
#pd-ui .pd-screen .gx-root.side .gx-view { left: var(--colw); bottom: var(--bh); }
#pd-ui .pd-screen.pd-hubbed .gx-root.side .gx-view { top: var(--hubh); }
.gx-root.side .gx-rail { left: calc(var(--u) * 12); right: var(--pad-r); top: calc(var(--u) * 6); bottom: auto; width: auto; height: calc(var(--u) * 30); flex-direction: row; overflow-x: auto; overflow-y: hidden; touch-action: pan-x; }
.gx-root.side .gx-rail button { min-height: 0; height: calc(var(--u) * 30); white-space: nowrap; font-size: calc(var(--u) * 14); }
.gx-root.side .gx-body { left: calc(var(--u) * 12); right: var(--pad-r); top: calc(var(--u) * 42); bottom: var(--pad-b); gap: calc(var(--u) * 2); overflow: auto; touch-action: pan-x pan-y; scrollbar-width: none; }
.gx-root.side .gx-grid { display: flex; align-items: center; gap: 0; width: max-content; padding: calc(var(--u) * 3) calc(var(--u) * 2); }
.gx-root.side .gx-grid .gx-card { flex: 0 0 auto; width: calc(var(--u) * 124); height: calc(var(--u) * 70); }
.gx-root.side .gx-grid.gx-wrap { display: grid; width: auto; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); grid-auto-rows: auto; gap: calc(var(--u) * 4); padding: calc(var(--u) * 2); }
.gx-root.side .gx-grid.gx-wrap .gx-card { width: auto; height: calc(var(--u) * 52); }
.gx-root.side .gx-grid.gx-wrap .gx-link { display: none; }
.gx-root.side .gx-grid.gx-wrap .gx-card.pic.face .l { max-width: 58%; font-size: calc(var(--u) * 12); }
.gx-link { flex: 0 0 auto; width: calc(var(--u) * 18); height: 2px; background: rgba(255,249,246,.3); }
.gx-link.on { background: var(--p); }
.gx-root.side .gx-sec { flex-direction: row; align-items: center; gap: calc(var(--u) * 8); }
.gx-root.side .gx-sh { flex: 0 0 calc(var(--u) * 84); line-height: 1.1; }
.gx-root.side .gx-sn small { display: block; margin: 0; }
.gx-root.side .gx-chips { flex-wrap: nowrap; gap: calc(var(--u) * 6); }
.gx-root.side .gx-chip { flex: 0 0 auto; width: calc(var(--u) * 24); height: calc(var(--u) * 24); }
.gx-root.side .gx-tree { top: calc(var(--u) * 5); left: calc(var(--u) * 6); width: calc(var(--u) * 714); height: calc(var(--u) * 128); }
.gx-root.side .gx-node { height: calc(var(--u) * 38); }
.gx-root.side .gx-node img { width: calc(var(--u) * 58); }
.gx-root.side .gx-node small { font-size: calc(var(--u) * 11.5); }
html.pd-in-garage .tc { visibility: hidden !important; }   /* the street HUD and the touch pads belong to the street */
html.pd-in-garage-ui .pd-bar, html.pd-in-garage-ui .pd-fsbtn { visibility: hidden !important; }   /* the top bar is the whole top */
/* the stats as ticks (the owner, 5 December 2026): base, from the parts, and the preview of a node (gain cyan, loss outlined orange); big, on a faded dark panel */
.gx-sbox { box-sizing: border-box; width: 100%; max-height: 100%; overflow: hidden; display: flex; flex-direction: column; gap: calc(var(--u) * 5); padding: calc(var(--u) * 10) calc(var(--u) * 14) calc(var(--u) * 10) calc(var(--u) * 12); border-radius: calc(var(--u) * 6);
  background: linear-gradient(90deg, rgba(14,8,12,.86), rgba(14,8,12,.72) 65%, rgba(14,8,12,.35)); box-shadow: inset 0 0 0 1px rgba(255,249,246,.08); text-shadow: none; }
.gx-sbox h2 { font-size: calc(var(--u) * 22) !important; }
.gx-sbox > p { font-size: calc(var(--u) * 13.5) !important; opacity: .85; }
.gx-stats { display: grid; grid-template-columns: auto 1fr calc(var(--u) * 24); align-items: center; column-gap: calc(var(--u) * 8); row-gap: calc(var(--u) * 4); width: 100%; margin: calc(var(--u) * 2) 0; }
#pd-ui .gx-stats button { border: 0; background: none; padding: 0; margin: 0; min-height: 0; min-width: 0; box-shadow: none; text-align: left; font-weight: 700; font-size: calc(var(--u) * 14.5); line-height: 1.1; color: inherit; text-shadow: inherit; }
.pd-screen.on .gx-stats button, .pd-screen.on .gx-sline { pointer-events: auto; }
#pd-ui .gx-stats button[aria-pressed=true] { text-decoration: underline 2px var(--p); text-underline-offset: 3px; }
.gx-ticks { display: flex; gap: 2px; }
.gx-ticks i { flex: 1; height: calc(var(--u) * 9); transform: skewX(-11deg); background: rgba(255,255,255,.2); }
.gx-ticks i.b { background: linear-gradient(90deg, #e8559a, #f5a9c9); }
.gx-ticks i.p { background: #fff1c2; box-shadow: 0 0 5px rgba(255,214,120,.6); }
.gx-ticks i.g { background: #18c8ff; box-shadow: 0 0 6px rgba(24,200,255,.6); }
.gx-ticks i.l { background: transparent; box-shadow: inset 0 0 0 1.5px #ff8a3d; }
.gx-stats .d { font-weight: 700; font-size: calc(var(--u) * 14); }
.gx-stats .d.up { color: #18c8ff; } .gx-stats .d.dn { color: #ff8a3d; }
#pd-ui .gx-sline { display: flex; align-items: flex-start; gap: calc(var(--u) * 6); width: 100%; min-height: 0; margin: 0; padding: 0; border: 0; background: none; box-shadow: none; text-align: left; color: inherit; font-weight: 600; font-size: calc(var(--u) * 13.5); line-height: 1.2; }
.gx-sline b { color: #f5a9c9; } .gx-sline em { font-style: normal; opacity: .8; }
.gx-sline .pdk { font-size: calc(var(--u) * 12); }
.gx-buy .pdk, .gx-act .pdk { margin-right: .4em; }
.gx-tabs .gx-pk { align-self: center; font-size: calc(var(--u) * 13); margin: calc(var(--u) * 2) 0; }
[data-gx=back] .pdk { font-size: calc(var(--u) * 13); }
html.pd-gp [data-gx=back] .pdk + span { display: none; }
/* a part's tree: the vehicles' tree with narrower nodes, a picture of the piece (an icon for the sound parts), and the finishes under the trunk */
.gx-tree.parts { position: relative; left: 0 !important; top: 0 !important; width: calc(var(--u) * 640) !important; height: calc(var(--u) * 92) !important; flex: 0 0 auto; }
.gx-tree.parts .gx-node { width: calc(var(--u) * 120); }
.gx-tree.parts .gx-node span { font-size: calc(var(--u) * 12.5); }
.gx-tree.parts .gx-node canvas, .gx-tree.parts .gx-node .gx-ic { flex: 0 0 auto; width: calc(var(--u) * 46); height: 100%; display: block; background: #2e1e27; }
.gx-tree.parts .gx-node canvas { opacity: 0; transition: opacity .25s; } .gx-tree.parts .gx-node canvas.on { opacity: 1; }
.gx-tree.parts .gx-node .gx-ic { display: flex; align-items: center; justify-content: center; } .gx-tree.parts .gx-node .gx-ic svg { width: 78%; height: 78%; }
.gx-tree.parts .gx-node .gx-ic { position: relative; } .gx-tree.parts .gx-node .gx-ic .gx-tg { position: absolute; right: calc(var(--u) * 2); bottom: calc(var(--u) * 2); width: calc(var(--u) * 17); height: calc(var(--u) * 17); display: grid; place-items: center; border-radius: 50%; background: #120a0e; color: #fff; } .gx-tree.parts .gx-node .gx-ic .gx-tg svg { width: 76%; height: 76%; }   /* who the move hits (src/sciarra/mossi.js targetIcon) */
.gx-tree.parts .gx-node.locked canvas, .gx-tree.parts .gx-node.locked .gx-ic { filter: grayscale(1) brightness(.5); }
.gx-tree.pow .gx-node .gx-ic { flex: 0 0 auto; width: calc(var(--u) * 58); height: 100%; display: flex; align-items: center; justify-content: center; background: #2e1e27; } .gx-tree.pow .gx-node .gx-ic svg { width: 80%; height: 80%; }
.gx-tree.pow .gx-node.locked .gx-ic { filter: grayscale(1) brightness(.5); } .gx-tree.pow .gx-node[aria-pressed=true] { box-shadow: inset 0 0 0 1.5px var(--p); }
/* the finishes (design A, Riga sutta, the owner's pick of 5 Dec 2026): one line inside the band, under the tier cards; what the fitted tier allows, then each higher tier's behind a
   divider, dim and locked. Too long for the band: it scrolls sideways */
.gx-finrow { position: absolute; display: flex; align-items: center; gap: calc(var(--u) * 6); height: calc(var(--u) * 28); overflow-x: auto; overflow-y: hidden; scrollbar-width: none; touch-action: pan-x; font-weight: 700; font-size: calc(var(--u) * 12.5); white-space: nowrap; }
.gx-finrow::-webkit-scrollbar { display: none; }
.gx-finrow > span { flex: 0 0 auto; margin-right: calc(var(--u) * 2); opacity: .8; }
.gx-finrow .gx-chip { flex: 0 0 auto; width: calc(var(--u) * 24); height: calc(var(--u) * 24); }
.gx-finrow .gx-fin { flex: 0 0 auto; display: inline-flex; align-items: center; gap: calc(var(--u) * 4); height: calc(var(--u) * 24); padding: 0 calc(var(--u) * 8); border: 0; border-radius: calc(var(--u) * 4); background: #24171f; box-shadow: inset 0 0 0 1px var(--ln); font-weight: 700; font-size: calc(var(--u) * 12.5); }
.gx-finrow .gx-fin[aria-pressed=true] { background: #3b2431; box-shadow: inset 0 0 0 1.5px var(--p); }
.gx-finrow .off { opacity: .45; }
.gx-finrow .gx-lk { flex: 0 0 auto; width: calc(var(--u) * 9); height: calc(var(--u) * 11); fill: none; stroke: currentColor; stroke-width: 1.4; }
.gx-finrow .gx-chip .gx-lk { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); color: #fff; filter: drop-shadow(0 0 1px #000); }
.gx-finrow .gx-fdiv { flex: 0 0 auto; width: 1px; height: calc(var(--u) * 18); margin: 0 calc(var(--u) * 4); background: rgba(255,249,246,.22); }
.gx-finrow small { flex: 0 0 auto; font: 700 calc(var(--u) * 11)/1 var(--pd-cond); opacity: .6; }
/* Design A, Colonna (the owner's pick, 5 Dec 2026): one shell for Garage, Autista and Opzioni. A 128 wide column of rows on the left, the place in the middle with the
   name and stats over it and the actions in a column on the right, a band below with a row of underlined tabs and the tree as Targa cards (picture, name, price, numeral) */
.gx-root.side { --colw: calc(var(--pad-l) + var(--u) * 128); --bh: calc(var(--u) * 154 + var(--pad-b)); }
#pd-ui .pd-screen .gx-root.side .gx-top { width: var(--colw); padding: calc(var(--u) * 10) calc(var(--u) * 10) var(--pad-b) calc(var(--pad-l) + var(--u) * 12); background: rgba(20,12,17,.97); border-right: 1px solid rgba(255,249,246,.08); }
#pd-ui .pd-screen:not(.pd-hubbed) .gx-root.side .gx-top { padding-top: calc(var(--pad-t) + var(--u) * 10); }
#pd-ui .pd-screen .gx-root.side .gx-tabs { flex: 0 0 auto; flex-direction: column; gap: calc(var(--u) * 4); padding: 0; }
#pd-ui .pd-screen .gx-root.side .gx-tabs button { flex: 0 0 auto; flex-direction: row; justify-content: space-between; align-items: center; gap: calc(var(--u) * 6); height: calc(var(--u) * 36); min-height: 0; padding: 0 calc(var(--u) * 10); border: 0; border-radius: calc(var(--u) * 5); background: none; box-shadow: none; font: 700 calc(var(--u) * 15)/1 var(--pd-cond); opacity: .75; }
/* the driver's seven sections and two headings are taller than a phone: there the column shares out the height it has, down to 30 a row, instead of cutting the last one off */
#pd-ui .pd-screen .gx-root.side .gx-tabs.gx-headed { flex: 0 1 auto; min-height: 0; }
#pd-ui .pd-screen .gx-root.side .gx-tabs.gx-headed button { flex: 0 1 calc(var(--u) * 36); height: auto; min-height: calc(var(--u) * 30); }
#pd-ui .pd-screen .gx-root.side .gx-tabs button small { font-weight: 600; font-size: calc(var(--u) * 11); opacity: .7; }
#pd-ui .pd-screen .gx-root.side .gx-tabs button[aria-pressed=true] { background: #3b2431; box-shadow: none; opacity: 1; }
.gx-tabs .gx-grp { display: none; }
#pd-ui .gx-stats.pl { justify-content: start; }
.gx-rail .gx-rhint { margin-left: auto; align-self: center; font: 600 calc(var(--u) * 12)/1 var(--pd-cond); font-style: normal; opacity: .6; white-space: nowrap; }
#pd-ui .pd-screen .gx-root.side .gx-tabs .gx-grp { display: flex; align-items: center; flex: 0 0 auto; height: calc(var(--u) * 15); padding: 0 calc(var(--u) * 10); font: 700 calc(var(--u) * 10.5)/1 var(--pd-cond); font-style: normal; letter-spacing: .08em; text-transform: uppercase; color: #f7d9e6; opacity: .62; }
#pd-ui .pd-screen .gx-root.side .gx-tabs .gx-grp.two { height: calc(var(--u) * 27); margin-top: calc(var(--u) * 5); padding-top: calc(var(--u) * 11); border-top: 1px solid rgba(255,249,246,.14); }   /* Fiura / Jocu (the owner, 7 Dec 2026) */
#pd-ui .pd-screen.pd-hubbed .gx-root.side .gx-cash { display: none; }   /* the balance is in the menu's bar, left of Arrieri */
.pd-hubcash.neg { color: #ff5a4a; } .pd-hubcash.pop { color: #f48fbc; }
#pd-ui .pd-screen .gx-root.side .gx-view { left: var(--colw); right: 0; bottom: var(--bh); }
#pd-ui .pd-screen:not(.pd-hubbed) .gx-root.side .gx-view { top: var(--pad-t); }
#pd-ui .pd-screen .gx-root.side .gx-info { left: calc(var(--u) * 18); top: calc(var(--u) * 6); bottom: auto; width: calc(var(--u) * 252); justify-content: flex-start; gap: calc(var(--u) * 3); }
#pd-ui .pd-screen .gx-root.side.drv .gx-info { top: auto; bottom: calc(var(--u) * 10); }
#pd-ui .pd-screen .gx-root.side.drv.play .gx-info { top: calc(var(--u) * 6); bottom: auto; }   /* the fight's tabs: the stats where the Garage has them, no side views (the owner, 7 Dec 2026) */
.gx-root.play .gx-turn button { display: none; }
.gx-root.side.drv .gx-view::before { left: 0; }   /* the column is beside the view, not under it */
#pd-ui .pd-screen .gx-root.side .gx-info h2 { font: 400 calc(var(--u) * 20)/1.05 var(--pd-race); }
#pd-ui .pd-screen .gx-root.side .gx-info > .gx-what > p { font-weight: 600; font-size: calc(var(--u) * 12); line-height: 1.15; }
.gx-root.side .gx-what { display: flex; flex-direction: column; align-items: flex-start; gap: calc(var(--u) * 3); width: 100%; }
#pd-ui .pd-screen .gx-root.side .gx-side { right: calc(var(--u) * 16); top: calc(var(--u) * 8); bottom: calc(var(--u) * 8); gap: calc(var(--u) * 8); }
.gx-root.side .gx-drag { position: absolute; right: 0; bottom: 0; white-space: nowrap; }
.gx-root:not(.side) .gx-drag { display: none; }
#pd-ui .pd-screen .gx-root.side .gx-band { left: var(--colw); height: var(--bh); background: rgba(20,12,17,.96); border-top: 1px solid rgba(255,249,246,.14); }
/* the second level: underlined text tabs, LT and RT at both ends */
#pd-ui .pd-screen .gx-root.side .gx-rail { left: calc(var(--u) * 12); right: var(--pad-r); top: calc(var(--u) * 6); height: calc(var(--u) * 28); width: auto; flex-direction: row; align-items: center; gap: calc(var(--u) * 18); overflow-x: auto; overflow-y: hidden; }
#pd-ui .pd-screen .gx-root.side .gx-rail button { flex: 0 0 auto; height: calc(var(--u) * 26); min-height: 0; padding: 0; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; white-space: nowrap; font: 700 calc(var(--u) * 14)/1 var(--pd-cond); opacity: .62; }
#pd-ui .pd-screen .gx-root.side .gx-rail button[aria-pressed=true] { background: none; border-bottom-color: #f48fbc; opacity: 1; }
.gx-rail .gx-sections { display: flex; align-items: center; gap: inherit; height: 100%; min-width: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.gx-rail .gx-pk { flex: none; font-size: calc(var(--u) * 13); }
.gx-sub { flex: 0 0 auto; display: flex; align-items: center; gap: calc(var(--u) * 18); height: calc(var(--u) * 28); overflow-x: auto; scrollbar-width: none; }
.gx-sub button { flex: 0 0 auto; height: calc(var(--u) * 26); padding: 0; border: 0; border-bottom: 2px solid transparent; border-radius: 0; background: none; white-space: nowrap; font: 700 calc(var(--u) * 14)/1 var(--pd-cond); opacity: .62; }
.gx-sub button[aria-pressed=true] { border-bottom-color: #f48fbc; opacity: 1; }
#pd-ui .pd-screen .gx-root.side .gx-rail .gx-rnd { margin-left: auto; display: inline-flex; align-items: center; gap: .35em; height: calc(var(--u) * 24); padding: 0 calc(var(--u) * 8); border: 0; border-radius: calc(var(--u) * 4); background: rgba(20,12,17,.6); box-shadow: inset 0 0 0 1px var(--ln); font: 700 calc(var(--u) * 12.5)/1 var(--pd-cond); opacity: .9; }
#pd-ui .pd-screen .gx-root .gx-band > .gx-obrnd { position: absolute; z-index: 1; right: calc(var(--pad-r) + var(--u) * 20); top: calc(var(--u) * 8); display: inline-flex; align-items: center; gap: .35em; height: calc(var(--u) * 24); padding: 0 calc(var(--u) * 8); border: 0; border-radius: calc(var(--u) * 4); background: rgba(20,12,17,.6); box-shadow: inset 0 0 0 1px var(--ln); font: 700 calc(var(--u) * 12.5)/1 var(--pd-cond); opacity: .9; }
#pd-ui .pd-screen .gx-root.side .gx-body { left: calc(var(--u) * 12); top: calc(var(--u) * 40); }
#pd-ui .pd-screen .gx-root.side .gx-grid.gx-two .gx-card { height: calc(var(--u) * 50); }
/* the stats: six rows, 15 ticks each (pink yours, cyan what the node in focus would add, outlined orange what it would take) */
#pd-ui .gx-root.side .gx-sbox { width: auto; gap: calc(var(--u) * 4); padding: calc(var(--u) * 7) calc(var(--u) * 10); border-radius: calc(var(--u) * 6); background: linear-gradient(90deg, rgba(20,12,17,.72), rgba(20,12,17,.45)); box-shadow: none; }
#pd-ui .gx-root.side .gx-stats { grid-template-columns: calc(var(--u) * 56) auto calc(var(--u) * 26); column-gap: calc(var(--u) * 6); row-gap: calc(var(--u) * 3); width: auto; margin: 0; }
#pd-ui .gx-root.side .gx-stats button { font-weight: 700; font-size: calc(var(--u) * 12.5); }
#pd-ui .gx-root.side .gx-ticks { gap: calc(var(--u) * 1.5); }
#pd-ui .gx-root.side .gx-ticks i { flex: 0 0 calc(var(--u) * 6); width: calc(var(--u) * 6); height: calc(var(--u) * 10); border-radius: calc(var(--u) * 1.5); transform: none; background: rgba(255,249,246,.16); box-shadow: none; }
#pd-ui .gx-root.side .gx-ticks i.b, #pd-ui .gx-root.side .gx-ticks i.p { background: #f48fbc; }
#pd-ui .gx-root.side .gx-ticks i.g { background: #7fe3ff; }
#pd-ui .gx-root.side .gx-ticks i.l { background: transparent; box-shadow: inset 0 0 0 1.5px #ff8a3d; }
#pd-ui .gx-root.side .gx-stats .d { font-size: calc(var(--u) * 12.5); } #pd-ui .gx-root.side .gx-stats .d.up { color: #7fe3ff; }
#pd-ui .gx-root.side .gx-sline { width: calc(var(--u) * 232); font-size: calc(var(--u) * 12); line-height: 1.15; }
/* Targa: the card of every tree (Mezzi and the parts) */
.gx-root.side .gx-tree { top: calc(var(--u) * 6); left: calc(var(--u) * 12); width: calc(var(--u) * 700); height: calc(var(--u) * 142); }
.gx-root.side .gx-tree.parts { position: relative; left: 0 !important; top: 0 !important; }
.gx-root.side .gx-tree > svg path { stroke: rgba(255,249,246,.28); stroke-width: 1.3; }
.gx-root.side .gx-tree > svg path.on { stroke: var(--p); }
#pd-ui .gx-root.side .gx-node.gx-tg { gap: 0; padding: 0; align-items: stretch; overflow: hidden; border-radius: calc(var(--u) * 5); background: #24171f; box-shadow: none; outline: none; }
/* one box: the frame, the selected outline, the fit outline and the focus ring are drawn by an overlay above the picture, so they wrap the whole card */
#pd-ui .gx-root.side .gx-tg::after { content: ''; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px rgba(255,249,246,.16); pointer-events: none; z-index: 2; }
#pd-ui .gx-root.side .gx-tg > :is(img, canvas, .gx-ic) { flex: 0 0 38%; width: 38%; max-width: calc(var(--u) * 84); height: 100%; object-fit: cover; background: #2e1e27; border-radius: calc(var(--u) * 5) 0 0 calc(var(--u) * 5); }
#pd-ui .gx-root.side .gx-tg > .gx-ic { display: flex; align-items: center; justify-content: center; } #pd-ui .gx-root.side .gx-tg > .gx-ic svg { width: 80%; height: 80%; }
#pd-ui .gx-root.side .gx-tg .gx-tx { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: calc(var(--u) * 3); padding: 0 calc(var(--u) * 8); white-space: normal; }
#pd-ui .gx-root.side .gx-tg .gx-tx b { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font: 700 calc(var(--u) * 15)/1.02 var(--pd-cond); }
#pd-ui .gx-root.side .gx-tg .gx-tx small { font: 600 calc(var(--u) * 12.5)/1 var(--pd-cond); opacity: .75; }
#pd-ui .gx-root.side .gx-tg .gx-tx small.in { color: var(--p); opacity: 1; }
#pd-ui .gx-root.side .gx-tg[aria-pressed=true] { background: #3b2431; box-shadow: none; }
#pd-ui .gx-root.side .gx-tg[aria-pressed=true]::after { box-shadow: inset 0 0 0 1.5px var(--p); }
#pd-ui .gx-root.side .gx-tg.locked > :is(img, canvas, .gx-ic) { filter: grayscale(1) brightness(.5); }
#pd-ui .gx-root.side .gx-tg.locked .gx-tx { opacity: .68; }   /* .68 keeps the price line (.75 of that) above 4.5:1 on the card */
.pd-kb #pd-ui .gx-root.side .gx-tg:focus, #pd-ui.pd-kb .gx-root.side .gx-tg:focus { outline: none; }
.pd-kb #pd-ui .gx-root.side .gx-tg:focus::after, #pd-ui.pd-kb .gx-root.side .gx-tg:focus::after { box-shadow: inset 0 0 0 3px #fff; }
.pd-kb #pd-ui .gx-root.side .gx-tg[aria-pressed=true]:focus::after, #pd-ui.pd-kb .gx-root.side .gx-tg[aria-pressed=true]:focus::after { box-shadow: inset 0 0 0 1.5px var(--p), inset 0 0 0 3px #fff; }
/* Puteri: two rows on one screen, a label column, wide cards with what each one does */
.gx-root.side .gx-tree.pow { left: calc(var(--u) * 12); }
.gx-pl { position: absolute; left: 0; width: calc(var(--u) * 56); display: flex; flex-direction: column; justify-content: flex-start; gap: calc(var(--u) * 3); padding-top: calc(var(--u) * 7); color: #f7d9e6; }
/* the row label reads like the column's own labels: title case, no tracking, a quieter second line */
.gx-pl b { font: 700 calc(var(--u) * 14)/1.05 var(--pd-cond); white-space: nowrap; }
.gx-pl small { font: 600 calc(var(--u) * 11.5)/1.05 var(--pd-cond); opacity: .7; }
#pd-ui .gx-root.side .gx-tg.gx-pw > .gx-ic { flex: 0 0 calc(var(--u) * 52); width: calc(var(--u) * 52); }   /* the picture slot of a Targa card, not a small icon */
.gx-rprobe { position: absolute; left: calc(var(--colw, 0px) + var(--u) * 12); right: var(--pad-r); top: 0; height: 0; visibility: hidden; pointer-events: none; }
.gx-uprobe { position: absolute; left: 0; top: 0; width: calc(var(--u) * 100); height: 0; visibility: hidden; pointer-events: none; }
/* a Puteri card on a fixed rhythm: name at the top and price or state pinned to the bottom, so both line up across a row whatever the description's length;
   the description is two lines at most (the whole of it is in the header above when the card is chosen) */
#pd-ui .gx-root.side .gx-tg.gx-pw .gx-tx { justify-content: flex-start; gap: calc(var(--u) * 2); padding: calc(var(--u) * 7) calc(var(--u) * 8) calc(var(--u) * 7); }
#pd-ui .gx-root.side .gx-tg.gx-pw .gx-tx b { -webkit-line-clamp: 1; flex: none; line-height: 1.15; }
#pd-ui .gx-root.side .gx-tg.gx-pw .gx-tx em { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 6; overflow: hidden; flex: none; font: 500 calc(var(--u) * 12)/1.2 var(--pd-cond); font-style: normal; opacity: .78; }
#pd-ui .gx-root.side .gx-tg.gx-pw .gx-tx small { margin-top: auto; flex: none; }
/* Liveddi (the owner, 9 Dec 2026: the text spilled out, the fifth card ran off the right): a smaller picture, the level and what the next one gives on a line each, the row from the band's edge */
.gx-root.side .gx-tree.pow.mastria { left: 0; }
#pd-ui .gx-root.side .gx-tree.mastria .gx-tg.gx-pw > .gx-ic { flex: 0 0 calc(var(--u) * 40); width: calc(var(--u) * 40); } #pd-ui .gx-root.side .gx-tree.mastria .gx-tg.gx-pw > .gx-ic svg { width: 64%; height: 64%; }
#pd-ui .gx-root.side .gx-tree.mastria .gx-tg.gx-pw .gx-tx { padding: calc(var(--u) * 6) calc(var(--u) * 7); }
#pd-ui .gx-root.side .gx-tree.mastria .gx-tg.gx-pw .gx-tx b { font-size: calc(var(--u) * 14); }
#pd-ui .gx-root.side .gx-tree.mastria .gx-tg.gx-pw .gx-tx em { white-space: pre-line; }
/* Mossi: no picture column, the name across the card on up to two lines, the style and target icons small before the price */
#pd-ui .gx-root.side .gx-tree.mossi .gx-tg.gx-mv .gx-tx { gap: calc(var(--u) * 3); padding: 0 calc(var(--u) * 7); }
#pd-ui .gx-root.side .gx-tree.mossi .gx-tg.gx-mv .gx-tx b { font-size: calc(var(--u) * 13); line-height: 1; }
#pd-ui .gx-root.side .gx-tree.mossi .gx-tg.gx-mv .gx-tx small { display: flex; align-items: center; gap: calc(var(--u) * 3); white-space: nowrap; font-size: calc(var(--u) * 11.5); }
#pd-ui .gx-root.side .gx-tree.mossi .gx-tg.gx-mv .gx-mi { display: inline-flex; flex-direction: row; align-items: center; gap: calc(var(--u) * 1); flex: none; width: auto; height: auto; } #pd-ui .gx-root.side .gx-tree.mossi .gx-tg.gx-mv .gx-mi svg { display: block; flex: none; width: calc(var(--u) * 13); height: calc(var(--u) * 13); } #pd-ui .gx-root.side .gx-tree.mossi .gx-tg.gx-mv .gx-mi em { display: contents; }
#pd-ui .gx-root.side .gx-tg.gx-mv.locked .gx-mi { opacity: .7; }
/* a short screen (a phone on its side): the band of a parts tree is 18 shorter and the stats a little tighter, so the stats never run into the band (the owner, 5 Dec 2026) */
/* In portrait the three branches run down the screen. The same buttons
   keep their focus on rotation and navigation reads the live rectangles. */
.gx-tree .gx-vertical { display: none; }
@media (max-aspect-ratio: 4/5) {
  #pd-ui .gx-root.side[data-step="1"] {
    --u: min(calc(var(--vw) * 100 / 410), calc(var(--vh) * 100 / 740), 1.45px);
    --colw: calc(var(--pad-l) + var(--u) * 105);
    --bh: calc(var(--u) * 292 + var(--pad-b));
  }
  #pd-ui .pd-screen .gx-root.side[data-step="1"] .gx-top { bottom: var(--bh); padding-inline: calc(var(--u) * 5); }
  #pd-ui .pd-screen .gx-root.side[data-step="1"] .gx-band { left: 0; }
  #pd-ui .gx-root.side[data-step="1"] .gx-tree {
    left: calc(50% - var(--u) * 195); width: calc(var(--u) * 390); height: calc(var(--u) * 276);
  }
  #pd-ui .gx-root.side[data-step="1"] .gx-tree > svg:first-child { display: none; }
  .gx-tree .gx-vertical { display: block; }
  #pd-ui .gx-root.side[data-step="1"] .gx-node {
    left: var(--gx-x) !important; top: var(--gx-y) !important; height: calc(var(--u) * 48) !important;
  }
  #pd-ui .gx-root.side[data-step="1"] .gx-tg .gx-tx { padding-inline: calc(var(--u) * 4); }
}
@media (max-height: 460px) {
  .gx-root.side[data-step="2"] .gx-grid.gx-wrap .gx-card { height: calc(var(--u) * 42); }
  .gx-root.side[data-step="2"]:not(:has(.gx-tree.pow)) { --bh: calc(var(--u) * 136 + var(--pad-b)); }   /* not Puteri: no stats there, and its cards are taller */
  #pd-ui .pd-screen .gx-root.side .gx-stats { row-gap: calc(var(--u) * 2); }
  #pd-ui .pd-screen .gx-root.side .gx-info { top: calc(var(--u) * 4); }
}
/* the trees stand still: no drag, no flick (the owner, 9 Dec 2026); a tree too big for its room is drawn smaller instead (fitTrees) */
#pd-ui .gx-root .gx-body.gx-still { overflow: hidden !important; touch-action: manipulation !important; }
.gx-tree { touch-action: manipulation; }
/* a tile of something to buy, pressed once: the picture goes, the tile turns pink and says Tap again to buy with the price (or what is missing, or what to buy first: a dark tile with a pink ring) */
.gx-tg .ar, .gx-card .ar { display: none; }
.gx-tg .ar, .gx-card .ar { flex-direction: column; align-items: center; justify-content: center; gap: calc(var(--u) * 1); text-align: center; color: #140c11; }
.gx-tg .ar i, .gx-card .ar i { white-space: normal; font: 700 calc(var(--u) * 11.5)/1.05 var(--pd-cond); font-style: normal; }
.gx-tg .ar u, .gx-card .ar u { font: 700 calc(var(--u) * 15)/1.05 var(--pd-cond); text-decoration: none; }
#pd-ui .gx-root.side .gx-node.gx-tg.armed { background: var(--p); }
#pd-ui .gx-root.side .gx-node.gx-tg.armed.no { background: #3b2431; }
#pd-ui .gx-root.side .gx-node.gx-tg.armed::after { box-shadow: inset 0 0 0 2px #fff; }
#pd-ui .gx-root.side .gx-node.gx-tg.armed.no::after { box-shadow: inset 0 0 0 2px var(--p); }
#pd-ui .gx-root.side .gx-node.gx-tg.armed > :is(img, canvas, .gx-ic) { display: none; }
#pd-ui .gx-root.side .gx-node.gx-tg.armed .gx-tx > :not(.ar) { display: none; }
#pd-ui .gx-root.side .gx-node.gx-tg.armed .gx-tx { align-items: center; justify-content: center; text-align: center; gap: 0; padding: 0 calc(var(--u) * 5); }
#pd-ui .gx-root.side .gx-node.gx-tg.armed .ar { display: flex; }
.gx-root .gx-card.armed { background: var(--p); box-shadow: inset 0 0 0 2px #fff; justify-content: center; align-items: center; }
.gx-root .gx-card.armed.no { background: #3b2431; box-shadow: inset 0 0 0 2px var(--p); }
.gx-root .gx-card.armed > :not(.ar) { display: none; }
.gx-root .gx-card.armed .ar { display: flex; }
.gx-tg.armed.no .ar, .gx-card.armed.no .ar { color: #fff9f6; }
.gx-tg.armed.no .ar u, .gx-card.armed.no .ar u { color: var(--p); }
.gx-tg.gx-nope, .gx-card.gx-nope { animation: gx-shake .5s ease-in-out; }
@media (prefers-reduced-motion: reduce) { .gx-tg.gx-nope, .gx-card.gx-nope { animation: none; } }
/* on the Arrotino's list: a badge and the old price struck through */
.gx-tg .gx-off, .gx-card .gx-off { position: absolute; top: calc(var(--u) * 3); right: calc(var(--u) * 3); z-index: 3; height: calc(var(--u) * 14); padding: 0 calc(var(--u) * 5); border-radius: calc(var(--u) * 7); background: #ffd23f; color: #140c11; font: 800 calc(var(--u) * 10)/calc(var(--u) * 14) var(--pd-cond); font-style: normal; pointer-events: none; }
.gx-tg.armed :is(.gx-off, .gx-was), .gx-card.armed .gx-off { display: none; }
.gx-tg .gx-off { right: auto; left: calc(var(--u) * 3); }
.gx-tg .gx-was { position: absolute; left: calc(var(--u) * 3); bottom: calc(var(--u) * 3); z-index: 3; padding: 0 calc(var(--u) * 4); border-radius: calc(var(--u) * 4); background: rgba(20,12,17,.88); color: #fff9f6; font: 700 calc(var(--u) * 9.5)/calc(var(--u) * 13) var(--pd-cond); font-style: normal; text-decoration: line-through; pointer-events: none; }
.gx-card .gx-tag s { opacity: .65; margin-right: .25em; }
/* Keep the full upgrade tree on screen. Only independent options form a strip. */
.gx-root.side .gx-body.gx-strip { scroll-snap-type:x proximity; overscroll-behavior-x:contain; scrollbar-width:thin; scrollbar-color:var(--p) transparent; }
.gx-root.side .gx-strip .gx-grid { gap:calc(var(--u) * 7); padding:calc(var(--u) * 6); }
.gx-root.side .gx-strip .gx-card { scroll-snap-align:center; border-radius:calc(var(--u)*10); background:#31212d; }
.gx-root.side .gx-strip .gx-card[aria-pressed=true] { background:#5b2842; box-shadow:inset 0 0 0 2px var(--p); }
.gx-root.side .gx-strip .gx-card.pic .l { background:#1c0f1ad9; padding:.17em .4em; border-radius:.3em; }
.gx-root.side .gx-strip .gx-card:is(:focus-visible,.gx-trying),
.gx-root.side .gx-chip.gx-trying { outline:2px solid #ffda71; outline-offset:1px; }
#pd-ui .gx-root.side .gx-tg[aria-pressed=true]:not(.armed)::after { box-shadow:inset 0 0 0 2px var(--p); }
#pd-ui .gx-root.side .gx-tg:not(.armed):focus-visible::after { box-shadow:inset 0 0 0 2px #ffda71; }
#pd-ui .gx-root.side .gx-tg:not(.armed):focus-visible .gx-tx b { color:#ffda71; }
@media (prefers-reduced-motion:no-preference) {
  .gx-root.side .gx-strip .gx-card, .gx-root.side .gx-tg img { transition:transform .14s ease-out; }
  .gx-root.side .gx-strip .gx-card:is(:focus-visible,.gx-trying) { transform:translateY(calc(var(--u)*-3)); }
  .gx-root.side .gx-tg:not(.armed):focus-visible img { transform:scale(1.07); }
}

`;

// camera focus for the category being browsed: where to look from
const FOCUS = {
  wheels: { mode: 'side', d: 5.4, h: 1.1, ly: 0.4 }, stance: { mode: 'side', d: 5.2, h: 0.8, ly: 0.4 }, trim: { mode: 'orbit', d: 6.4, h: 1.7, ly: 0.7 },
  spoiler: { mode: 'rear', d: 5.6, h: 1.9, ly: 0.9 }, exhaust: { mode: 'rear', d: 5.0, h: 1.0, ly: 0.45 }, extra: { mode: 'rear', d: 6.4, h: 2.4, ly: 1.0 }, upgrade: { mode: 'orbit', d: 7.4, h: 2.3, ly: 0.9 },
  line: { mode: 'front', d: 7.4, h: 2.3, ly: 1.4 },   // the bus's board, above the windscreen
  driver: { mode: 'orbit', d: 4.6, h: 2.3, ly: 1.2 }, stickers: { mode: 'side', d: 5.6, h: 1.4, ly: 0.7 }, neon: { mode: 'orbit', d: 5.8, h: 0.9, ly: 0.2 }, horn: { mode: 'orbit', d: 7, h: 2.2, ly: 0.7 },
};

// the tabs along the top: the vehicles, then the parts in four groups ('paint' is the colour screen)
const GROUPS = [['mezzi', 'gMezzi'], ['stile', 'gStile', ['line', 'rims', 'stance', 'chrome', 'exhaust', 'spoiler', 'neon', 'stickers']], ['sono', 'gSono', ['horn', 'sub']], ['roba', 'gRoba', ['roof', 'load', 'box', 'screen']], ['poteri', 'gPoteri', ['swim', 'fly']]];
export function missingPartHint(i) {
  const missing = nextMissingPart(garage);
  if (!missing) return '';
  const { part, option, vehicle } = missing;
  const group = GROUPS.find(g => g[2]?.includes(part));
  if (!group) return '';
  const name = i === 0 ? 'name_it' : 'name_en';
  return [SHORT[vehicle.id]?.[i] || vehicle[name], S[group[1]][i], option[name]].join(' → ');
}

// the swatch of a colour finish (src/garage/garage.js TREES fin); finishes without one (sticker designs, horn tunes) are named buttons
const FIN_SW = { rims: { neri: '#1b1b20', bianchi: '#f2f0ea', cromati: '#c9ced4', rosa: '#f08cb4', oro: '#c9a23a' }, chrome: { cromo: '#c9ced4', nero: '#1b1b20', rosa: '#f08cb4', oro: '#c9a23a' } };
// the parts that make a sound and show little or nothing: an icon whose waves grow with the tier, in place of a picture
const ICON_PART = { horn: 'M7 13h6l13-8v22l-13-8H7z', sub: 'M6 5h22v22H6zM17 20.5a5.5 5.5 0 1 0 0-.01M17 10.5a1.6 1.6 0 1 0 0-.01' };
const partIcon = (pid, tier) => `<svg viewBox="0 0 52 32" aria-hidden="true"><path d="${ICON_PART[pid]}" fill="${pid === 'horn' ? '#f5a9c9' : 'none'}" stroke="#f5a9c9" stroke-width="2" stroke-linejoin="round"/>${[0, 1, 2, 3].map(k => `<path d="M${32 + k * 5} ${11 - k * 2.2}q${3.5 + k * 1.2} ${5 + k * 2.2} 0 ${10 + k * 4.4}" fill="none" stroke="${k < tier ? '#fff' : 'rgba(255,255,255,.18)'}" stroke-width="2" stroke-linecap="round"/>`).join('')}</svg>`;
// the view each tree's pictures are taken from (src/garage/garage-scene.js TVIEW)
const POW_NAME = { galleggianti: ['Galleggianti', 'Floats'], ali: ['Ali', 'Wings'] };
const POW_ICON = (() => {
  const sv = b => `<svg viewBox="0 0 48 32" aria-hidden="true" fill="none" stroke="#f5a9c9" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
  return {
    nianti: sv('<circle cx="24" cy="16" r="9" opacity=".5"/><path d="M17.5 22.5l13-13" opacity=".5"/>'),
    swim: sv('<path d="M10 19h28l-5 6H15z" fill="#f5a9c9" stroke="none"/><path d="M22 19V9l8 7h-8"/><path d="M5 28q4.5-3 9 0t9 0 9 0 9 0" stroke="#fff"/>'),
    fly: sv('<path d="M24 19C17 9 9 8 4 10c5 1 9 4 11 9zM24 19c7-10 15-11 20-9-5 1-9 4-11 9z" fill="#f5a9c9" stroke="none"/><path d="M24 13v10" stroke="#fff"/>'),
  };
})();
const TVIEW_OF = { rims: 'rims', stance: 'stance', chrome: 'chrome', exhaust: 'exhaust', spoiler: 'spoiler', neon: 'neon', stickers: 'stickers', roof: 'top', load: 'top', box: 'top', screen: 'top' };
const FOCUS_OF = { line: 'line', paint: 'paint', rims: 'wheels', stance: 'stance', chrome: 'trim', exhaust: 'exhaust', spoiler: 'spoiler', neon: 'neon', stickers: 'stickers', horn: 'horn', sub: 'extra', roof: 'extra', load: 'extra', box: 'extra', screen: 'extra', swim: 'upgrade', fly: 'upgrade' };
// the tree: where each vehicle stands in the band (column and row of the 700 x 142 drawing, see paintTree) and which one it hangs from
const TREE = Object.fromEntries(Object.entries({ calessino: [0, 1], lapa50: [1, 0], motorino: [1, 1], tascia: [1, 2], cassone: [2, 0], camion: [3, 0], autobus: [4, 0], vespa: [2, 1], scooterone: [3, 1] }).map(([id, at]) => [id, VEHICLE_FROM[id] ? [...at, VEHICLE_FROM[id]] : at]));   // where each sits (column, row) and the one it opens from (src/garage/garage.js)   // autobus after the camion (the owner, 5 December 2026)
// the numeral in a Targa card's corner: a dash for stock (or the first column), then the tier
// a tree's line from one card's right edge to the next one's left, with rounded elbows halfway
const wire = (x1, y1, x2, y2, on) => {
  const m = (x1 + x2) / 2, s = Math.sign(y2 - y1), r = Math.min(6, Math.abs(y2 - y1) / 2, (x2 - x1) / 2);
  const d = !s ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}H${m - r}Q${m} ${y1} ${m} ${y1 + s * r}V${y2 - s * r}Q${m} ${y2} ${m + r} ${y2}H${x2}`;
  return `<path class="${on ? 'on' : ''}" d="${d}"/>`;
};
// vehicles open in order along the tree: the one it hangs from must be yours first (what is already yours stays yours)
const lockedBy = id => { const from = (TREE[id] || [])[2];   // (a vehicle with no slot in the tree yet, the lorry: nothing locks it)
  return from && !garage.ownsVehicle(id) && !garage.ownsVehicle(from) ? from : null; };
// the driver's sections, by tab: [id, name, kind, field]
const DRAIL = {
  body: [['build', 'sBody', 'build'], ['skin', 'sSkin', 'col', 'skin'], ['eye', 'sEye', 'col', 'eye']],
  ink: [['suit', 'suit', 'suit'], ...tattoos.map(k => [k, k, 'pic', k])],
  hair: [['hair', 'sHair', 'pic', 'hair'], ['hairCol', 'sHairCol', 'col', 'hairCol'], ['beard', 'sBeard', 'pic', 'beard']],
  head: [['glasses', 'sGlasses', 'pic', 'glasses'], ['hat', 'sHat', 'pic', 'hat'], ['hatCol', 'sHatCol', 'col', 'hatCol'], ['earring', 'sExtra', 'features']],
  mossi: [['m0', 'tMossi', 'moves']],
  mastria: [['kmanu', 'tMastria', 'tree']],   // the skill tree (src/sciarra/skills.js): the sections are its four branches   // the Sciarra moves (src/sciarra/mossi.js): the sections are the four slots, m0 to m3 (paintBand)
  clothes: [['top', 'sTop', 'pic', 'top'], ['topCol', 'sTopCol', 'col', 'topCol'], ['bottom', 'sBottom', 'pic', 'bottom'], ['botCol', 'sBotCol', 'col', 'botCol'], ['shoes', 'sShoes', 'pic', 'shoes'], ['shoeCol', 'sShoeCol', 'col', 'shoeCol'], ['extra', 'sExtra', 'extra']],
};
// ---- the first-run screens: five choices, one screen each (name, driver, vehicle, radio, online), a choice needed on every one ----
const OB_KEY = 'palermoDrive.onboard.v1';
export const onboardDone = () => { try { return localStorage.getItem(OB_KEY) === '1'; } catch (e) { return true; } };
const OB_STEPS = ['name', 'driver', 'vehicle', 'radio', 'online'];
const OB_GIFTS = [['horn', 'tarantella', ['Clacson Tarantella', 'Tarantella horn']], ['neon', 'rosa', ['Neon rosa', 'Pink neon']], ['stickers', 'trinacria', ['Trinacria', 'Trinacria']], ['rims', 'rosa', ['Cerchi rosa', 'Pink rims']]];
const OB_ART = { name: 'autista', radio: 'amuni', online: 'missioni' };

export function setupGarageUI({ screen, button, scene, getLang, onExit, radio }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const root = screen.querySelector('.gx-root'), card = screen.querySelector('.pd-garage');
  // the vehicle is framed in the middle of the screen, between the top bar and the band
  scene.setPanel(() => {
    const t = root.querySelector('.gx-top'), d = root.querySelector('.gx-band'), v = root.querySelector('.gx-view'), i = root.querySelector('.gx-info'), side = root.classList.contains('side');
    // left: the section column and the stats beside the vehicle, so it stands to their right (the owner, 5 December 2026)
    // The stats sit above the turntable on an upright phone.
    if (side && v && i && d && root.dataset.step === '1' && vp.w * 5 <= vp.h * 4)
      return { upright: true, top: (v.offsetTop + i.offsetTop + i.offsetHeight) * vp.z, bottom: d.offsetHeight * vp.z, left: v.offsetLeft * vp.z };
    return t && d ? { top: (t.offsetTop + (side ? 0 : t.offsetHeight)) * vp.z, bottom: d.offsetHeight * vp.z, left: side && v && i ? (v.offsetLeft + i.offsetLeft + i.offsetWidth) * vp.z : 0 } : 0;
  });
  scene.setInput(screen, card);                          // drag to turn round the vehicle, pinch or wheel to zoom; not over the bar, the band or the buttons
  button.hidden = false;
  let wantDriver = false, fromMenu = false, wantOb = null, ob = null;   // ob: the first-run screens, while they run
  const Q = new URLSearchParams(location.search);   // test links: ?ui=garage&gveh=vespa&gstep=2&gcat=neon
  let step = 1, sel = garage.type, group = 'stile', cat = 'paint', pending = null, hv = null, popT = 0, entered = false, statFocus = null, lastAuto = null;
  const D = { klook: null, mlook: null, mlookAt: '', dc: null, M: null, spec: null, tab: 'body', rail: 'build', face: 0, ver: 0 };   // the driver screen: the composer (loaded on first use), its manifest, the options being edited
  const li = () => getLang() === 'it' ? 0 : 1;
  const tr = k => S[k][li()];
  const inkLabels = {none:'Nessuno', anchor:'Ancora', heart:'Cuore', bolt:'Fulmine', star:'Stella', skull:'Teschio', tribal:'Tribale'};
  const driverLabel = o => D.tab === 'ink' && !li() && inkLabels[o.id] || o.name[li()];
  const nm = o => li() === 0 ? o.name_it : o.name_en;
  const baseName = v => nm(v);
  const shortName = v => (SHORT[v.id] ? SHORT[v.id][li()] : nm(v));

  root.innerHTML = '<div class="gx-top"><button data-nav data-gx="back" type="button"><i class="pdk" data-k="B"></i><span>‹</span></button><h2 class="gx-title"></h2><div class="gx-tabs"></div><div class="gx-cash"></div></div>'
    + '<div class="gx-view"><div class="gx-turn" hidden><button class="l" data-nav data-gx="turn:-1" type="button">‹</button><button class="r" data-nav data-gx="turn:1" type="button">›</button></div>'
    + '<div class="gx-info"><div class="gx-what"></div><div class="gx-name" hidden><label for="gx-name-in"></label><input id="gx-name-in" type="text" maxlength="16" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done"></div></div><div class="gx-side"><div class="gx-sx"></div><div class="gx-pay"></div><span class="gx-hint gx-drag"></span></div></div>'
    + '<div class="gx-band"></div><div class="gx-ob" hidden></div><i class="gx-uprobe" aria-hidden="true"></i><i class="gx-rprobe" aria-hidden="true"></i>';
  const $ = q => root.querySelector(q);
  const elTitle = $('.gx-title'), elTabs = $('.gx-tabs'), elCash = $('.gx-cash'), elTurn = $('.gx-turn'), elWhat = $('.gx-what'), elName = $('.gx-name'), elNameIn = $('.gx-name input'), elPay = $('.gx-pay'), elInfo = $('.gx-info'), elSide = $('.gx-sx'), elBand = $('.gx-band'), elOb = $('.gx-ob');
  // the player's name (driver screen only): a plain text field, saved on every change. Its keys must not reach the driving shortcuts (W A S D, B, V, digits...): the shell (src/ui/ui.js) lets text fields type, and we stop the rest here.
  elNameIn.addEventListener('input', () => { const c = cleanName(elNameIn.value); if (c !== readName()) writeName(c); });
  elNameIn.addEventListener('change', () => { elNameIn.value = readName(); });
  elNameIn.addEventListener('blur', () => { elNameIn.value = readName(); });
  elNameIn.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); elNameIn.blur(); } });
  elNameIn.addEventListener('keypress', e => e.stopPropagation());

  // ---- what is shown on the vehicle: the base you browse, its saved setup, then the option you clicked (pending) and the one under the pointer / focus (hv) ----
  function previewLook() {
    if (step === 3) return garage.lookOf('calessino');   // the driver sits in a lapa
    const l = garage.lookOf(sel);
    if (step === 2 || step === 4) for (const o of [pending, hv]) {
      if (!o) continue;
      if (o.k === 'liv') { l.livery = o.id; continue; }
      let id = o.id;
      if (o.k === 'node') id = o.id ? nodeLook(sel, o.part, o.id, garage.finPick(o.part, sel)) : '';   // an upgrade: what it draws with the finish last picked
      else if (o.k === 'fin') { const n = garage.nodeOf(o.part, sel); if (!n || !nodeFinishes(o.part, n, sel).includes(o.id)) continue; }   // a finish shows only on a node that takes it
      if (id) l.parts[o.part] = id; else delete l.parts[o.part];
    }
    return l;
  }
  function showPreview() {
    scene.setFocus(step === 2 || step === 4 ? FOCUS[FOCUS_OF[cat]] : step === 3 ? FOCUS.driver : null);
    scene.setLook(previewLook());
  }

  // ---- small renderers ----
  function keep(fn) {   // run a repaint and put the focus back on the same control
    const a = document.activeElement, fk = a && root.contains(a) ? a.dataset.gx : null;
    const sc = q => elBand.querySelector(q)?.scrollTop || 0, y = sc('.gx-body'), x = elBand.querySelector('.gx-strip')?.scrollLeft || 0, r = sc('.gx-rail'), key = elBand.dataset.key;
    fn();
    if (elBand.dataset.key === key) { const b = elBand.querySelector('.gx-body'); if (b) { b.scrollTop = y; if (b.classList.contains('gx-strip')) b.scrollLeft = x; } }
    const rl = elBand.querySelector('.gx-rail'); if (rl) rl.scrollTop = r;
    if (fk) { const el = [...root.querySelectorAll('[data-gx]')].find(e => e.dataset.gx === fk); if (el && el !== document.activeElement) { quiet = true; el.focus({ preventScroll: true }); quiet = false; } }
  }
  const partsOf = (g, id) => (GROUPS.find(x => x[0] === g)[2] || []).filter(p => partOpts(p, id).length);
  const catsOf = (g, id) => (g === 'stile' ? ['paint', ...partsOf(g, id)] : partsOf(g, id));
  const groupsOf = id => GROUPS.filter(g => g[0] === 'mezzi' || catsOf(g[0], id).length);
  function countOf(g) {   // how much of it is yours, of all there is for this vehicle
    const on = step === 1 ? garage.type : sel;
    const all = g === 'mezzi' ? VEHICLES.map(v => garage.ownsVehicle(v.id)) : GROUPS.find(x => x[0] === g)[2].filter(p => partOpts(p, on).length).flatMap(p => (TREES[p] ? treeNodes(p, on).map(n => garage.ownsNode(p, n.id)) : partOpts(p, on).filter(o => o.price > 0).map(o => garage.ownsPart(p, o.id))));   // (11 Dec 2026: the lapa's Roba read 6/10 with everything bought, the other four being the bikes')
    return `${all.filter(Boolean).length}/${all.length}`;
  }
  const at = n => `calc(var(--u) * ${n})`;
  // the width a tree has in drawing pixels: a probe from 12 right of the column to the right safe area (a phone's notch), measured against one 100 wide, so zoom needs no arithmetic
  const bandRoom = () => { const u = (root.querySelector('.gx-uprobe')?.getBoundingClientRect().width || 0) / 100, w = root.querySelector('.gx-rprobe')?.getBoundingClientRect().width || 0; return u && w ? Math.min(700, w / u - 6) : 690; };
  // a Targa card (Design A): the picture on the left, the name and the price or state, the numeral in the corner
  const targa = ({ key, x, y, w, h, pic, name, tag, tagIn, desc, pressed, locked, fit, cls = '', pre = '', position = '' }) => {
    const bi = buyInfo(key), off = offOn(bi);   // (the Arrotino's: a badge and the old price struck through, both on the picture)
    return `<button class="gx-node gx-tg${cls}${locked ? ' locked' : ''}${fit ? ' fit' : ''}${bi ? armCls(key, bi) : ''}" data-nav data-gx="${key}" aria-pressed="${pressed}" style="left:${at(x)};top:${at(y)};width:${at(w)};height:${at(h)}${position}" type="button">${pic}<span class="gx-tx"><b>${esc(name)}</b>${desc !== undefined ? `<em>${esc(desc)}</em>` : ''}<small${tagIn ? ' class="in"' : ''}>${pre}${tagIn && tag ? '✓ ' : ''}${esc(tag)}</small>${bi ? armHtml(key, bi) : ''}</span>${off ? `<i class="gx-off">-50%</i><i class="gx-was">${eur(garage.listPrice(bi.sale, sel))}</i>` : ''}</button>`;
  };
  const tabBtn = (key, label, on, small) => `<button data-nav data-gx="${key}" aria-pressed="${on}" type="button"><span>${esc(label)}</span>${small ? `<small>${small}</small>` : ''}</button>`;
  function paintTop() {
    root.classList.toggle('ob', !!ob);
    if (ob) {
      const id = OB_STEPS[ob.i];
      elTitle.textContent = ''; elCash.textContent = '';
      elTabs.innerHTML = ob.steps.map((s, j) => `<button class="gx-step${s === ob.i ? ' on' : ''}${obDone(s) ? ' done' : ''}" data-nav data-gx="obstep:${s}" type="button"${s === ob.i ? ' aria-current="step"' : ''}><span>${esc(tr('ob_' + OB_STEPS[s]))}</span><small>${obDone(s) ? '✓' : j + 1}</small></button>`).join('');
      // Amunì only on the press that starts the game (every other step done); Avanti before that. Grey says why beside it.
      const last = ob.steps.every(s => s === ob.i || obDone(s));
      elCash.innerHTML = `${ob.chosen[id] ? '' : `<span class="gx-why">${esc(tr(id === 'name' ? 'obWhyName' : 'obWhy'))}</span>`}<button class="gx-ok" data-nav data-gx="obok" type="button"${ob.chosen[id] ? '' : ' disabled'}>${esc(last ? tr('obGo') : tr('obKeep'))}<i aria-hidden="true">→</i></button>`;
      elCash.querySelector('.gx-ok').classList.toggle('jiggle', !!ob.chosen[id] && !ob.kept[id]);
      return;
    }
    elTitle.textContent = step === 3 ? tr('driverBtn') : 'Garage';
    elCash.textContent = popT > 0 ? popMsg : eur(garage.cash); elCash.classList.toggle('neg', garage.cash < 0); elCash.classList.toggle('pop', popT > 0);
    elTabs.classList.toggle('gx-headed', step === 3);   // with the headings among the tabs
    elTabs.innerHTML = step === 3 ? DTABS.map(([id, k]) => (id === 'body' ? `<i class="gx-grp">${esc(tr('gLook'))}</i>` : id === 'mossi' ? `<i class="gx-grp two">${esc(tr('gPlay'))}</i>` : '')
        + tabBtn('dtab:' + id, tr(k), D.tab === id, id === 'mossi' ? `${POOL.filter(mossi.owns).length}/${POOL.length}` : id === 'mastria' ? `${skills.bought()}/${skills.total()}` : '')).join('')
      : groupsOf(step === 1 ? garage.type : sel).map(([id, k]) => tabBtn('tab:' + id, tr(k), id === (step === 1 ? 'mezzi' : group), countOf(id))).join('');
    if (!root.classList.contains('side')) { elTabs.insertAdjacentHTML('afterbegin', '<i class="pdk gx-pk" data-k="LT"></i>'); elTabs.insertAdjacentHTML('beforeend', '<i class="pdk gx-pk" data-k="RT"></i>'); }   // LT and RT turn these tabs (src/ui/gamepad.js tabStep)
    const hc = root.closest('.pd-hubbed') && document.querySelector('.pd-hubbar.on .pd-hubcash');   // the balance sits in the menu's bar, left of Arrieri
    if (hc) { hc.textContent = elCash.textContent; hc.classList.toggle('neg', garage.cash < 0); hc.classList.toggle('pop', popT > 0); }
    if (lastCash !== null && garage.cash < lastCash) spentFx(lastCash - garage.cash, hc && hc.getClientRects().length ? hc : elCash);
    lastCash = garage.cash;
  }
  // what a purchase cost (the owner, 9 Dec 2026): a small −€ xx,xx under the balance slides down and fades. Every way of spending in here goes
  // through paintTop (parts, vehicles, moves, stats, stickers), so it watches the balance rather than each shop.
  let lastCash = null;
  function spentFx(amount, at) {
    const r = at.getBoundingClientRect(); if (!r.width) return;
    const el = document.createElement('div'); el.className = 'gx-spent'; el.textContent = eur(-amount);
    el.style.fontSize = (parseFloat(getComputedStyle(at).fontSize) * 0.7).toFixed(1) + 'px'; el.style.right = Math.round(innerWidth - r.right) + 'px'; el.style.top = Math.round(r.bottom + 2) + 'px';
    document.body.appendChild(el); el.addEventListener('animationend', () => el.remove());
  }
  // the six stats as tick bars: the base's own, what its fitted parts add, and the change a previewed node would make (over = { part, id })
  const num = n => (Math.round(n * 10) / 10).toLocaleString(li() ? 'en' : 'it'), pct = x => Math.round(x * 100) + '%';
  function statBars(type, over, explain) {
    const now = garage.statsOf(type), nxt = over ? garage.statsOf(type, over) : now;
    let auto = null, big = 0;
    const rows = now.map((r, i) => {
      const e0 = Math.max(0, Math.min(STAT_TICKS, r.base + r.bonus)), e1 = Math.max(0, Math.min(STAT_TICKS, r.base + nxt[i].bonus)), b = Math.min(r.base, e0);
      let d = e1 - e0;
      if (Math.abs(d) < 0.05) d = 0;
      if (Math.abs(d) > big) { big = Math.abs(d); auto = r.stat.id; }
      // a tick can be part full (past the cap the parts add fractions): pink what stays, cyan what is gained, orange what is lost
      const lo = Math.min(e0, e1), hi = Math.max(e0, e1), cut = x => Math.max(0, Math.min(1, x));
      let ticks = '';
      for (let j = 0; j < STAT_TICKS; j++) {
        const p = cut(lo - j), q = cut(hi - j);
        if (p >= 1) ticks += `<i class="${j < b ? 'b' : 'p'}"></i>`;
        else if (p <= 0 && q <= 0) ticks += '<i></i>';
        else if (p <= 0 && q >= 1) ticks += `<i class="${d > 0 ? 'g' : 'l'}"></i>`;
        else ticks += `<i style="background:linear-gradient(90deg,#f48fbc ${pct(p)},${d > 0 ? '#7fe3ff' : '#ff8a3d'} ${pct(p)} ${pct(q)},rgba(255,249,246,.16) ${pct(q)})"></i>`;
      }
      return { r, d, ticks };
    });
    const focus = statFocus || (explain ? auto : null);
    const html = rows.map(({ r, d, ticks }) => `<button data-nav data-gx="stat:${r.stat.id}" aria-pressed="${focus === r.stat.id}" type="button">${esc(nm(r.stat))}</button><span class="gx-ticks">${ticks}</span><span class="d${d > 0 ? ' up' : d < 0 ? ' dn' : ''}">${d ? (d > 0 ? '+' : '') + num(d) : ''}</span>`).join('');
    let line = `<button class="gx-sline" data-nav data-gx="statnext" type="button"><i class="pdk" data-k="X"></i><span>${esc(tr('statHint'))}</span></button>`;
    if (focus) {
      const k = rows.findIndex(x => x.r.stat.id === focus), { r, d } = rows[k], s = r.stat, what = li() === 0 ? s.what_it : s.what_en;
      const pc = n => `${n > 0 ? '+' : ''}${num(n * s.per)}% ${what}`;
      const eff = d ? `${tr('withThis')}: ${pc(d)}` : r.bonus ? `${r.bonus > 0 ? '+' : ''}${num(r.bonus)} ${tr('ticks')}: ${pc(r.bonus)}` : `${pc(1)} ${tr('perTick')}`;
      line = `<button class="gx-sline" data-nav data-gx="statnext" type="button"><i class="pdk" data-k="X"></i><span><b>${esc(nm(s))}:</b> ${esc(li() === 0 ? s.line_it : s.line_en)} <em>${esc(eff)}.</em></span></button>`;
    }
    lastAuto = auto;
    return `<div class="gx-stats">${html}</div>${line}`;
  }
  // the player's five Sciarra stats in the same panel (the owner, 7 Dec 2026: "it should look identical as the drive stats"): a tick a level, cyan the level that preview would buy
  function playerBars(preview) {
    const lv = skills.levels(), N = skills.MAX_LEVEL, L = li();
    const auto = preview || null, focus = statFocus && skills.stat(statFocus) ? statFocus : auto;
    const html = skills.STATS.map(s => {
      const n = lv[s.id], d = preview === s.id && n < N ? 1 : 0;
      let t = ''; for (let j = 0; j < N; j++) t += `<i class="${j < n ? 'b' : j < n + d ? 'g' : ''}"></i>`;
      return `<button data-nav data-gx="stat:${s.id}" aria-pressed="${focus === s.id}" type="button">${esc(L ? s.en : s.it)}</button><span class="gx-ticks">${t}</span><span class="d${d ? ' up' : ''}">${d ? '+1' : ''}</span>`;
    }).join('');
    let line = `<button class="gx-sline" data-nav data-gx="statnext" type="button"><i class="pdk" data-k="X"></i><span>${esc(tr('statHint'))}</span></button>`;
    if (focus) {
      const s = skills.stat(focus), n = lv[focus], unit = L ? s.unit_en : s.unit_it, num = v => (focus === 'parata' ? `${v}` : `${v > 0 ? '+' : ''}${v}`);
      const now = skills.amount(focus, n), nxt = n < N ? skills.amount(focus, n + 1) : null, sp = unit[0] === '%' ? '' : ' ';
      const eff = preview === focus && nxt !== null ? `${tr('withThis')}: ${focus === 'parata' ? nxt : num(nxt - now)}${sp}${unit}` : `${tr('kLevel')} ${n}/${N}: ${num(now)}${sp}${unit}`;
      line = `<button class="gx-sline" data-nav data-gx="statnext" type="button"><i class="pdk" data-k="X"></i><span><b>${esc(L ? s.en : s.it)}:</b> ${esc(L ? s.line_en : s.line_it)} <em>${esc(eff)}.</em></span></button>`;
    }
    lastAuto = auto;
    return `<div class="gx-stats pl">${html}</div>${line}`;
  }
  const nodeIn = o => (o && o.k === 'node' && o.part === cat ? o : null);
  // A purchase takes two presses on the tile itself (the owner, 9 December 2026: "the first time you click on something you visualise it, and then you click again to confirm"):
  // the first shows the thing in the picture and turns the tile into "Tap again to buy" with the price; the second press on the same tile buys it. armed is that tile's key.
  let armed = null, quiet = false;
  // what a tile of something buyable costs, or null when it is yours (or not a thing to buy); from = what must be bought first. sale = the key of the Arrotino's list
  function buyInfo(key) {
    const [k, a, c] = key.split(':');
    if (k === 'base') { if (garage.ownsVehicle(a)) return null; const f = lockedBy(a); return { price: garage.price(vehicleById(a).price, 'v:' + a), from: f ? shortName(vehicleById(f)) : '', sale: 'v:' + a }; }
    if (k === 'node') { if (!c || garage.ownsNode(a, c)) return null; const f = garage.nodeLockedBy(a, c, sel); return { price: garage.nodePrice(a, c, sel), from: f ? nm(treeNode(a, f, sel)) : '', sale: `n:${a}:${c}` }; }
    if (k === 'pow' || k === 'opt') { if (!c || garage.ownsPart(a, c)) return null; return { price: garage.partPrice(a, c), from: a === 'fly' && !garage.ownsPart('swim', 'galleggianti') ? POW_NAME.galleggianti[li()] : '', sale: `p:${a}:${c}` }; }
    if (k === 'sk') return skills.maxed(a) ? null : { price: skills.nextPrice(a), from: '', sale: '' };
    if (k === 'mv') return mossi.owns(a) ? null : { price: mossi.priceOf(a), from: '', sale: '' };
    return null;
  }
  const canBuy = i => !!i && !i.from && garage.cash >= i.price;
  // the tile's second face, shown while it is armed (the line, then the figure): tap again, or what is missing, or what to buy first
  const armLines = i => (i.from ? [tr('first'), i.from] : garage.cash < i.price ? [tr('need'), eur(i.price - garage.cash)] : [tr('kAgain'), eur(i.price)]);
  const armHtml = (key, i) => `<span class="ar"><i>${esc(armLines(i)[0])}</i><u>${esc(armLines(i)[1])}</u></span>`;
  const armCls = (key, i) => (armed === key ? ' armed' + (canBuy(i) ? '' : ' no') : '');
  const offOn = i => !!i && !!i.sale && garage.onSale(i.sale);   // on the Arrotino's list now
  function unarm() { if (!armed) return; armed = null; for (const n of elBand.querySelectorAll('.armed')) n.classList.remove('armed', 'no'); }
  // what is on: the fitted part
  const fitted = pid => garage.partsOf(sel)[pid];
  const catName = c => (c === 'paint' ? tr('livery') : nm(partById(c)));
  const drvRail = () => DRAIL[D.tab].filter(([field]) => {
    if (field === 'hatCol') return ['coppola','cap'].includes(D.spec?.hat);
    if (field === 'topCol') return !['sugo','metal','bomber'].includes(D.spec?.top);
    return true;
  });
  function paintInfo() {   // what is being looked at, and the one thing to do with it
    let what = '', pay = '';
    if (ob) what = step === 3 ? `<h2>${esc(tr('obWho'))}</h2>` : `<h2>${esc(tr('obRide'))}</h2>${ob.gift ? `<p>${esc(tr('obGiftNote'))}</p>` : ''}<p>${esc(tr('obMore'))}</p>`;
    else if (step === 1) {
      const v = vehicleById(sel);
      what = `<h2>${esc(shortName(v))}</h2><div class="gx-sbox">${statBars(sel, null, false)}</div>`;
    } else if (step === 2) {
      let title = catName(cat), line = shortName(vehicleById(sel));
      if (cat !== 'paint') { const P = partById(cat), id = pending ? pending.id : fitted(cat), o = id && P.opts.find(x => x.id === id); title = o ? nm(o) : cat === 'swim' || cat === 'fly' ? tr('none') : tr('stock'); line = `${nm(P)}${P.hint_it ? '. ' + (li() === 0 ? P.hint_it : P.hint_en) : ''}`; 
        if (o && o.desc_it) line = li() === 0 ? o.desc_it : o.desc_en;   // the sea and the sky say what they do
      }
      if (TREES[cat] && treeNodes(cat, sel).length) {   // an upgrade tree: the node looked at (bought or not), its tier and finish, and the stats it would give
        const o = nodeIn(pending) || nodeIn(hv), id = o ? o.id : garage.nodeOf(cat, sel), n = id ? treeNode(cat, id, sel) : null, P = partById(cat);
        const fin = n && n.look === undefined ? partById(cat).opts.find(x => x.id === (garage.nodeOf(cat, sel) === id ? garage.finOf(cat, sel) : nodeLook(sel, cat, id, garage.finPick(cat, sel)))) : null;
        what = `<h2>${esc(n ? nm(n) : tr('stock'))}</h2><p>${esc(nm(P))}${n ? ` · ${esc(tr('tier'))} ${n.tier}` : ''}${fin ? ` · ${esc(nm(fin))}` : ''}</p><div class="gx-sbox">${statBars(sel, o ? { part: cat, id: o.id } : null, true)}</div>`;
        if (hv && hv.k === 'fin' && !(garage.nodeOf(cat, sel) && nodeFinishes(cat, garage.nodeOf(cat, sel), sel).includes(hv.id))) pay = `<div class="gx-need">${esc(tr('finFrom'))}&nbsp;<b>${TREES[cat].fin[hv.id]}</b></div>`;   // a locked finish: from which tier
      } else what = `<h2>${esc(title)}</h2><p>${esc(line)}</p>`;
    } else if (D.tab === 'mastria') {   // the stat looked at: the panel with the next level in cyan, its price; a second tap on its card buys it (as the tree did)
      if (!skills.stat(D.klook)) D.klook = 'forza';
      const id = D.klook, s = skills.stat(id), price = skills.nextPrice(id);
      what = `<h2>${esc(li() ? s.en : s.it)}</h2><div class="gx-sbox">${playerBars(skills.maxed(id) ? null : id)}</div>`;
    } else if (D.tab === 'mossi') {   // the move looked at (or the one in the chosen slot): what it does, and how to unlock it
      const id = (D.mlookAt === D.rail && D.mlook) || mossi.loadout()[mslot()];
      if (id) {
        const m = MOVES[id];
        const cost = `${esc(mossi.styleOf(id, li()))} · ${esc(mossi.targetName(id, li()))} · ${m.cost ? `${esc(tr('mBreath'))} ${m.cost}` : esc(tr('mFree'))}`;
        const pb = playerBars(null), mine = statFocus && skills.stat(statFocus);   // a stat name tapped: its line; else the move's
        what = `<h2>${esc(mossi.moveName(id, li()))}</h2><div class="gx-sbox">${mine ? pb : pb.replace(/<button class="gx-sline"[\s\S]*$/, '') + `<button class="gx-sline" data-nav data-gx="statnext" type="button"><span><b>${esc(mossi.moveName(id, li()))}:</b> ${esc(mossi.DESC[id][li()])} <em>${cost}.</em></span></button>`}</div>`;
      }
    } else {
      const r = drvRail().find(x => x[0] === D.rail), o = r && r[2] === 'pic' && D.M && D.spec && wardrobe[r[3]].find(x => x.id === D.spec[r[3]]);
      what = `<h2>${esc(o ? driverLabel(o) : r ? tr(r[1]) : '')}</h2>`;
    }
    if (step === 3 && D.tab === 'ink' && /Arm|Leg|suit/.test(D.rail)) what += '<small>' + tr('bare') + '</small>';
    const left = Math.ceil(garage.saleLeft());
    if (left && !ob && step !== 3) what = `<p class="gx-sale">${esc(tr('sale'))} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</p>` + what;
    elWhat.innerHTML = what; elPay.innerHTML = pay;
    const play = step === 3 && (D.tab === 'mossi' || D.tab === 'mastria');   // the fight's tabs: no name, no A cummegghé (the owner, 7 Dec 2026)
    elName.hidden = step !== 3 || !!ob || play; root.classList.toggle('play', play && !ob);
    $('.gx-name label').textContent = tr('nameL'); elNameIn.placeholder = tr('nameP');
    if (document.activeElement !== elNameIn) elNameIn.value = readName();
    elSide.innerHTML = '';   // A cummegghé is only on the Livrea (the owner, 9 Dec 2026), not here (the first-run driver step has its own over the cards, see paintBand)
    $('.gx-drag').textContent = '⟲ ' + tr('drag');
  }
  function paintTree() {   // Mezzi: Targa cards 126 x 44, five columns 141 apart (690 across, as the four of 162 were before the bus), rows 49
    const W = 126, H = 44, at2 = ([c, r]) => [c * 141, r * 49];
    const wires = Object.entries(TREE).filter(([, t]) => t[2]).map(([id, t]) => { const [x, y] = at2(t), [px, py] = at2(TREE[t[2]]); return wire(px + W, py + H / 2, x, y + H / 2, garage.ownsVehicle(id)); })
      .sort((a, b) => a.includes('"on"') - b.includes('"on"')).join('');
    const vertical = Object.entries(TREE).filter(([, t]) => t[2]).map(([id, [col,row,parent]]) => {
      const [p,q] = TREE[parent];
      return wire(p*57+48,q*132+63,col*57,row*132+63,garage.ownsVehicle(id));
    }).join('');
    elBand.dataset.key = 'tree';
    elBand.innerHTML = `<div class="gx-tree"><svg viewBox="0 0 700 142" aria-hidden="true">${wires}</svg><svg class="gx-vertical" viewBox="0 0 390 276" aria-hidden="true"><g transform="matrix(0 1 1 0 0 0)">${vertical}</g></svg>${ORDER.map(id => {
      const v = vehicleById(id), [x, y] = at2(TREE[id]), use = garage.type === id && garage.ownsVehicle(id), tag = garage.ownsVehicle(id) ? (use ? tr('inUse') : tr('mine')) : eur(garage.price(v.price, 'v:' + id));
      const [col,row] = TREE[id];
      const position = `;--gx-x:calc(var(--u) * ${row*132});--gx-y:calc(var(--u) * ${col*57})`;
      return targa({ key: 'base:' + id, position, x, y, w: W, h: H, pic: `<img src="assets/ui/menu/v-${id}.jpg" alt="">`, name: shortName(v), tag, tagIn: use, pressed: sel === id, locked: !!lockedBy(id) });
    }).join('')}</div>`;
  }
  // Puteri (the owner, 5 December 2026): two trees on one screen, drawn like Mezzi. Above, the sea then the sky (each level wears the ones before it); below, the Cafuḍḍa.
  const powRows = () => [
    [['swim', '', 'nianti'], ['swim', 'galleggianti', 'swim'], ['fly', 'ali', 'fly']].filter(([p, id]) => !id || partOpts(p, sel).some(o => o.id === id)),
  ];
  const powLevel = () => (garage.partsOf(sel).fly ? 2 : garage.partsOf(sel).swim ? 1 : 0);
  const powOwn = (p, id) => !id || garage.ownsPart(p, id);
  function paintPowers() {   // a label column, then cards up to 210 x 70 (as many across as the longer row has), the two rows 76 apart
    const rows = powRows(), n = Math.max(...rows.map(r => r.length)), L = li() === 0, X0 = 58, GAP = 8, CW = Math.min(260, Math.floor((bandRoom() - X0) / n - GAP)), CH = 108, Y = [0, 112];
    const sea = partById('swim'), sky = partById('fly');
    const labels = [[nm(sea), nm(sky)]];
    let wires = '', nodes = '';
    rows.forEach((row, r) => {
      nodes += `<div class="gx-pl" style="top:${at(Y[r])};height:${at(CH)}"><b>${esc(labels[r][0])}</b><small>${esc(labels[r][1] || '')}</small></div>`;
      row.forEach(([p, id, ic], i) => {
        const x = X0 + i * (CW + GAP), y = Y[r], lv = powLevel(r), look = pending && pending.k === 'part' && pending.part === p && pending.id === id;
        if (i) wires += wire(x - GAP, y + CH / 2, x, y + CH / 2, powOwn(p, id));
        const o = id ? partById(p).opts.find(q => q.id === id) : null;
        const name = id ? (POW_NAME[id] || [])[li()] || nm(o) : tr('none');
        const desc = o ? (L ? o.desc_it : o.desc_en) || '' : '';
        const tag = i === lv ? tr('inUse') : powOwn(p, id) ? tr('mine') : eur(garage.partPrice(p, id));
        const locked = (p === 'fly' && !garage.ownsPart('swim', 'galleggianti'));
        nodes += targa({ key: `pow:${p}:${id}`, x, y, w: CW, h: CH, pic: `<b class="gx-ic">${POW_ICON[ic]}</b>`, name, desc, tag, tagIn: i === lv, pressed: look || (!pending && i === lv && r === 0), locked, fit: i === lv, cls: ' gx-pw' });
      });
    });
    elBand.dataset.key = 'pow';
    elBand.innerHTML = `<div class="gx-tree pow" style="height:${at(CH + 4)};width:${at(X0 + n * (CW + GAP))}"><svg viewBox="0 0 700 ${CH + 4}" aria-hidden="true">${wires}</svg>${nodes}</div>`;
  }
  // a power: one of yours is put on at once (the sky wears the sea under it); one that is not is looked at, and its tile asks to be pressed again to buy
  function pickPow(part, id) {
    cat = part; statFocus = null;
    if (powOwn(part, id)) {
      pending = null;
      if (part === 'swim' || part === 'fly') { const sea = id ? 'galleggianti' : ''; if (!sea || garage.ownsPart('swim', sea)) garage.setPart('swim', sea, sel); garage.setPart('fly', part === 'fly' ? id : '', sel); }
    } else pending = { k: 'part', part, id };
    hv = null; paintAll(); showPreview();
  }
  const DTABS = [['body', 'tBody'], ['hair', 'tHair'], ['head', 'tHead'], ['clothes', 'tClothes'], ['ink', 'tInk'], ['mossi', 'tMossi'], ['mastria', 'tMastria']];   // Mossi: the owner's pick, 6 Dec 2026 (not in the first-run screens)
  const OB_DTABS = DTABS.filter(t => t[0] !== 'ink' && t[0] !== 'mossi' && t[0] !== 'mastria');
  const railBtns = (list, extra = '') => { const pk = k => (root.classList.contains('side') && !ob ? `<i class="pdk gx-pk" data-k="${k}"></i>` : ''); const tabs = `${pk('LT')}${list.map(([id, label, on]) => `<button data-nav data-gx="rail:${id}" aria-pressed="${on}" type="button">${esc(label)}</button>`).join('')}${pk('RT')}`;
    // Let wide rows scroll independently, keeping the random button in reach.
    return `<div class="gx-rail">${extra && step === 3 && !ob ? `<div class="gx-sections">${tabs}</div>` : tabs}${extra}</div>`;
  };
  // all the driver's sections in one rail (the top bar is taken by the steps)
  function paintRide() {   // the vehicle step: its colour, and one part as a present
    elBand.dataset.key = 'ob:ride';
    const v = vehicleById(sel);
    const gifts = ob.gift ? `<b>${esc(tr('obPick'))}</b><div class="gx-grid">${OB_GIFTS.map(([p, id, label]) => { const o = partById(p).opts.find(x => x.id === id), on = !!pending && pending.part === p && pending.id === id; return `<button class="gx-card" data-nav data-gx="gift:${p}:${id}" aria-pressed="${on}" type="button"><span>${esc(label[li()])}</span><span class="gx-tag"><s>${eur(o.price)}</s> ${esc(tr('obFree'))}</span></button>`; }).join('')}</div>` : '';
    const tab = ob.gift ? (ob.rideTab || 'gift') : 'paint';
    // A cummegghé where the Garage has it (the owner, 7 Dec 2026): the right end of the row over the colours, not floating over the workshop
    const rnd = `<button class="gx-rnd gx-obrnd" data-nav data-gx="rndlook" type="button"><i class="pdk" data-k="Y"></i>${esc(tr('random'))}</button>`;
    elBand.innerHTML = (ob.gift ? railBtns([['gift', tr('obGiftTab'), tab === 'gift'], ['paint', tr('livery'), tab === 'paint']]) : '') + rnd
      + `<div class="gx-body gx-obpaint${ob.gift ? '' : ' wide'}">${tab === 'gift' ? gifts : paintColour()}</div>`;
    elBand.dataset.key = 'ob:ride:' + tab;
  }
  let privacy = false;
  function paintOb() {   // the steps with no workshop behind them: name, radio, online
    const id = OB_STEPS[ob.i], flat = !!OB_ART[id];
    elOb.hidden = !flat; if (!flat) { elOb.innerHTML = ''; elOb.dataset.step = ''; return; }
    // the name step gets a deeper veil: its picture's big sprites fight the field (the other steps keep theirs)
    elOb.style.backgroundImage = id === 'name' ? `linear-gradient(rgba(20,10,16,.9), rgba(20,10,16,.94)), url(assets/ui/menu/${OB_ART[id]}.jpg)` : `linear-gradient(rgba(20,10,16,.78), rgba(20,10,16,.86)), url(assets/ui/menu/${OB_ART[id]}.jpg)`;
    if (id === 'name') {
      if (elOb.dataset.step === 'name') return;   // never repaint under the player's typing
      elOb.dataset.step = 'name';
      elOb.innerHTML = `<h2>${esc(tr('obName'))}</h2><input data-nav class="gx-obname" type="text" maxlength="16" autocomplete="off" autocapitalize="words" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="${esc(tr('nameP'))}"><p>${esc(tr('obNameNote'))}</p><div class="gx-tagpv" aria-hidden="true"><small>${esc(tr('obSeen'))}</small><b></b><i></i></div>`;
      const inp = elOb.querySelector('input'), pv = elOb.querySelector('.gx-tagpv'); inp.value = readName();
      const showTag = () => { const n = cleanName(inp.value); pv.querySelector('b').textContent = n; pv.classList.toggle('on', !!n); };   // the tag over the lapa, as the others will see it
      showTag();
      inp.addEventListener('input', () => { showTag(); writeName(cleanName(inp.value)); ob.kept.name = false; ob.chosen.name = !!cleanName(inp.value); paintTop(); });
      inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); inp.blur(); if (ob.chosen.name) obNext(); } else if (e.key === 'Escape') inp.blur(); });
      inp.addEventListener('keypress', e => e.stopPropagation());
      return;
    }
    elOb.dataset.step = id;
    const card = (key, title, lines, on, cls = '') => `<button class="gx-obcard${cls}" data-nav data-gx="${key}" aria-pressed="${on}" type="button"><b>${esc(title)}</b>${lines.map(l => `<span>${esc(l)}</span>`).join('')}</button>`;
    if (id === 'radio') {
      elOb.innerHTML = `<h2>${esc(tr('obRadio'))}</h2><div class="gx-obrow">${radio.list().map(x => card('station:' + x.id, x.name, [x.genre, ob.station === x.id ? '▮▮▮ ' + tr('obOnAir') : '▶ ' + tr('obListen')], ob.station === x.id)).join('')}</div><p class="gx-rights">${esc(radio.rights())}</p>`;
      return;
    }
    if (privacy) {
      const d = {}; dispatchEvent(new CustomEvent('pd-privacy-ask', { detail: d }));
      elOb.innerHTML = `<div class="gx-priv">${(d.parts || []).map(t => `<p>${esc(t)}</p>`).join('')}</div><button class="gx-act" data-nav data-gx="obpriv" type="button">${esc(tr('back'))}</button>`;
      return;
    }
    elOb.innerHTML = `<h2>${esc(tr('obNet'))}</h2>${(() => { const on = ob.net !== 'off'; return `<button class="gx-obsw" data-nav data-gx="net:${on ? 'off' : 'on'}" role="switch" aria-checked="${on}" type="button"><span class="gx-swk" aria-hidden="true"><i></i></span><span class="gx-swt"><b>${on ? 'Online' : 'Offline'}</b><span>${esc(tr(on ? 'obOnline' : 'obOffline'))}</span><span>${esc(tr(on ? 'obOnline2' : 'obOffline2'))}</span></span></button>`; })()}<button class="gx-act" data-nav data-gx="obpriv" type="button">ⓘ ${esc(tr('obPriv'))}</button>`;
  }
  // what is inside the screen moves in; the band and the flat screen keep their backgrounds still
  const moveIn = (dx, dy = 0) => { slideIn(elBand.children, dx, dy, 40); slideIn(elInfo.children, dx, dy); slideIn(elOb.children, dx, dy, 40); if (step === 3) slideIn([elTurn], 0, 14); };
  function obShow(i) {
    const dir = Math.sign(i - ob.i), old = !elOb.hidden && elOb.childElementCount ? goingOut(elOb) : null;
    ob.i = i; privacy = false; pending = null; hv = null;
    const id = OB_STEPS[i];
    if (id === 'online') ob.chosen.online = true;   // the switch always shows a choice, so reaching the step is enough to go on
    sel = garage.type; cat = 'paint';
    const arrive = () => { if (old) old(-30 * dir); else if (!elOb.hidden) elOb.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); moveIn(36 * dir); };
    if (id === 'driver') { D.tab = 'hair'; toDriver(); arrive(); return; }
    step = id === 'vehicle' ? 4 : 5;
    if (id === 'vehicle' && ob.giftPick) pending = { k: 'part', part: ob.giftPick[0], id: ob.giftPick[1] };
    paintAll(); showPreview(); focusFirst(); arrive();
  }
  // a step is done once its choice was made here, or kept with the button; the steps can be visited in any order (the names on top), and the end comes only when every one is done
  const obDone = i => { const id = OB_STEPS[i]; return !!ob.chosen[id] && (!!ob.ok[id] || !ob.kept[id]); };
  function obNext() {
    if (!ob || !ob.chosen[OB_STEPS[ob.i]]) return;
    ob.ok[OB_STEPS[ob.i]] = true;
    const at = ob.steps.indexOf(ob.i), next = [...ob.steps.slice(at + 1), ...ob.steps.slice(0, at)].find(s => !obDone(s));
    if (next !== undefined) return obShow(next);
    if (ob.giftPick) { const [p, id] = ob.giftPick; garage.gift(p, id); garage.setPart(p, id, garage.type); }
    if (ob.net) dispatchEvent(new CustomEvent('pd-net-mode', { detail: ob.net === 'on' }));
    try { localStorage.setItem(OB_KEY, '1'); } catch (e) { /* asked again next time */ }
    const done = ob.done; ob = null; step = 1; done();
  }
  function obStart({ done, multiplayer }) {
    let net = {}; try { net = netStore(); } catch (e) { /* none */ }
    const owns = ownedParts(garage) > 0 || VEHICLES.some(v => v.price && garage.ownsVehicle(v.id));
    const onAir = radio.on?.() || null;   // the station already playing shows as picked (the owner, 6 December 2026): pressing on keeps it
    const had = { name: !!readName(), driver: !!driver.spec(), vehicle: owns || garage.cash > 0, radio: !!onAir, online: typeof net.offline === 'boolean' && !!net.name };
    ob = { i: 0, steps: multiplayer ? [0, 1, 2, 3, 4] : [0, 1, 2, 3], done, returning: had.vehicle, gift: !had.vehicle && garage.ownsVehicle(garage.type), giftPick: null, station: onAir, net: had.online ? (net.offline ? 'off' : 'on') : 'on', kept: { ...had }, chosen: { ...had }, ok: {} };   // online is a switch, on unless turned off (the owner, 5 Dec 2026)
    obShow(0);
  }
  function paintBand() {
    if (ob && step === 4) return paintRide();
    if (step === 5) { elBand.innerHTML = ''; return; }
    if (ob && step === 3) {
      // the menu's layout (the owner, 5 December 2026): Aspettu, Capiddi, Testa, Vistiti in the column, the sections of the one chosen as underlined tabs over the cards
      const secs = t => DRAIL[t].filter(r => r[2] !== 'extra' && (r[0] !== 'hatCol' || (D.spec && (D.spec.hat === 'coppola' || D.spec.hat === 'cap'))));
      const col = railBtns(OB_DTABS.map(([t, k]) => [t + '.' + (t === D.tab ? D.rail : secs(t)[0][0]), tr(k), t === D.tab]));
      const sub = `<div class="gx-sub">${secs(D.tab).map(r => `<button data-nav data-gx="rail:${D.tab}.${r[0]}" aria-pressed="${r[0] === D.rail}" type="button">${esc(tr(r[2] === 'col' && D.tab !== 'body' ? 'sBotCol' : r[1]))}</button>`).join('')}</div>`;
      // A cummegghé where the Mezzu step has it, the right end of the row over the cards (the owner, 11 Dec 2026: it had gone on 9 Dec with the Garage's)
      const rnd = `<button class="gx-rnd gx-obrnd" data-nav data-gx="drrnd" type="button"><i class="pdk" data-k="Y"></i>${esc(tr('random'))}</button>`;
      elBand.innerHTML = col + rnd + `<div class="gx-body">${sub}${paintDriver()}</div>`; elBand.dataset.key = 'd:' + D.tab + D.rail; paintThumbs(); return;
    }
    if (step === 1) return paintTree();
    if (step === 2 && group === 'poteri') return paintPowers();
    let rail, body;
    if (step === 2) {
      rail = catsOf(group, sel).map(c => [c, catName(c), c === cat]);
      body = cat === 'paint' ? paintColour() : paintParts(cat);
      elBand.dataset.key = 'v:' + cat;
    } else {
      rail = D.tab === 'mossi' ? mossi.loadout().map((id, i) => ['m' + i, `${i + 1} · ${mossi.moveName(id, li())}`, 'm' + i === D.rail])
        : D.tab === 'mastria' ? [['klv', tr('kLevels'), true]]
        : drvRail().map(r => [r[0], tr(r[2] === 'col' && D.tab !== 'body' ? 'sBotCol' : r[1]), r[0] === D.rail]);
      body = D.tab === 'mossi' ? paintMoves() : D.tab === 'mastria' ? paintSkills() : paintDriver(); elBand.dataset.key = 'd:' + D.tab + D.rail;
    }
    const randomAction = step === 3 && D.tab !== 'mastria' && D.tab !== 'mossi' ? 'drrnd'
      : step === 2 && !ob && cat === 'paint' ? 'rndlook' : '';
    const rnd = randomAction ? `<button class="gx-rnd" data-nav data-gx="${randomAction}" type="button"><i class="pdk" data-k="Y"></i>${esc(tr('random'))}</button>` : '';
    const hint = step === 3 && D.tab === 'mastria' ? `<em class="gx-rhint">${esc(tr('kMore'))}</em>` : step === 3 && D.tab === 'mossi' ? `<em class="gx-rhint">${esc(tr('mPick'))}</em>` : '';
    elBand.innerHTML = railBtns(rail, rnd + hint) + `<div class="gx-body${body.startsWith('<div class="gx-tree') ? ' gx-still' : ''}">${body}</div>`;
    if (step === 3) {
      const sections = elBand.querySelector('.gx-sections'), selected = sections?.querySelector('[aria-pressed=true]');
      if (selected && sections.scrollWidth > sections.clientWidth) sections.scrollLeft = selected.offsetLeft - sections.offsetLeft + (selected.offsetWidth - sections.clientWidth) / 2;
      paintThumbs();
    }
    if (step === 2) partThumbs();
  }
  // the colour tab: presets, then a body colour and a details colour from the palette
  function paintColour() {
    const list = LIVERIES[sel] || [], cur = garage.liveryOf(sel), cu = parseLivery(cur);
    const hex = c => c.replace('#', '').toLowerCase();
    const bodyHex = cu ? hex(cu.body) : null, trimHex = cu && cu.trim ? hex(cu.trim) : null;
    const chip = (key, color, label, on, extra = '') => `<button class="gx-chip${extra}" data-nav data-gx="${key}" data-name="${esc(label)}" aria-pressed="${on}" aria-label="${esc(label)}" title="${esc(label)}" style="--sw:${esc(color)}" type="button"></button>`;
    const palName = c => { const p = PALETTE.find(x => x.color === c); return p ? nm(p) : ''; };
    const byId = ids => ids.map(id => PALETTE.find(p => p.id === id)).filter(Boolean);
    const bodyPal = byId(BODY_IDS), trimPal = byId(TRIM_IDS);
    const presetName = cu ? '' : (list.find(l => l.id === cur) ? nm(list.find(l => l.id === cur)) : '');
    return `<div class="gx-sec"><div class="gx-sh"><span class="gx-sn">${esc(tr('livery'))}<small data-def="${esc(presetName)}">${esc(presetName)}</small></span></div>
        <div class="gx-chips">${list.map(l => chip('liv:' + l.id, l.color, nm(l), !cu && cur === l.id)).join('')}</div></div>
      <div class="gx-sec"><div class="gx-sh"><span class="gx-sn">${esc(tr('body'))}<small data-def="${esc(bodyHex ? palName('#' + bodyHex) : '')}">${esc(bodyHex ? palName('#' + bodyHex) : '')}</small></span></div>
        <div class="gx-chips">${bodyPal.map(p => chip('bd:' + hex(p.color), p.color, nm(p), !!cu && bodyHex === hex(p.color))).join('')}</div></div>
      <div class="gx-sec"><div class="gx-sh"><span class="gx-sn">${esc(tr('trim'))}<small data-def="${esc(trimHex ? palName('#' + trimHex) : (cu ? tr('auto') : ''))}">${esc(trimHex ? palName('#' + trimHex) : (cu ? tr('auto') : ''))}</small></span></div>
        <div class="gx-chips">${chip('tr:', '#2a1c23', tr('auto'), !!cu && !trimHex, ' none')}${trimPal.map(p => chip('tr:' + hex(p.color), p.color, nm(p), !!cu && trimHex === hex(p.color))).join('')}</div></div>`;
  }
  // a part's upgrade tree as Targa cards: stock on the left, a tier a column, a fork on a second row; the finishes in a row of their own (finsRow)
  function paintPartTree(pid) {
    const ns = treeNodes(pid, sel), fit = garage.nodeOf(pid, sel), look = nodeIn(pending) ? pending.id : fit;
    const row = {}; for (const n of ns) row[n.id] = n.from && row[n.from] ? 1 : ns.some(m => m.tier === n.tier && m.id !== n.id && ns.indexOf(m) < ns.indexOf(n)) ? 1 : 0;
    const maxTier = Math.max(1, ...ns.map(n => n.tier)), rows = 1 + Math.max(0, ...ns.map(n => row[n.id]));
    const room = bandRoom(); let W = maxTier >= 4 ? 128 : maxTier === 3 ? 150 : 166, step = Math.min(176, Math.floor((room - W) / maxTier));
    if (step < 136) { step = 136; W = Math.floor(room - maxTier * step); }   // a narrow band: the gaps close first, then the cards
    if (W < 110) { W = 110; step = Math.floor((room - W) / maxTier); }
    const H = 48;
    const X = t => t * step, Y = r => r * 54, bw = X(maxTier) + W, bh = Y(rows - 1) + H;
    const wires = ns.map(n => {
      const p = n.from ? ns.find(m => m.id === n.from) : null;
      return wire((p ? X(p.tier) : 0) + W, Y(p ? row[p.id] : 0) + H / 2, X(n.tier), Y(row[n.id]) + H / 2, garage.ownsNode(pid, n.id));
    }).sort((a, b) => a.includes('"on"') - b.includes('"on"')).join('');
    const node = (id, tier, name, tag, locked) => targa({ key: `node:${pid}:${id}`, x: X(tier), y: Y(id ? row[id] : 0), w: W, h: H, pic: ICON_PART[pid] ? `<b class="gx-ic">${partIcon(pid, tier)}</b>` : `<canvas data-tn="${id}"></canvas>`, name, tag, tagIn: id === (fit || ''), pressed: id === (look || ''), locked, fit: id === fit });
    const tag = n => (n.id === fit ? tr('inUse') : garage.ownsNode(pid, n.id) ? tr('mine') : eur(garage.nodePrice(pid, n.id, sel)));
    // the finishes' row: under the cards (one row of cards), or in the second row's empty lane left of its first card (two rows), so the band keeps its height
    const r1 = ns.filter(n => row[n.id] === 1).map(n => n.tier), lane = r1.length ? X(Math.min(...r1)) - 12 : 0;
    const fy = lane ? Y(1) + (H - 28) / 2 : bh + 6, fins = finsRow(pid, fy, lane || Math.max(bw, room)), th = lane ? bh : fins ? bh + 34 : bh;
    return `<div class="gx-tree parts" style="width:${at(bw)} !important;height:${at(th)} !important"><svg viewBox="0 0 ${bw} ${bh}" aria-hidden="true" style="height:${at(bh)}">${wires}</svg>${node('', 0, pid === 'stickers' ? tr('none') : tr('stock'), fit ? '' : tr('inUse'), false)}${ns.map(n => node(n.id, n.tier, nm(n), tag(n), !!garage.nodeLockedBy(pid, n.id, sel))).join('')}${fins}</div>`;
  }
  const LOCK = '<svg class="gx-lk" viewBox="0 0 9 11" aria-hidden="true"><rect x="1" y="4.6" width="7" height="5.6" rx="1.2"/><path d="M2.6 4.6V3.2a1.9 1.9 0 0 1 3.8 0v1.4"/></svg>';
  // the finishes (Riga sutta): those the fitted tier allows, then each higher tier's, locked; none when the fitted piece has its own look (it takes no finish)
  function finsRow(pid, y, w) {
    const all = partFinishes(pid, sel); if (!all.length) return '';
    const fit = garage.nodeOf(pid, sel), fn = fit ? treeNode(pid, fit, sel) : null; if (fn && fn.look !== undefined) return '';
    const can = fit ? nodeFinishes(pid, fit, sel) : [], cur = garage.finOf(pid, sel), sw = FIN_SW[pid] || {};
    const chip = (f, off) => {
      const o = partById(pid).opts.find(x => x.id === f.id), label = nm(o) + (off ? ` (${tr('finFrom')} ${f.tier})` : ''), col = sw[f.id] || o.color;
      const a = `class="${col ? 'gx-chip' : 'gx-fin'}${off ? ' off' : ''}" data-nav data-gx="fin:${pid}:${f.id}" aria-pressed="${!off && cur === f.id}"${off ? ' aria-disabled="true"' : ''} title="${esc(label)}" type="button"`;
      return col ? `<button ${a} data-name="${esc(label)}" aria-label="${esc(label)}" style="--sw:${esc(col)}">${off ? LOCK : ''}</button>` : `<button ${a}>${off ? LOCK : ''}${esc(nm(o))}</button>`;
    };
    const shut = all.filter(f => !can.includes(f.id)), tiers = [...new Set(shut.map(f => f.tier))].sort((a, b) => a - b);
    return `<div class="gx-finrow" style="left:0;top:${at(y)};width:${at(w)}"><span>${esc(tr('finish'))}</span>${all.filter(f => can.includes(f.id)).map(f => chip(f, false)).join('')}`
      + tiers.map(t => `<i class="gx-fdiv"></i><small>${esc(tr('tier'))} ${t}</small>${shut.filter(f => f.tier === t).map(f => chip(f, true)).join('')}`).join('') + '</div>';
  }
  // the pictures on a tree's nodes: this vehicle, its colour and fitted parts, with that node's piece (and the finish last picked), kept for the next visit
  const TH = new Map();
  function partThumbs() {
    scene.clearThumbs();
    const pid = cat, view = TVIEW_OF[pid]; if (!view) return;
    for (const cv of elBand.querySelectorAll('canvas[data-tn]')) {
      const id = cv.dataset.tn, r = cv.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const l = garage.lookOf(sel), lk = id ? nodeLook(sel, pid, id, garage.finPick(pid, sel)) : '';
      if (lk) l.parts[pid] = lk; else delete l.parts[pid];
      const w = Math.min(160, r.width), h = Math.min(120, r.height), key = JSON.stringify([l, view, Math.round(w), Math.round(h)]);
      const put = c => { if (!cv.isConnected) return; cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0); cv.classList.add('on'); };
      const got = TH.get(key);
      if (got) put(got);
      else scene.thumb(l, view, w, h, c => { if (TH.size > 160) TH.clear(); TH.set(key, c); put(c); });
    }
  }
  function paintParts(pid) {
    if (TREES[pid] && treeNodes(pid, sel).length) return paintPartTree(pid);
    const opts = partOpts(pid, sel), P = partById(pid), eq = fitted(pid) || '', pend = pending && pending.part === pid ? pending.id : null;
    // the bus's line has no 'stock' card: stock is the first line, the 803, and every line is free
    if (pid === 'line') return `<div class="gx-grid">${opts.map((o, i) => `<button class="gx-card" data-nav data-gx="opt:${pid}:${o.id}" aria-pressed="${eq === o.id || (!eq && !i)}" type="button"><span>${esc(nm(o))}</span></button>`).join('')}</div>`;
    return `<div class="gx-grid"><button class="gx-card" data-nav data-gx="opt:${pid}:" aria-pressed="${eq === ''}" type="button"><span>${esc(pid === 'sub' || pid === 'roof' || pid === 'load' || pid === 'box' || pid === 'screen' || pid === 'swim' || pid === 'fly' ? tr('none') : tr('stock'))}</span></button>${opts.map(o => {
      const own = garage.ownsPart(pid, o.id), dot = pid === 'neon' ? `<span class="gx-dot${o.id === 'arcobaleno' ? ' rb' : ''}" style="--dot:${esc(o.color || '#fff')}"></span>` : '';
      const key = `opt:${pid}:${o.id}`, bi = buyInfo(key), off = offOn(bi), was = off ? `<s>${eur(garage.listPrice(bi.sale, sel))}</s> ` : '';
      return `<i class="gx-link${own ? ' on' : ''}"></i><button class="gx-card${pend === o.id ? ' gx-pend' : ''}${bi ? armCls(key, bi) : ''}" data-nav data-gx="${key}" aria-pressed="${eq === o.id}" type="button"><span>${dot}${esc(nm(o))}</span><span class="gx-tag">${own ? esc(tr('mine')) : was + eur(garage.partPrice(pid, o.id))}</span>${bi ? armHtml(key, bi) : ''}${off ? '<i class="gx-off">-50%</i>' : ''}</button>`;
    }).join('')}</div>`;
  }
  // ---- Mossi (the owner, 6 Dec 2026: "a Mossi row in Autista"): the four on as slots on top, every move below; a slot chosen, a move pressed goes in it
  const mslot = () => (/^m[0-3]$/.test(D.rail) ? +D.rail[1] : 0);   // the slot being filled: the section tab chosen
  // the five stats as cards in one row: what a level gives, the level, the next price. First tap looks (the panel shows it in cyan), the second buys
  const STAT_IC = { forza: 'manu', pacienza: 'cori',
    ciatu: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7"/>', lestizza: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', parata: '<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/>' };
  const statIcon = id => (STAT_IC[id][0] === '<' ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${STAT_IC[id]}</svg>` : mossi.styleIcon(STAT_IC[id]));
  function paintSkills() {
    const L = li(), room = bandRoom(), n = skills.STATS.length, W = Math.floor((room - (n - 1) * 10) / n), H = 100, look = skills.stat(D.klook) ? D.klook : 'forza';
    let html = '';
    skills.STATS.forEach((s, i) => {
      const lv = skills.level(s.id), max = skills.maxed(s.id), nx = max ? null : skills.amount(s.id, lv + 1), unit = L ? s.unit_en : s.unit_it;
      const sp = unit[0] === '%' ? '' : ' ', desc = max ? tr('kMax') : `${s.id === 'parata' ? nx : '+' + (nx - skills.amount(s.id, lv))}${sp}${unit}`;
      html += targa({ key: 'sk:' + s.id, x: i * (W + 10), y: 0, w: W, h: H, pic: `<b class="gx-ic">${statIcon(s.id)}</b>`, name: L ? s.en : s.it, desc: max ? `${tr('kLevel')} ${lv}/${skills.MAX_LEVEL}` : `${tr('kLevel')} ${lv}/${skills.MAX_LEVEL}\n${desc}`, tag: max ? tr('kMax') : eur(skills.nextPrice(s.id)), tagIn: max, pressed: look === s.id, locked: false, cls: ' gx-pw' });
    });
    return `<div class="gx-tree pow mastria" style="width:${at(room)} !important;height:${at(H)} !important">${html}</div>`;
  }
  function pickSkill(id) { D.klook = id; statFocus = null; paintAll(); }   // the first press looks (the card turns to Tap again to buy), the second buys a level (buySkill)
  function buySkill(id) { if (skills.buy(id)) { sfx('buy'); D.klook = id; } else denyBuy(); paintAll(); }
  function paintMoves() {
    const L = li(), lo = mossi.loadout(), room = bandRoom(), cols = Math.ceil(POOL.length / 2), W = Math.floor((room - (cols - 1) * 10) / cols), H = 44;
    // the owner, 9 Dec 2026: long names were cut in the boxes. Seven to a row leaves no room for a picture, so the style and target icons go small on the price line and the name gets the card's width, on two lines
    const card = (key, x, y, w, h, id, tag, tagIn, pressed, locked) => targa({ key, x, y, w, h, pic: '', pre: `<span class="gx-mi">${mossi.styleIcon(MOVES[id].style)}<em title="${esc(mossi.targetName(id, L))}">${mossi.targetIcon(id)}</em></span>`, name: mossi.moveName(id, L), tag, tagIn, pressed, locked, fit: tagIn, cls: ' gx-mv' });
    let html = '';
    POOL.forEach((id, k) => {
      const own = mossi.owns(id), on = lo.indexOf(id), m = MOVES[id];
      const tag = on >= 0 ? `${tr('mSlot')} ${on + 1}` : !own ? eur(mossi.priceOf(id)) : m.cost ? '◆'.repeat(Math.min(m.cost, 4)) : tr('mFree');
      html += card('mv:' + id, (k % cols) * (W + 10), Math.floor(k / cols) * (H + 6), W, H, id, tag, on >= 0, on === mslot() || (D.mlookAt === D.rail && D.mlook === id), !own);
    });
    return `<div class="gx-tree parts mossi" style="width:${at(room)} !important;height:${at(2 * H + 6)} !important">${html}</div>`;
  }
  function pickMove(id) {
    D.mlook = id; D.mlookAt = D.rail;
    if (!mossi.owns(id)) { paintAll(); return; }   // not yours: looked at, and the second press buys it (buyMove)
    if (mossi.setSlot(mslot(), id)) sfx('tick');
    paintAll();
  }
  function buyMove(id) { if (mossi.buy(id)) { sfx('buy'); mossi.setSlot(mslot(), id); } else denyBuy(); paintAll(); }
  // ---- the driver screen: one section at a time; every click edits the spec, then the pictures are composed again (src/garage/driver-compose.js)
  function paintDriver() {
    if (!D.M || !D.spec) return `<div class="gx-wait">${esc(tr('loading'))}</div>`;
    const sp = D.spec, O = wardrobe, r = drvRail().find(x => x[0] === D.rail) || drvRail()[0], [, , kind, field] = r;
    const card = (key, label, on) => `<button class="gx-card" data-nav data-gx="${key}" aria-pressed="${on}" type="button"><span>${esc(label)}</span></button>`;
    // Aspettu: each tile shows the person with that body or age, like the other picture cards
    const bcard = (f, id, label, on) => `<button class="gx-card pic" data-nav data-gx="${id === true ? 'dtg:' + f : 'dsp:' + f + ':' + id}" data-thumb="${f}:${id}" aria-pressed="${on}" type="button"><canvas width="112" height="112"></canvas><span class="l">${esc(label)}</span></button>`;
    if (kind === 'build') return `<div class="gx-grid">${bcard('body', 'male', tr('man'), sp.body === 'male')}${bcard('body', 'female', tr('woman'), sp.body === 'female')}${bcard('old', 'young', tr('young'), !sp.old)}${bcard('old', 'old', tr('older'), sp.old)}${bcard('broad',true,tr('broad'),sp.broad)}${bcard('tall',true,tr('tall'),sp.tall)}</div>`;
    if (kind === 'suit') return '<div class="gx-grid">' + Object.entries(suits).map(([id, patch]) =>
      bcard('suit', id, id === 'Clear' && !li() ? 'Nessuno' : id, Object.keys(patch).every(f => patch[f] === sp[f]))).join('') + '</div>';
    if (kind === 'features') return `<div class="gx-grid">${['earring', 'scar'].map(f => bcard(f, true, tr(f), sp[f])).join('')}</div>`;
    if (kind === 'extra') { const fx = ['braces', 'scarf', 'chain', 'tags', 'tattoo', ...(/^(long|longpolo)$/.test(sp.top) ? ['leather'] : [])]; return `<div class="gx-grid">${fx.map(f => card('dtg:' + f, tr(f), !!sp[f])).join('')}</div>`; }
    if (kind === 'col') {
      const list = field === 'skin' ? O.skin : field === 'eye' ? O.eye : field === 'hairCol' ? O.hairCol : O.cloth, cur = list.find(o => o.id === sp[field]);
      return `<div class="gx-sec"><span class="gx-sn">${esc(tr(r[1]))}<small data-def="${esc(cur ? cur.name[li()] : '')}">${esc(cur ? cur.name[li()] : '')}</small></span><div class="gx-chips">${list.map(o => `<button class="gx-chip" data-nav data-gx="dsp:${field}:${o.id}" data-name="${esc(o.name[li()])}" aria-pressed="${sp[field] === o.id}" aria-label="${esc(o.name[li()])}" style="--sw:${esc(o.sw)}" type="button"></button>`).join('')}</div></div>`;
    }
    const list = O[field].filter(o => !o.bodies || o.bodies.includes(sp.body));
    return `<div class="gx-grid">${list.map(o => `<button class="gx-card pic${field === 'top' || field === 'bottom' || field === 'shoes' ? '' : ' face'}" data-nav data-gx="dsp:${field}:${o.id}" data-thumb="${field}:${o.id}" aria-pressed="${sp[field] === o.id}" type="button"><canvas width="112" height="112"></canvas><span class="l">${esc(driverLabel(o))}</span></button>`).join('')}</div>`;
  }
  function withChoice(field, id) {
    if (field === 'suit') return cleanLook({ ...D.spec, ...suits[id] });
    return cleanLook({ ...D.spec, [field]: field === 'old' ? id === 'old' : id });
  }
  // Tattoos stay under clothes in the game. Only expose the limb in the fitting room.
  function fittingLook(sp, field) {
    if (D.tab !== 'ink') return sp;
    const strip = field === 'suit' || field.endsWith('Arm'), shorts = field === 'suit' || field.endsWith('Leg');
    return cleanLook({ ...sp, ...(strip ? {top:'sleeveless', leather:false} : {}), ...(shorts ? {bottom:'shorts'} : {}) });
  }
  // Reuse finished tiles across repaints. At most one new rig is rendered per frame.
  function paintThumbs() {
    const queue = scene.fitting.queue;
    queue.length = 0;
    for (const button of elBand.querySelectorAll('[data-thumb]')) {
      const [field, id] = button.dataset.thumb.split(':');
      const spec = fittingLook(button.dataset.gx.startsWith('dtg:') ? cleanLook({...D.spec, [field]:true}) : withChoice(field, id), field), key = field + JSON.stringify(spec);
      const canvas = button.firstChild, cached = scene.fitting.cache.get(key);
      if (cached) canvas.getContext('2d').drawImage(cached, 0, 0);
      else {
        const job = { spec, field, canvas, key };
        if (button.matches('[aria-pressed=true]')) queue.unshift(job);
        else queue.push(job);
      }
    }
  }
  let trialLook = null, trying = null, trialTimer;
  function tryOn(button) {
    if (button === trying) return;
    clearTimeout(trialTimer);
    const title = elWhat.querySelector('h2');
    if (title?.hasAttribute('data-equipped')) {
      title.textContent = title.dataset.equipped;
      delete title.dataset.equipped;
    }
    trying?.classList.remove('gx-trying');
    trying = null;
    if (trialLook) { trialLook = null; drawPortrait(); }
    if (!button || step !== 3 || ob || !D.spec) return;
    const [kind, field, id] = button.dataset.gx.split(':');
    if (kind !== 'dsp' && kind !== 'dtg') return;
    if (button.getAttribute('aria-pressed') === 'true') return;
    trying = button;
    button.classList.add('gx-trying');
    trialTimer = setTimeout(() => {
      const spec = kind === 'dtg' ? cleanLook({ ...D.spec, [field]: !D.spec[field] }) : withChoice(field, id);
      try {
        if (trying !== button || !button.isConnected || !entered) return;
        if (title && button.classList.contains('pic')) {
          title.dataset.equipped = title.textContent;
          title.textContent = button.textContent.trim();
        }
        trialLook = spec;
        drawPortrait();
      } catch { if (trying === button) tryOn(null); }
    }, 85);
  }
  function drawPortrait() {
    if (step !== 3 || !D.spec) return;
    const id = (D.mlookAt === D.rail && D.mlook) || mossi.loadout()[mslot()];
    const move = D.tab === 'mossi' ? (id === 'arriviessa' ? 'backhand' : MOVES[id]?.kind) : null;
    elTurn.classList.toggle('grounded', ['build','skin','top','topCol','extra','suit'].includes(D.rail) || D.tab === 'mossi' || D.tab === 'mastria');
    const detail = D.rail === 'earring' && (trying?.dataset.gx === 'dtg:scar' || (!trying && D.detail === 'scar'));
    scene.fitting.show(fittingLook(trialLook || D.spec, D.rail), elTurn, detail ? 'scar' : D.rail, D.face, D.tab === 'mossi' || D.tab === 'mastria', move);
  }
  const turn = d => { D.face += d * Math.PI / 4; drawPortrait(); };
  let drag = null;
  elTurn.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    drag = e.clientX;
    elTurn.setPointerCapture(e.pointerId);
  });
  elTurn.addEventListener('pointermove', e => {
    if (drag === null) return;
    D.face += (e.clientX - drag) * .018;
    drag = e.clientX;
    scene.fitting.rotate(D.face);
  });
  elTurn.addEventListener('lostpointercapture', () => { drag = null; });
  async function composeDriver() {
    // Changing tabs must not cancel a pending save. Only a newer look supersedes it.
    const my = ++D.ver;
    try {
      const out = await D.dc.compose(D.spec); if (my !== D.ver) return;
      driver.set(out.sit, D.spec, out.idle); if (entered && step === 3) drawPortrait();
    } catch (e) { console.warn('driver compose failed', e); }
  }
  async function toDriver() {
    step = 3; pending = null; hv = null; D.face = 0; D.rail = DRAIL[D.tab][0][0]; paintAll(); showPreview(); focusFirst();
    try {
      if (!D.M) { D.dc = await import('./driver-compose.js'); D.M = await D.dc.loadManifest(); }
      if (step !== 3) return;
      if (!D.spec) D.spec = cleanLook(driver.spec() || (Q.get('gdrv') === 'rnd' ? randomDriverLook() : D.dc.defaultSpec()));
      paintAll(); if (!D.shown) moveIn(0, 12); D.shown = true; await composeDriver();
    } catch (e) { console.warn('driver screen failed', e); }
  }
  function setDrv(field, id) {
    if (!D.spec) return;
    D.spec = withChoice(field, id); obChose('driver'); paintAll(); composeDriver();
  }
  function toggleDrv(fx) { if (!D.spec) return; D.detail = fx; obChose('driver'); D.spec = cleanLook({ ...D.spec, [fx]: !D.spec[fx] }); paintAll(); composeDriver(); }
  // The trees do not move (the owner, 9 Dec 2026): a tree that is wider or taller than the room it has is drawn smaller to fit (CSS scale, so a keyframe animation of the
  // band's transform does not undo it), never scrolled; its box takes no scrolling or dragging (.gx-still). The finishes' row of a part tree may still scroll along its own line.
  function fitTrees() {
    if (armed && !byKey(armed)) armed = null;   // another tab: nothing is armed any more
    const strip = !ob && elBand.querySelector('.gx-body > .gx-grid')?.parentElement;
    if (strip) {
      strip.classList.add('gx-strip');
      if (!strip.dataset.bound) {
        strip.dataset.bound = '1';
        const active = strip.querySelector('.gx-card[aria-pressed=true]');
        if (active) strip.scrollLeft = active.offsetLeft + (active.offsetWidth-strip.clientWidth)/2;
        strip.addEventListener('wheel', e => {
          if (e.ctrlKey || e.deltaX || !e.deltaY || strip.scrollWidth <= strip.clientWidth) return;
          e.preventDefault();
          strip.scrollLeft += Math.sign(e.deltaY) * (strip.querySelector('.gx-card')?.offsetWidth || 100);
        }, {passive:false});
      }
    }
    // a card's name that does not fit its two lines (a long word on a narrow card) is set smaller
    for (const n of elBand.querySelectorAll('.gx-tg .gx-tx b')) {
      n.style.fontSize = '';
      if (!n.clientWidth) continue;
      let f = n.closest('.gx-mv') ? 13 : 15;
      while (f > 10 && (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 2)) n.style.fontSize = at(f -= 0.5);
    }
    // the same for a move's price or slot line, which stays on one line
    for (const n of elBand.querySelectorAll('.gx-mv .gx-tx small')) {
      n.style.fontSize = '';
      let f = 11.5;
      while (f > 8.5 && n.scrollWidth > n.clientWidth + 1) n.style.fontSize = at(f -= 0.5);
    }
    for (const t of elBand.querySelectorAll('.gx-tree')) {
      t.style.scale = ''; t.style.transformOrigin = '';
      const box = t.parentElement === elBand ? elBand : t.closest('.gx-body') || elBand, cb = box.getBoundingClientRect(), tb = t.getBoundingClientRect();
      const u = (root.querySelector('.gx-uprobe')?.getBoundingClientRect().width || 100) / 100;   // a pixel of the drawing, a little air kept at the right and the bottom
      const z = box.offsetWidth ? cb.width / box.offsetWidth : 1;   // the page's zoom: rects are in screen pixels, clientWidth is not
      const safe = root.querySelector('.gx-rprobe')?.getBoundingClientRect().right || cb.right;
      const right = Math.min(box === elBand ? cb.right : cb.left + box.clientWidth * z, safe) - 2 * u, bottom = (box === elBand ? cb.bottom : cb.top + box.clientHeight * z) - 2 * u;
      const k = Math.min(1, (right - tb.left) / tb.width, (bottom - tb.top) / tb.height);
      if (k < 0.995) { t.style.transformOrigin = '0 0'; t.style.scale = String(k); }
    }
  }
  function randomDrv() {
    if (!D.dc || !D.M) return;
    obChose('driver');
    D.spec = randomDriverLook();
    // A new hat or top can remove the current colour tab.
    if (!drvRail().some(r => r[0] === D.rail)) D.rail = drvRail()[0][0];
    paintAll(); composeDriver();
  }
  function paintAll() {
    tryOn(null);
    keep(() => {
      root.classList.toggle('drv', step === 3); root.classList.toggle('side', !ob && (step === 1 || step === 2 || step === 3)); root.dataset.step = step; elTurn.hidden = step !== 3;
      paintTop(); paintBand(); fitTrees(); paintInfo(); if (step === 3) drawPortrait(); else scene.fitting.close();
      if (ob) paintOb(); else { elOb.hidden = true; elOb.dataset.step = ''; }
    });
  }

  // ---- actions ----
  let popMsg = '';
  const flash = msg => { popMsg = msg; popT = 1.6; };
  let nopeTimer = 0;
  function denyBuy(key = armed) {   // tried to buy something the wallet cannot pay (or that is locked): the sound, and the armed tile (or the "Servono altri" box) goes red and shakes
    sfx('no');
    const n = (key && byKey(key)) || elPay.querySelector('.gx-need'); if (!n) return;
    n.classList.remove('gx-nope'); void n.offsetWidth; n.classList.add('gx-nope');
    clearTimeout(nopeTimer); nopeTimer = setTimeout(() => n.classList.remove('gx-nope'), 900);
  }
  const byKey = k => root.querySelector(`[data-gx="${k}"]`);
  const firstEl = () => (ob ? elOb.querySelector('input, [data-gx]') || elBand.querySelector('[aria-pressed=true], [data-gx]') : step === 1 ? (root.classList.contains('side') ? byKey('tab:mezzi') : byKey('base:' + sel)) : step === 2 ? byKey('tab:' + group) : byKey('dtab:' + D.tab));
  function focusFirst() { firstEl()?.focus({ preventScroll: true }); }
  function toStep(n) {
    step = n; pending = null; hv = null; armed = null;
    if (n === 1) sel = garage.type;
    if (n === 2) { if (garage.ownsVehicle(sel)) garage.setVehicle(sel); else sel = garage.type; if (!groupsOf(sel).some(g => g[0] === group)) group = 'stile'; if (!catsOf(group, sel).includes(cat)) cat = catsOf(group, sel)[0]; }
    // the band crossfades (the old cards leave on the same clock as the new ones arrive), so it is never empty between two sections
    const old = elBand.childElementCount ? goingOut(elBand) : null;
    paintAll(); showPreview(); focusFirst(); moveIn(0, 14); if (old) old(0);
  }
  function setGroup(g) {
    if (g === 'mezzi') { if (step !== 1) toStep(1); return; }
    if (step === 2 && g === group) return;
    group = g; cat = null; toStep(2);
  }
  function setCat(c) { if (c === cat) return; cat = c; pending = null; hv = null; const old = goingOut(elBand); paintAll(); old(0); showPreview(); slideIn([elBand.querySelector('.gx-body'), ...elInfo.children], 0, 14); }
  const bodyIn = () => slideIn([elBand.querySelector('.gx-body')], 0, 14);
  function setRail(r) { if (r === D.rail) return; D.rail = r; D.detail = null; paintAll(); bodyIn(); }
  function goBack() {
    if (armed) { unarm(); return true; }   // B or Back first answers No to Sicuru?
    if (ob) { if (privacy) { privacy = false; paintAll(); return true; } const prev = ob.steps[ob.steps.indexOf(ob.i) - 1]; if (prev === undefined) { ob = null; step = 1; return false; } obShow(prev); return true; }
    if (step === 2 || (step === 3 && !fromMenu)) { toStep(1); return true; }
    return false;
  }
  function buyVehicle() {
    if (lockedBy(sel)) { sfx('no'); return; }
    const had = garage.ownsVehicle(sel);
    if (!garage.buyVehicle(sel)) { sfx('no'); return; }
    if (!had) sfx('buy');
    flash(tr('bought')); garage.setVehicle(sel); paintAll(); showPreview(); byKey('base:' + sel)?.focus({ preventScroll: true });
  }
  function buyPart() {
    if (!pending) return;
    const p = pending;
    const had = garage.ownsPart(p.part, p.id);
    if (!garage.buyPart(p.part, p.id)) sfx('no');
    else { if (!had) sfx('buy'); pending = null; garage.setPart(p.part, p.id, sel); flash(tr('bought')); paintAll(); showPreview(); }
  }
  function pickBase(id) {   // one of yours: it is the one in use. One that is not: look at it, and its tile asks to be pressed again to buy
    sel = id; pending = null;
    if (garage.ownsVehicle(id)) garage.setVehicle(id);
    paintAll(); showPreview();

  }
  // an upgrade: one of yours is fitted at once, one that is not is looked at, and its tile asks to be pressed again to buy (or says what to buy first)
  function pickNode(part, id) {
    statFocus = null;
    if (id === '' || garage.ownsNode(part, id)) { pending = null; garage.setNode(part, id, sel); } else pending = { k: 'node', part, id };
    if (part === 'horn' && id) scene.testHorn();
    hv = { k: 'node', part, id };
    paintAll(); showPreview();
  }
  function buyNode() {
    if (!pending || pending.k !== 'node') return;
    const p = pending, had = garage.ownsNode(p.part, p.id);
    if (!garage.buyNode(p.part, p.id, sel)) { denyBuy(); return; }
    if (!had) sfx('buy');
    pending = null; garage.setNode(p.part, p.id, sel); flash(tr('bought')); paintAll(); showPreview();
  }
  function pickFin(part, fin) {
    const n = garage.nodeOf(part, sel);
    if (!n || !nodeFinishes(part, n, sel).includes(fin)) { sfx('no'); hv = { k: 'fin', part, id: fin }; keep(paintInfo); return; }   // locked: say from which tier
    pending = null; hv = null; garage.setFinish(part, fin, sel); sfx('tick'); paintAll(); showPreview();
  }
  function pickOpt(part, id) {
    if (id === '' || garage.ownsPart(part, id)) { pending = null; garage.setPart(part, id, sel); } else pending = { k: 'part', part, id };
    if (part === 'horn' && id) scene.testHorn();
    hv = { k: 'part', part, id };
    paintAll(); showPreview();
  }
  function pickLiv(id) {
    const gift = ob ? pending : null;   // the present on show stays on while the colour changes
    hv = null; pending = null; garage.setLivery(id, sel); pending = gift;
    if (ob) { ob.kept.vehicle = false; if (!ob.gift) ob.chosen.vehicle = true; }
    paintAll(); showPreview();
  }
  // Casuale: a new look from what is free and what the wallet already owns, so it never spends money: a colour (a body and a details colour, or a preset for the horse),
  // and for every part either stock or one of the options that are yours. The sea floats and the wings stay as they are.
  function randomLook() {
    const pick = a => a[(Math.random() * a.length) | 0];
    if (sel === 'sulky') garage.setLivery(pick(LIVERIES.sulky).id, sel);
    else {
      const col = id => PALETTE.find(p => p.id === id).color;
      garage.setLivery(customLivery(col(pick(BODY_IDS)), Math.random() < 0.3 ? null : col(pick(TRIM_IDS))), sel);
    }
    if (ob) { const gift = pending; hv = null; pending = gift; ob.kept.vehicle = false; if (!ob.gift) ob.chosen.vehicle = true; sfx('tick'); paintAll(); dropBrowse(); return; }   // the first-run vehicle step (the owner, 6 December 2026): only the colour, the present on show stays
    for (const pid of categoriesFor(sel).flatMap(c => c.parts || [])) {
      if (pid === 'swim' || pid === 'fly') continue;
      if (TREES[pid]) { const mine = treeNodes(pid, sel).filter(n => garage.ownsNode(pid, n.id)); garage.setNode(pid, !mine.length || Math.random() < 0.4 ? '' : pick(mine).id, sel); continue; }
      const mine = partOpts(pid, sel).filter(o => garage.ownsPart(pid, o.id));
      if (!mine.length || Math.random() < 0.4) garage.setPart(pid, '', sel); else garage.setPart(pid, pick(mine).id, sel);
    }
    pending = null; hv = null; sfx('tick'); paintAll(); dropBrowse();
  }
  // after A cummegghé the repaint puts the focus back on the colour chip it was on (Y with keys or a pad), and that focus previews the chip's colour over the new one:
  // the picture and the captions show what was picked, not what is under the focus
  function dropBrowse() { hv = null; caption(null); showPreview(); }
  function pickBody(hex) {
    const cu = parseLivery(garage.liveryOf(sel)); pickLiv(customLivery('#' + hex, cu && cu.trim ? cu.trim : null));
  }
  function pickTrim(hex) {
    const cur = garage.liveryOf(sel), cu = parseLivery(cur);
    const body = cu ? cu.body : ((LIVERIES[sel] || []).find(l => l.id === cur) || { color: '#f2f0ea' }).color;
    pickLiv(customLivery(body, hex ? '#' + hex : null));
  }
  function obChose(id) { if (ob) { ob.chosen[id] = true; ob.kept[id] = false; } }
  // a tile acts on the press, not the lift (the owner, 8 Dec 2026), so its click, which follows a mouse press or a tap, is the same press again and is dropped
  let tapped = null;
  elBand.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.isPrimary === false) return;
    const b = e.target.closest && e.target.closest('.gx-tg[data-gx]'); if (!b) return;
    echo(b); tapped = { key: b.dataset.gx, t: performance.now() };
    click({ target: b, detail: 1 });
  });
  document.addEventListener('pointerdown', e => { if (armed && entered && !(e.target.closest && e.target.closest('.gx-band [data-gx]'))) unarm(); }, true);   // a press anywhere else puts the tile back
  // buying: the first press on a tile of something not yours looks at it (and arms the tile), the second press on the same tile pays; keys and the pad's A do the same
  function pressTile(key, k, a, c) {
    const bi = buyInfo(key);
    if (!bi) { unarm(); return false; }
    if (armed !== key) { armed = key; sfx('tick'); return false; }   // (the pick that follows paints the tile armed)
    if (!canBuy(bi)) { denyBuy(key); return true; }
    armed = null;
    if (k === 'base') { sel = a; buyVehicle(); }
    else if (k === 'node') { pending = { k: 'node', part: a, id: c }; buyNode(); }
    else if (k === 'pow' || k === 'opt') { pending = { k: 'part', part: a, id: c }; buyPart(); }
    else if (k === 'sk') buySkill(a);
    else if (k === 'mv') buyMove(a);
    return true;
  }
  function click(e) {
    if (e.detail && tapped && performance.now() - tapped.t < 900) { const t = e.target.closest && e.target.closest('[data-gx]'); if (t && t.dataset.gx === tapped.key) { tapped = null; return; } }
    if (e.target.closest && e.target.closest('.gx-need')) return denyBuy();
    const b = e.target.closest && e.target.closest('[data-gx]'); if (!b) return;
    const [k, a, c] = b.dataset.gx.split(':');
    if (pressTile(b.dataset.gx, k, a, c)) return;
    if (k === 'base') pickBase(a);
    else if (k === 'tab') setGroup(a);
    else if (k === 'rail') { if (step === 2) setCat(a); else if (ob && step === 3) { const [t, r] = a.split('.'); D.tab = t; D.rail = r; D.detail = null; paintAll(); bodyIn(); } else if (ob) { if (a !== ob.rideTab) { ob.rideTab = a; paintAll(); bodyIn(); } } else setRail(a); }
    else if (k === 'obok') obNext();
    else if (k === 'obstep') { if (+a !== ob.i) obShow(+a); }
    else if (k === 'gift') { ob.giftPick = [a, c]; pending = { k: 'part', part: a, id: c }; if (a === 'horn') scene.testHorn(); cat = a; obChose('vehicle'); paintAll(); showPreview(); }
    else if (k === 'station') { ob.station = a; radio.play(a); obChose('radio'); paintAll(); }
    else if (k === 'net') { ob.net = a; obChose('online'); paintAll(); }
    else if (k === 'obpriv') { privacy = !privacy; paintAll(); moveIn(0, 14); }
    else if (k === 'opt') pickOpt(a, c || '');
    else if (k === 'node') pickNode(a, c || '');
    else if (k === 'pow') pickPow(a, c || '');
    else if (k === 'fin') pickFin(a, c);
    else if (k === 'stat') { statFocus = statFocus === a ? null : a; keep(paintInfo); }
    else if (k === 'statnext') { const ids = (step === 3 ? skills.STATS : STATS).map(x => x.id), at = ids.indexOf(statFocus || lastAuto); statFocus = ids[(at + 1) % ids.length]; keep(paintInfo); }
    else if (k === 'liv') pickLiv(a);
    else if (k === 'bd') pickBody(a);
    else if (k === 'tr') pickTrim(a);
    else if (k === 'next') { group = 'stile'; cat = null; toStep(2); }
    else if (k === 'dtab') setDtab(a);
    else if (k === 'mv') pickMove(a);
    else if (k === 'sk') pickSkill(a);
    else if (k === 'dsp') setDrv(a, c);
    else if (k === 'dtg') toggleDrv(a);
    else if (k === 'turn') turn(+a);
    else if (k === 'rndlook') randomLook();
    else if (k === 'drrnd') randomDrv();
    else if (k === 'back') { if (!goBack() && onExit) onExit(); }
  }
  function setDtab(a) { if (D.tab === a) return; D.tab = a; statFocus = null; D.rail = DRAIL[a][0][0]; paintAll(); slideIn(elBand.children, 0, 14, 40); }
  // browsing: the option under the pointer or the keyboard focus is previewed without being fitted
  function browse(next) {
    const same = (hv === null && next === null) || (hv && next && hv.k === next.k && hv.id === next.id && hv.part === next.part);
    if (same) return;
    hv = next; showPreview();
  }
  // colour chips carry no label: the row caption shows the name of the one under the pointer or focus
  function caption(el) {
    for (const sm of elBand.querySelectorAll('.gx-sn small[data-def]')) sm.textContent = sm.dataset.def;
    const sec = el && el.closest && el.closest('.gx-sec'), sm = sec && sec.querySelector('.gx-sn small[data-def]');
    if (sm && el.dataset.name) sm.textContent = el.dataset.name;
  }
  const hvOf = el => {
    const [k, a, c] = el.dataset.gx.split(':');
    if (k === 'opt') return { k: 'part', part: a, id: c || '' };
    if (k === 'node') return { k: 'node', part: a, id: c || '' };
    if (k === 'fin') return { k: 'fin', part: a, id: c };
    if (k === 'liv') return { k: 'liv', id: a };
    if (k === 'bd') { const cu = parseLivery(garage.liveryOf(sel)); return { k: 'liv', id: customLivery('#' + a, cu && cu.trim ? cu.trim : null) }; }
    if (k === 'tr') { const cur = garage.liveryOf(sel), cu = parseLivery(cur), body = cu ? cu.body : ((LIVERIES[sel] || []).find(l => l.id === cur) || { color: '#f2f0ea' }).color; return { k: 'liv', id: customLivery(body, a ? '#' + a : null) }; }
    return null;
  };
  root.addEventListener('click', click);
  // every other button in here acts on the press too (the owner, 9 Dec 2026: "many garage buttons still use click"), through the same click(); keys and the pad keep coming
  // as clicks. Not the band's tiles (their own pointerdown above), not a button in a list that can scroll now (a touch there may start a swipe)
  onPress(root, (e, t) => { if (e.type === 'pointerdown') click({ target: t, detail: 0 }); }, 'button[data-gx]', t => (t.matches('.gx-tg') && elBand.contains(t)) || inScroller(t, root));
  root.addEventListener('focusin', e => {
    const b = e.target.closest && e.target.closest('[data-gx]'); if (!b) return;
    if (quiet) return;   // keep() putting the focus back after a repaint chooses nothing (a tap on Capiddi jumped back to Aspettu)
    tryOn(b);
    if (armed && b.dataset.gx !== armed) unarm();
    const [k, a] = b.dataset.gx.split(':');
    if (k === 'base') { if (sel !== a) { sel = a; pending = null; keep(() => { paintInfo(); for (const n of elBand.querySelectorAll('.gx-node')) n.setAttribute('aria-pressed', String(n === b)); }); showPreview(); } }
    else if (k === 'tab') { if (b.matches(':focus-visible') || document.querySelector('.pd-kb')) setGroup(a); }
    else if (k === 'rail') { if (!ob && document.querySelector('.pd-kb')) { if (step === 2) setCat(a); else setRail(a); } }
    else if (k === 'dtab') setDtab(a);
    else if (k === 'mv') { if (document.querySelector('.pd-kb')) { D.mlook = a; D.mlookAt = D.rail; keep(paintInfo); drawPortrait(); } }
    else if (k === 'sk') { if (document.querySelector('.pd-kb')) { D.klook = a; keep(paintInfo); } }
    else if (k === 'stat' || k === 'statnext') { /* the stat names only explain */ }
    else if (k === 'pow') {   // keys and pad: as a node, the power under the focus is looked at, and one not owned is up for sale
      const id = b.dataset.gx.split(':')[2] || '';
      if (document.querySelector('.pd-kb')) { cat = a; pending = powOwn(a, id) ? null : { k: 'part', part: a, id }; showPreview(); keep(() => { paintInfo(); for (const n of elBand.querySelectorAll('.gx-node')) n.setAttribute('aria-pressed', String(n === b)); }); }
    }
    else if (k === 'node') {   // keys and pad: the node under the focus is the one looked at, with its stats and price, as a vehicle in Mezzi
      const o = hvOf(b);
      if (document.querySelector('.pd-kb')) pending = o.id && !garage.ownsNode(o.part, o.id) ? o : null;
      hv = o; statFocus = null; showPreview();
      keep(() => { paintInfo(); for (const n of elBand.querySelectorAll('.gx-node')) n.setAttribute('aria-pressed', String(n === b)); });
    }
    else { browse(hvOf(b)); caption(b); if (k === 'fin') keep(paintInfo); }
  });
  elBand.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') tryOn(null); });
  root.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    tryOn(e.target.closest('[data-gx]'));
    const b = e.target.closest && e.target.closest('[data-gx]'); if (!b) return;
    const [k] = b.dataset.gx.split(':');
    if (k === 'opt' || k === 'liv' || k === 'bd' || k === 'tr' || k === 'fin') { browse(hvOf(b)); caption(b); if (k === 'fin') keep(paintInfo); }
    else if (k === 'node') { browse(hvOf(b)); keep(paintInfo); }   // the stats show what the node would give
  });
  root.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { tryOn(null); if (hv) browse(null); caption(null); } });
  garage.onChange(() => { if (entered) { paintAll(); } });   // a fare paid while the garage is open updates the wallet

  // ---- keys and pad in the column layout (Design A): four groups, the column, the band's tabs, the band, the right column ----
  const seen = el => !!el && el.getClientRects().length > 0 && !el.disabled && !el.closest('[hidden]');
  const groupEls = {
    col: () => [...elTabs.querySelectorAll('[data-nav]')].filter(seen),
    rail: () => [...elBand.querySelectorAll('.gx-rail [data-nav]')].filter(seen),
    band: () => [...elBand.querySelectorAll('[data-nav]')].filter(e => !e.closest('.gx-rail') && seen(e)),
    side: () => [...root.querySelectorAll('.gx-turn [data-nav], .gx-name input, .gx-side [data-nav]')].filter(seen),
  };
  const groupOf = el => (elTabs.contains(el) ? 'col' : el.closest('.gx-rail') ? 'rail' : elBand.contains(el) ? 'band' : el.closest('.gx-turn, .gx-name, .gx-side') ? 'side' : null);
  function nearest(from, list, dir) {   // the control the arrow points at: ahead of this one, the closest, a step to the side counting double
    const r = from.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bs = Infinity;
    for (const el of list) {
      if (el === from) continue;
      const q = el.getBoundingClientRect(), dx = q.left + q.width / 2 - cx, dy = q.top + q.height / 2 - cy;
      const ahead = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy, aside = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (ahead <= 2) continue;
      const sc = ahead + aside * 2; if (sc < bs) { bs = sc; best = el; }
    }
    return best;
  }
  const pressedIn = list => list.find(e => e.getAttribute('aria-pressed') === 'true') || list[0];
  const goTo = el => { if (el) { el.focus({ preventScroll: true }); if (el.closest('.gx-finrow,.gx-strip,.gx-rail')) el.scrollIntoView({ block:'nearest', inline:el.closest('.gx-strip')?'center':'nearest' }); } return true; };   // (the finishes' row scrolls sideways to the one in focus)
  const colRow = () => pressedIn(groupEls.col());
  const intoBand = () => { const b = groupEls.band(); return goTo(b.length ? pressedIn(b) : pressedIn(groupEls.rail())); };
  // returns true when the arrow was taken here (src/ui/ui.js move asks first)
  function nav(dir) {
    if (!entered || ob || !root.classList.contains('side')) return false;
    const a = document.activeElement, g = a && root.contains(a) ? groupOf(a) : null;
    if (!g) return goTo(colRow());
    const list = groupEls[g]();
    if (g === 'col') {
      if (dir === 'up' || dir === 'down') return goTo(list[list.indexOf(a) + (dir === 'down' ? 1 : -1)]);   // the focus picks the row (focusin)
      if (dir === 'right') return intoBand();
      return true;
    }
    if (g === 'rail') {
      if (dir === 'left' || dir === 'right') { const n = list[list.indexOf(a) + (dir === 'right' ? 1 : -1)]; return goTo(n || (dir === 'left' ? colRow() : null)); }
      if (dir === 'down') { const b = groupEls.band(); return goTo(nearest(a, b, 'down') || pressedIn(b)); }
      return true;
    }
    if (g === 'band') {
      const fr = a.closest('.gx-finrow');
      if (fr && (dir === 'left' || dir === 'right')) { const r = [...fr.querySelectorAll('[data-nav]')], m = r[r.indexOf(a) + (dir === 'right' ? 1 : -1)]; if (m) return goTo(m); if (dir === 'right') return true; }
      if (fr && dir === 'down') return true;
      const n = nearest(a, fr ? list.filter(e => !fr.contains(e)) : list, dir); if (n) return goTo(n);
      if (dir === 'left') return goTo(colRow());
      if (dir === 'right') return goTo(groupEls.side()[0]);
      if (dir === 'up') return goTo(pressedIn(groupEls.rail()));
      return true;
    }
    // the right column: Finitura, A casu, the buy button; on the driver screen the turn arrows and the name too
    const n = nearest(a, list, dir); if (n) return goTo(n);
    if (dir === 'left') { const b = groupEls.band(); return goTo(b.length ? pressedIn(b) : colRow()); }
    return true;
  }
  // B: from the band or the right column back to the column; from the column the shell closes the menu
  function back() {
    if (!entered) return false;
    if (!ob && root.classList.contains('side')) {
      const a = document.activeElement, g = a && root.contains(a) ? groupOf(a) : null;
      if (g && g !== 'col') { colRow()?.focus({ preventScroll: true }); return true; }
      if (root.closest('.pd-hubbed')) return false;
    }
    return goBack();
  }

  return {
    enter() {
      entered = true; lastCash = null; sel = Q.get('gveh') && vehicleById(Q.get('gveh')) ? vehicleById(Q.get('gveh')).id : garage.type; pending = null; hv = null; popT = 0;
      document.documentElement.classList.add('pd-in-garage'); scene.enter(garage.lookOf(sel));
      step = 1; fromMenu = false; ob = null;
      document.documentElement.classList.add('pd-in-garage-ui');
      if (wantOb) { const o = wantOb; wantOb = null; obStart(o); return; }
      paintAll(); showPreview();
      if (Q.get('gstep') === '2' && garage.ownsVehicle(sel)) { const c = Q.get('gcat'), g = GROUPS.find(x => x[2] && c && x[2].includes(c)); group = g ? g[0] : 'stile'; cat = c; toStep(2); }
      if (wantDriver) { wantDriver = false; fromMenu = true; toDriver(); }   // the Autista card of the main menu and the welcome screen's button (src/ui/ui.js)
      if (Q.get('gstep') === 'driver') { if (Q.get('gtab') && DTABS.some(t => t[0] === Q.get('gtab'))) D.tab = Q.get('gtab'); toDriver(); }
    },
    onboardNext(o) { wantOb = o; },
    driverNext() { wantDriver = true; },
    // the one menu's tabs (src/ui/ui.js): Garage and Autista are the same place
    view: () => (step === 3 ? 'driver' : 'garage'),
    onboarding: () => !!ob,
    show(which) { if (!entered || ob) return; if (which === 'driver') { fromMenu = true; toDriver(); } else { fromMenu = false; toStep(1); } },
    leave() { tryOn(null); entered = false; ob = null; if (document.activeElement === elNameIn) elNameIn.blur(); pending = null; hv = null; scene.leave(); document.documentElement.classList.remove('pd-in-garage', 'pd-in-garage-ui'); },
    render() { if (entered) paintAll(); },
    applyLang() { if (entered) paintAll(); },
    // Esc / B: one step back; returns false at step 1 so the shell leaves the garage
    back,
    nav,
    // the control the shell focuses when the screen opens
    focusEl: firstEl,
    tick(dt) { if (popT > 0) { popT -= dt; if (popT <= 0) keep(paintTop); } },
  };
}
