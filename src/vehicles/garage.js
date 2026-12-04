// Garage data: the seven bases, the customisation catalogue, the fare wallet and the saved setup of each base. Owned by the driving work.
// Pure data and persistence (no three.js), so the shell (src/garage-ui.js) and the vehicle (src/vehicle.js) can both import it.
//
// The garage works in two steps: choose a BASE vehicle (VEHICLES), then customise it by category (CATEGORIES -> PARTS, LIVERIES).
// Every base remembers its own paint and parts (st.cfg[base]); the last base you used is the one you drive. Parts you buy stay
// yours and can be fitted to any base they apply to (partOpts).
//
// Money: the "Turisti affamati" mode credits every paid fare by dispatching a 'pd-fare' window event ({ detail: { amount } },
// see the one-line hook in src/missions.js). The wallet persists in localStorage and is spent on vehicles and parts in the Garage.
// The wallet can be in debt: charge() (the pen sellers, src/event-penna.js) takes the whole sum even when it is not there. Nothing can be bought while it is below the price, fines and
// thefts (debit) take nothing from a wallet at or below zero, and fares pay the debt off first.
// Test links: ?cash=500 (adds cash for this page load), ?own=all (everything unlocked, nothing saved),
// ?veh=vespa&liv=rosso&parts=spoiler:gt,neon:rosa,rims:spinner (forces the look for screenshots, nothing saved).
// A custom colour is a livery id "c" + body hex, optionally "-" + trim hex: ?liv=cc42f2a-f2f0ea

import { assetDefinition } from '../engine/assets/compiled-garage.js';
import { GARAGE_CATALOG_ID, resolveGarageLiveries } from '../../assets/traffic/garage-schema.js';

const KEY = 'palermoDrive.garage.v1';        // the save format is versioned inside the payload (ver 2: per-base setups)
const SETTINGS_KEY = 'palermoDrive.settings.v1';

const profile = assetDefinition(GARAGE_CATALOG_ID);
if (!profile) throw new Error('Missing compiled garage catalog. Regenerate the asset catalog.');
export const { vehicles: VEHICLES, eventVehicles: EVENT_VEHICLES, parts: PARTS, tabs: CATEGORIES, palette: PALETTE } = profile;
export const accessoryProfiles = profile.accessoryProfiles;
export const LIVERIES = resolveGarageLiveries(profile);
export const vehicleById = id => VEHICLES.find(v => v.id === id) || EVENT_VEHICLES.find(v => v.id === id) || VEHICLES[0];

export const defaultLivery = type => (LIVERIES[type] || LIVERIES.calessino)[0].id;

const HEX = /^[0-9a-f]{6}$/;
export const isCustomLivery = id => typeof id === 'string' && /^c[0-9a-f]{6}(-[0-9a-f]{6})?$/.test(id);
// '#rrggbb' pair of a custom id (trim may be null = the base's own), or null for a preset
export const parseLivery = id => isCustomLivery(id) ? { body: '#' + id.slice(1, 7), trim: id.length > 8 ? '#' + id.slice(8, 14) : null } : null;
const colorDigits = value => String(value).replace('#', '').toLowerCase();
export function customLivery(body, trim) {
  const base = colorDigits(body), digits = trim && colorDigits(trim);
  return 'c' + base + (digits && HEX.test(digits) ? '-' + digits : '');
}
const validLivery = (type, id) => (LIVERIES[type] || LIVERIES.calessino).some(l => l.id === id) || (type !== 'sulky' && isCustomLivery(id));

export const partById = id => PARTS.find(p => p.id === id);
const fits = (x, v) => (!x.kinds || x.kinds.includes(v.kind)) && (!x.only || x.only.includes(v.id)) && !(x.not && x.not.includes(v.id));
// the options of a part that fit a base (empty when the whole part does not apply)
export const partOpts = (part, typeId) => { const p = partById(part), v = vehicleById(typeId); return p && fits(p, v) && v.kind !== 'horse' ? p.opts.filter(o => fits(o, v)) : []; };
export const partApplies = (typeId, part, opt) => partOpts(part, typeId).some(o => o.id === opt);

// the tabs a base shows: paint always, the others only when something fits
export const categoriesFor = typeId => CATEGORIES.filter(c => c.paint || c.parts.some(p => partOpts(p, typeId).length));

// ---------------------------------------------------------------------------------------------
// State: st.cfg[base] = { liv, parts } is the saved setup of each base; st.type is the base you drive
// ---------------------------------------------------------------------------------------------
const st = { type: 'calessino', cfg: {}, owned: {}, cash: 0 };
let forced = false;       // test link overrides: nothing is saved
const listeners = new Set();
const params = typeof location === 'object' ? new URLSearchParams(location.search) : new URLSearchParams();

