// The Sciarra moves the player owns and the four they have on (the owner picked "a Mossi row in Autista", 6 Dec 2026). Shared by the Autista screen
// (src/garage/garage-ui.js, the Mossi tab) and the fight (src/sciarra/sfida.js reads loadout() when a ring opens, and addWin() when one is won).
// Kept on this device (localStorage pd.sfida.moves, pd.sfida.wins, pd.sfida.bought). How a move is unlocked (UNLOCK): from the start, or bought here. All names, lines and unlock texts are DRAFTS (Cademia Siciliana check).
import { PLAYER, MOVES, POOL, STYLE_NAME } from './sfida-rules.js';
import { garage, TREES } from '../garage/garage.js';
import * as skills from './skills.js';

const KEY = 'pd.sfida.moves', WINS = 'pd.sfida.wins';
export const KIT = PLAYER.moves;   // the four on before the player picks, of those owned
const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* kept for this visit only */ } };

// what each move does, for the Autista screen
export const DESC = {
  buaffa: ['Na buaffa rapida. Un costa nianti.', 'A quick slap. Costs nothing.'],
  scuppuluni: ['Un colpu darreri â testa: ti torna quasi mezzu ciatu.', 'A flick on the back of the head: you get about half a breath back.'],
  arriviessa: ['Na buaffa â riversa, cô dorsu râ manu.', 'A backhand slap.'],
  timpulata: ['Na timpulata fuaitti.', 'A big slap.'],
  timpesta: ['Tri timpulati una arreri l’àutra: cu cchiù nemici, ognunu pigghia la sua.', 'Three slaps in a row: with more foes, each one takes its own.'],
  finta: ['Fai finta: iḍḍu s’allanca e trùppica.', 'A feint: he lunges past and trips.'],
  taliata: ['U talìi bonu: a so prossima botta è cchiù moḍḍa.', 'Stare him down: his next hit is softer.'],
  abbanniata: ['Abbanni comu ô mercatu: pigghia a tutti.', 'A market cry that hits everyone.'],
  sfuttuta: ['U sfutti davanti a tutti.', 'Mock him in front of everyone.'],
  clacsonata: ['U clacson rû tò mezzu pigghia a tutti. Sulu cu mezzu pusteggiatu vicinu.', 'Your ride’s horn hits everyone. Only with it parked nearby.'],
  quasiatta: ['Mi liavu a scaippa e ti tiru a quasiatta: u fetu arriva a tutti, e a so prossima botta è cchiù moḍḍa.', 'Shoe off, sock thrown: the stink reaches every foe and makes their next hit softer.'],
  unghiu: ['Taggha faccia cu l’unghiu rû piari: un caucio ri piari nudu, fuaitti.', 'A barefoot high kick across the face: one big hit.'],
  tistata: ['Na tistata. U prossimu cuippu dû nimicu fa 3 danni in menu.', 'A headbutt. Their next hit deals 3 less damage.'],
  tappina: ['A tappina ri mè matri. Ti pigghia quannu va e quannu torna.', 'Mum’s slipper. Hits once on the way out and again on the way back.'],
  tubbiciantu: ['Di unni u nisciu? Un giru e PÒNK! Tutti si pìgghianu a botta e a prossima so è cchiù moḍḍa.', 'Where was he keeping that?! One spin hits everyone and weakens their next hit.'],
  pignatello: ['U pugnu chiusu ri ncapu â testa: viri i stiḍḍi e a so prossima botta è cchiù moḍḍa.', 'A closed fist down on the head: he sees stars and his next hit is softer.'],
  rifiatu: ['+12 panza. In PvP una volta per sfida.', '+12 patience. Once per PvP duel.'],
};
// how a move is unlocked (none: from the start). The only unlocks are moves, bought here with euros (the owner, 7 Dec 2026); s: the card's tag
export const UNLOCK = {
  timpesta: { eur: 60 }, abbanniata: { eur: 60 }, rifiatu: { eur: 40 }, quasiatta: { eur: 40 }, unghiu: { eur: 50 }, pignatello: { eur: 40 }, tubbiciantu: { eur: 100 }, tappina: { eur: 50 },
};
const BOUGHT = 'pd.sfida.bought';
export const bought = () => { const b = get(BOUGHT, []); return Array.isArray(b) ? b : []; };
export const priceOf = id => (UNLOCK[id] && UNLOCK[id].eur) || 0;
export const canBuy = id => POOL.includes(id) && !owns(id) && !!priceOf(id) && garage.cash >= priceOf(id);
export function buy(id) { if (!canBuy(id)) return false; garage.charge(priceOf(id)); put(BOUGHT, [...bought(), id]); return true; }
export const wins = () => get(WINS, 0) | 0;
const hasHorn = () => (TREES.horn?.nodes || []).some(n => garage.ownsNode('horn', n.id));
export function owns(id) {
  if (!POOL.includes(id)) return false;
  const u = UNLOCK[id]; if (!u) return true;
  if (u.eur) return bought().includes(id);
  if (u.horn) return hasHorn();
  return wins() >= (u.wins || 0);
}
// a Sciarra won: returns the moves it unlocked
// fights with other players online (src/online/sciarra-net.js): wins and losses, kept here, shown on the challenge card. No money for them (no farming)
export const pvpRecord = () => { const r = get('pd.sfida.pvp', null); return { w: Math.max(0, (r && r.w) | 0), l: Math.max(0, (r && r.l) | 0) }; };
export function pvpAdd(won, n = 1) { const r = pvpRecord(); if (won) r.w = Math.max(0, r.w + n); else r.l = Math.max(0, r.l + n); put('pd.sfida.pvp', r); return r; }   // n -1: taken back (a loss that turned out to be a draw)
export function addWin(beaten = 1, danger = 1) { const had = POOL.filter(owns); put(WINS, wins() + 1); skills.earn(beaten, danger); return POOL.filter(id => owns(id) && !had.includes(id)); }
// the four on: the saved pick where every one is still owned, else filled from the kit and then the rest owned
export function loadout() {
  const s = get(KEY, null), out = [];
  for (const id of Array.isArray(s) ? s : []) if (owns(id) && !out.includes(id)) out.push(id);
  for (const id of [...KIT, ...POOL]) if (out.length < 4 && owns(id) && !out.includes(id)) out.push(id);
  return out.slice(0, 4);
}
// put a move in slot i (if it is already on, the two swap)
export function setSlot(i, id) {
  if (!owns(id)) return false;
  const l = loadout(), j = l.indexOf(id);
  if (j >= 0) l[j] = l[i]; l[i] = id; put(KEY, l); return true;
}
export const moveName = (id, li) => [MOVES[id].it, MOVES[id].en][li];
export const styleOf = (id, li) => STYLE_NAME[MOVES[id].style][li];

