// The Sciarra moves the player owns and the four they have on (the owner picked "a Mossi row in Autista", 6 Dec 2026). Shared by the Autista screen
// (src/garage-ui.js, the Mossi tab) and the fight (src/sfida.js reads loadout() when a ring opens, and addWin() when one is won).
// Kept on this device (localStorage pd.sfida.moves, pd.sfida.wins). How a move is unlocked (UNLOCK): from the start, from the Garage (the Cafuḍḍa powers, a horn),
// or by winning Sciarre. All names, lines and unlock texts are DRAFTS (Cademia Siciliana check).
import { MOVES, POOL, STYLE_NAME } from './sfida-rules.js';
import { garage, TREES } from './garage.js';
import * as skills from './skills.js';

const KEY = 'pd.sfida.moves', WINS = 'pd.sfida.wins';
export const KIT = ['buaffa', 'arriviessa', 'timpulata', 'scuppuluni'];   // the four on before the player picks, of those owned
const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* kept for this visit only */ } };

// what each move does, for the Autista screen
export const DESC = {
  buaffa: ['Na buaffa rapida. Nun costa nenti.', 'A quick slap. Costs nothing.'],
  scuppuluni: ['Un colpu darreri â testa: a tò barra torna cchiù prestu.', 'A flick on the back of the head: your bar comes back sooner.'],
  arriviessa: ['Na buaffa â riversa, cô dorsu râ manu.', 'A backhand slap.'],
  timpulata: ['Na timpulata forti.', 'A big slap.'],
  timpesta: ['Tri timpulati una arreri l’àutra.', 'Three slaps in a row.'],
  finta: ['Fai finta: iddu s’allanca e trùppica.', 'A feint: he lunges past and trips.'],
  taliata: ['U talìi bonu: a so prossima botta è cchiù moḍḍa.', 'Stare him down: his next hit is softer.'],
  abbanniata: ['Abbanni comu ô mercatu: pigghia a tutti.', 'A market cry that hits everyone.'],
  sfuttuta: ['U sfutti davanti a tutti.', 'Mock him in front of everyone.'],
  clacsonata: ['U clacson rô tò mezzu pigghia a tutti. Sulu cu mezzu pusteggiatu vicinu.', 'Your ride’s horn hits everyone. Only with it parked nearby.'],
  rifiatu: ['Na lattina e torni comu novu: +4 pacienza, +3 ciatu.', 'A can and you are good as new: +4 patience, +3 breath.'],
};
// how a move is unlocked (none: from the start). it/en: what the screen says to do
export const UNLOCK = {
  // from the skill tree (src/skills.js, the Mastrìa tab), the owner 7 Dec 2026
  timpesta: { s: ['Sciarra', 'Sciarra'], skill: 'timpesta', it: 'Timpesta ri timpulati nâ Sciarra, Manu', en: 'Storm of slaps in Sciarra, Hands' },
  taliata: { s: ['Sciarra', 'Sciarra'], skill: 'malataliata', it: 'Malataliata nâ Sciarra, Testa', en: 'Evil eye in Sciarra, Head' },
  sfuttuta: { s: ['Sciarra', 'Sciarra'], skill: 'pigghiata', it: 'Pigghiata pu’ culu nâ Sciarra, Vuci', en: 'Mockery in Sciarra, Voice' },
  abbanniata: { s: ['Sciarra', 'Sciarra'], skill: 'abbanniata', it: 'Abbanniata nâ Sciarra, Vuci', en: 'Market cry in Sciarra, Voice' },
  rifiatu: { s: ['Sciarra', 'Sciarra'], skill: 'reddibull', it: 'Reddibull nâ Sciarra, Cori', en: 'Reddibull in Sciarra, Heart' },
};
export const wins = () => get(WINS, 0) | 0;
const hasHorn = () => (TREES.horn?.nodes || []).some(n => garage.ownsNode('horn', n.id));
export function owns(id) {
  if (!POOL.includes(id)) return false;
  const u = UNLOCK[id]; if (!u) return true;
  if (u.skill) return skills.has(u.skill);
  if (u.cafudda) return garage.ownsPart('cafudda', u.cafudda);
  if (u.horn) return hasHorn();
  return wins() >= (u.wins || 0);
}
// a Sciarra won: returns the moves it unlocked
export function addWin(beaten = 1) { const had = POOL.filter(owns); put(WINS, wins() + 1); skills.earn(1 + beaten); return POOL.filter(id => owns(id) && !had.includes(id)); }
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
export const styleIcon = st => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[st] || ICON.cori}</svg>`;