const cleanParts = (type, parts) => {
  const out = {};
  if (parts && typeof parts === 'object') for (const p of PARTS) { const o = parts[p.id]; if (typeof o === 'string' && partApplies(type, p.id, o)) out[p.id] = o; }
  return out;
};
const cfgOf = type => st.cfg[type] || (st.cfg[type] = { liv: defaultLivery(type), parts: {} });
for (const v of VEHICLES) cfgOf(v.id);

try {
  const s = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (s && typeof s === 'object') {
    if (VEHICLES.some(v => v.id === s.type)) st.type = s.type;
    if (s.owned && typeof s.owned === 'object') st.owned = s.owned;
    if (Number.isFinite(s.cash)) st.cash = s.cash;   // a debt is kept (charge below)
    if (s.cfg && typeof s.cfg === 'object') {              // ver 2: a setup per base
      for (const v of VEHICLES) { const c = s.cfg[v.id]; if (c && typeof c === 'object') st.cfg[v.id] = { liv: validLivery(v.id, c.liv) ? c.liv : defaultLivery(v.id), parts: cleanParts(v.id, c.parts) }; }
    } else {                                               // ver 1: one livery per vehicle and one set of parts worn by whatever you drove
      if (s.liv && typeof s.liv === 'object') for (const v of VEHICLES) if (validLivery(v.id, s.liv[v.id])) cfgOf(v.id).liv = s.liv[v.id];
      if (s.parts && typeof s.parts === 'object') cfgOf(st.type).parts = cleanParts(st.type, s.parts);
    }
  } else { // first run: keep the livery the old garage saved
    const old = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (old && typeof old.livery === 'string' && LIVERIES.calessino.some(l => l.id === old.livery)) cfgOf('calessino').liv = old.livery;
  }
} catch (e) { /* storage unavailable or damaged: defaults */ }

function save() {
  if (forced) return;
  try { localStorage.setItem(KEY, JSON.stringify({ ver: 2, type: st.type, cfg: st.cfg, owned: st.owned, cash: st.cash })); } catch (e) { /* storage unavailable */ }
}
const emit = () => { for (const f of listeners) { try { f(); } catch (e) { console.warn('garage listener', e); } } };

if (params.has('cash')) st.cash += Math.max(0, +params.get('cash') || 0);
if (params.get('own') === 'all') {
  forced = true;
  for (const v of VEHICLES) st.owned['v:' + v.id] = 1;
  for (const p of PARTS) for (const o of p.opts) st.owned[`p:${p.id}:${o.id}`] = 1;
}
if (params.has('veh') || params.has('liv') || params.has('parts')) {
  forced = true;
  const v = params.get('veh'); if (v && VEHICLES.some(x => x.id === v)) st.type = v;
  const l = params.get('liv'); if (l && validLivery(st.type, l)) cfgOf(st.type).liv = l;
  if (params.has('parts')) {
    const raw = {};
    for (const kv of params.get('parts').split(',')) { const [k, o] = kv.split(':'); if (k && o && partById(k)) raw[k] = o; }
    cfgOf(st.type).parts = cleanParts(st.type, raw);
  }
}

const ownedKey = {
  v: id => 'v:' + id,
  p: (part, opt) => `p:${part}:${opt}`,
};
function persistChange() {
  save();
  emit();
}
function buy(key, price) {
  if (st.cash < price) return false;
  st.cash -= price;
  st.owned[key] = 1;
  persistChange();
  return true;
}
export const garage = {
  get type() { return st.type; },
  get cash() { return st.cash; },
  get vehicle() { return vehicleById(st.type); },
  liveryOf(type = st.type) { return cfgOf(type).liv; },
  partsOf(type = st.type) { return cfgOf(type).parts; },
  get parts() { return cfgOf(st.type).parts; },
  // the look a base wears: { type, livery, parts: { spoiler: 'gt', ... } }; look() is the base you drive
  lookOf(type) { return { type, livery: this.liveryOf(type), parts: { ...cfgOf(type).parts } }; },
  look() { return this.lookOf(st.type); },
  ownsVehicle(id) { const v = vehicleById(id); return v.price === 0 || !!st.owned[ownedKey.v(id)]; },
  ownsPart(part, opt) { return !opt || !!st.owned[ownedKey.p(part, opt)]; },
  partPrice(part, opt) { const p = partById(part); const o = p && p.opts.find(x => x.id === opt); return o ? o.price : 0; },
  // everything below changes the saved state and notifies listeners
  setVehicle(id) { if (!VEHICLES.some(v => v.id === id)) return; st.type = id; persistChange(); },
  setLivery(id, type = st.type) { if (!validLivery(type, id)) return; cfgOf(type).liv = id; persistChange(); },
  setPart(part, opt, type = st.type) { if (opt && partApplies(type, part, opt)) cfgOf(type).parts[part] = opt; else delete cfgOf(type).parts[part]; persistChange(); },
  buyVehicle(id) {
    const v = vehicleById(id); if (this.ownsVehicle(id)) return true;
    return buy(ownedKey.v(id), v.price);
  },
  buyPart(part, opt) {
    return this.ownsPart(part, opt) || buy(ownedKey.p(part, opt), this.partPrice(part, opt));
  },
  // Fines (src/police.js): takes at most what the wallet holds and returns what was actually taken.
  debit(amount) { amount = Math.min(Math.max(0, Math.round(+amount) || 0), Math.max(0, st.cash)); if (amount > 0) { st.cash -= amount; persistChange(); } return amount; },
  // A price that is paid whatever the wallet holds (src/event-penna.js): the wallet may go below zero. Returns what was taken.
  charge(amount) { amount = Math.max(0, Math.round(+amount) || 0); if (amount > 0) { st.cash -= amount; persistChange(); } return amount; },
  credit(amount) { if (amount > 0 && Number.isFinite(amount)) { st.cash += amount; persistChange(); } },
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  // which parts a look wears that the player does not own (test links and previews): used by the garage to warn
  forced: () => forced,
};