// the style icons (line drawings), for the fight's cards and the Autista screen
const ICON = {
  manu: '<path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  testa: '<circle cx="12" cy="8" r="4.5"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
  vuci: '<path d="M4 10v4h3l5 4V6l-5 4z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M19 6a8 8 0 0 1 0 12"/>',
  cori: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
};
// who a move hits (MOVES[id].target), the owner's pick 9 Dec 2026: a ring with a dot (one foe), three dots (every foe standing), a turning arrow (yourself). Labels are DRAFTS (Cademia Siciliana check)
const TARGET_ICON = {
  one: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/>',
  all: '<circle cx="12" cy="5.5" r="3.2" fill="currentColor"/><circle cx="5.5" cy="17.5" r="3.2" fill="currentColor"/><circle cx="18.5" cy="17.5" r="3.2" fill="currentColor"/>',
  self: '<path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 3.5v5h-5"/>',
};
const TARGET_NAME = { one: ['A unu', 'One'], all: ['A tutti', 'All'], self: ['A tia', 'You'] };
export const targetOf = id => (MOVES[id] && MOVES[id].target) || 'one';
export const targetName = (id, li) => TARGET_NAME[targetOf(id)][li];
export const targetIcon = id => `<svg class="tg-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TARGET_ICON[targetOf(id)]}</svg>`;
export const styleIcon = st => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[st] || ICON.cori}</svg>`;