// Hook for src/missions.js: every paid fare is credited here.
if (typeof addEventListener === 'function') addEventListener('pd-fare', e => { const a = e.detail && e.detail.amount; if (a > 0) garage.credit(a); });

// A look from outside (garage preview or a remote player): fills defaults and drops junk (including parts that do not fit the base).
export function cleanLook(l) {
  const type = l && (VEHICLES.some(v => v.id === l.type) || l.type === 'sulky') ? l.type : 'calessino';
  const list = LIVERIES[type], livery = l && validLivery(type, l.livery) ? l.livery : list[0].id;
  return { type, livery, parts: type === 'sulky' ? {} : cleanParts(type, l && l.parts) };
}
export const lookKey = l => `${l.type}|${l.livery}|${PARTS.map(p => (l.parts && l.parts[p.id]) || '').join(',')}`;

// Parts on the wire (src/online/wire.js carries them as invisible tag characters after the name): one 7 bit code for each fitted part, part index in PARTS (4 bits) then option index in that part (3 bits).
// PARTS and every part's options may only grow at the end, or a page from before would read the codes wrongly.
export const partCodes = (type, parts) => {
  const out = [];
  if (parts && type !== 'sulky') PARTS.forEach((p, pi) => { const oi = p.opts.findIndex(o => o.id === parts[p.id]); if (oi >= 0 && oi < 8 && pi < 16 && partApplies(type, p.id, parts[p.id])) out.push(pi << 3 | oi); });
  return out;
};
export const partsFromCodes = (type, codes) => {
  const parts = {};
  for (const c of codes || []) { const p = PARTS[c >> 3], o = p && p.opts[c & 7]; if (o) parts[p.id] = o.id; }
  return cleanParts(type, parts);
};

export function formatWallet(value) {
  const rounded = Math.round(Math.abs(value) * 2) / 2;
  return (value < 0 ? '−€ ' : '€ ') + rounded.toString().replace('.', ',');
}

// The player's name and offline toggle live in the multiplayer store (palermoDrive.net.v1).
const NET_KEY = 'palermoDrive.net.v1', NAME_MAX = 16;
let nameMem = null;
export function cleanName(v) {
  let t = String(v == null ? '' : v).replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\u115f\u1160\u3164\uffa0]/gu, '').trim().slice(0, NAME_MAX);
  if (/[\ud800-\udbff]$/.test(t)) t = t.slice(0, -1);
  return t.trim();
}
function netStore() {
  try {
    const o = JSON.parse(localStorage.getItem(NET_KEY) || 'null');
    return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
  } catch (e) { return {}; }
}
export function readOffline() { return !!netStore().offline; }
export function writeOffline(offline) {
  try { localStorage.setItem(NET_KEY, JSON.stringify({ ...netStore(), offline })); } catch (e) { /* private mode: fine */ }
}
export function readName() {
  if (nameMem !== null) return nameMem;
  const n = netStore().name;
  return typeof n === 'string' ? cleanName(n) : '';
}
export function writeName(name) {
  nameMem = name;
  try { localStorage.setItem(NET_KEY, JSON.stringify({ ...netStore(), name, offline: !!netStore().offline })); nameMem = null; } catch (e) { /* private mode: kept in memory */ }
  try { window.dispatchEvent(new CustomEvent('pd-name')); } catch (e) { /* ignore */ }
}
