// The player's five Sciarra stats (the owner, 7 Dec 2026: "the unlockables should be only moves, the stats should be purchased individually, and cost
// progressively more"; "5 for the player and 5 for the driving"; everyone starts at level 1 and every stat goes to 10). Shown in the Picciuattu screen
// (src/garage/garage-ui.js, the Sciarra tab and the Mossi tab) with the Garage's own stat panel. The fight reads perks() (passed to createDuel in
// src/sciarra/sfida-rules.js). Bought with euros, kept on this device (localStorage pd.sfida.stats). The moves are bought in Mossi (src/sciarra/mossi.js).
// EFFECT is the one table the balance work tunes. All names and texts are DRAFTS (Cademia Siciliana check).
import { garage } from '../garage/garage.js';
const KEY = 'pd.sfida.stats', OLD = 'pd.sfida.skills', MOVES_KEY = 'pd.sfida.bought';
const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit only */ } };

export const MAX_LEVEL = 10;
// the price of the next level, by the level you are at (1 -> 2 costs PRICE[1]); every step costs more (EUR 15/min of play, the mission-pay rule)
export const PRICE = [0, 20, 30, 45, 65, 90, 120, 155, 195, 240];
// [id, it name, en name, it line, en line, it "with this", en "with this"]
export const STATS = [
  { id: 'forza', it: 'Forza', en: 'Strength', line_it: 'Quantu fannu mali i tò mossi.', line_en: 'How much your moves hurt.', unit_it: '% cchiù dannu', unit_en: '% more damage' },
  { id: 'pacienza', it: 'Panza', en: 'Patience', line_it: 'Quantu reggi prima ri pèrdiri a sciarra.', line_en: 'How much you take before you lose the fight.', unit_it: 'panza', unit_en: 'patience' },
  { id: 'ciatu', it: 'Ciatu', en: 'Breath', line_it: 'Quantu ciatu ti runa a barra quannu s’inchi.', line_en: 'How much breath the bar gives you when it fills.', unit_it: '% cchiù ciatu', unit_en: '% more breath' },
  { id: 'lestizza', it: 'Velocitudini', en: 'Speed', line_it: 'Quantu prestu s’inchi a tò barra.', line_en: 'How fast your bar fills.', unit_it: '% cchiù lestu', unit_en: '% faster' },
  { id: 'parata', it: 'Parata', en: 'Parry', line_it: 'Quantu botta ti leva ri ncuaḍḍu.', line_en: 'How much of every hit it takes off you.', unit_it: '% râ botta', unit_en: '% of the hit' },
];
// what each level gives (index = level - 1). Level 1 is what everyone has: the fight as it was tuned before the stats.
export const EFFECT = {
  forza: [1.0, 1.111, 1.222, 1.333, 1.444, 1.556, 1.667, 1.778, 1.889, 2.0],        // x damage on every hit of every move (a flat +1..+5 made the free Buaffa and the Timpesta run away)
  pacienza: [0, 5, 9, 14, 18, 23, 27, 32, 36, 41],                          // + Pacienza (40 at level 1; +4 a level beat every other stat in PvP)
  ciatu: [0.0, 0.042, 0.084, 0.127, 0.169, 0.211, 0.253, 0.296, 0.338, 0.38],             // how much more breath a tap (or a second held) gives: 1 + this (src/sciarra/sfida-rules.js breathe). 1.44 at the top left the taps without weight at high levels (the bots of 11 Dec 2026)
  ciatu0: [0, 0, 1, 1, 1, 2, 2, 2, 3, 3],                                   // + breath at the start (2 at level 1)
  lestizza: [1.0, 0.958, 0.916, 0.873, 0.831, 0.789, 0.747, 0.704, 0.662, 0.62], // the bar's time (and the charge is 1/this faster)
  parata: [0.0, 0.056, 0.111, 0.167, 0.222, 0.278, 0.333, 0.389, 0.444, 0.5],           // the share taken off every hit, by itself (there is no parry by hand any more: the owner, 11 Dec 2026)
  parataWin: [1, 1.08, 1.16, 1.24, 1.32, 1.4, 1.48, 1.56, 1.64, 1.72],      // x what each tap of a block adds to its bar (src/sciarra/sfida.js braceUp; it was the timed parry's window)
};
export const stat = id => STATS.find(s => s.id === id) || null;
// the number the screen shows for a stat at a level ("Cu chistu: +1 dannu")
export function amount(id, lv) {
  const e = EFFECT[id][Math.max(1, Math.min(MAX_LEVEL, lv)) - 1];
  return id === 'lestizza' ? Math.round((1 / e - 1) * 100) : id === 'parata' ? Math.round(e * 100) : id === 'forza' ? Math.round((e - 1) * 100) : id === 'ciatu' ? Math.round(e * 100) : e;
}

// The skill tree of before (staging only, 7 Dec 2026) is gone: its perks are paid back once, its move nodes become bought moves.
const OLD_PERK_EUR = { manuPisanti: 25, manuFerru: 50, carrica: 80, occhiu: 50, testaFina: 50, cuntrattaccu: 80, vuciRossa: 50, mircatu: 80, pacienza: 25, ciatuLongu: 50, sanguFriddu: 80 };
const OLD_MOVE = { timpesta: 'timpesta', malataliata: 'taliata', pigghiata: 'sfuttuta', abbanniata: 'abbanniata', reddibull: 'rifiatu' };
(function migrate() {
  const old = get(OLD, null); if (!Array.isArray(old) || !old.length) return;
  let back = 0; const moves = get(MOVES_KEY, []); const mv = Array.isArray(moves) ? moves : [];
  for (const id of old) { if (OLD_PERK_EUR[id]) back += OLD_PERK_EUR[id]; else if (OLD_MOVE[id] && !mv.includes(OLD_MOVE[id])) mv.push(OLD_MOVE[id]); }
  put(MOVES_KEY, mv); put(OLD, []);
  if (back) try { garage.credit(back); } catch (e) { /* the garage pays it back next time */ }
})();

export function levels() { const s = get(KEY, {}), o = {}; for (const { id } of STATS) { const v = s && s[id] | 0; o[id] = Math.max(1, Math.min(MAX_LEVEL, v || 1)); } return o; }
export const level = id => levels()[id] || 1;
export const bought = () => STATS.reduce((n, s) => n + level(s.id) - 1, 0);   // levels bought, of STATS.length * (MAX_LEVEL - 1)
export const total = () => STATS.length * (MAX_LEVEL - 1);
export const nextPrice = id => { const lv = level(id); return lv >= MAX_LEVEL ? 0 : PRICE[lv]; };
export const maxed = id => level(id) >= MAX_LEVEL;
export const affords = id => !maxed(id) && garage.cash >= nextPrice(id);
export const canBuy = id => !!stat(id) && affords(id);
export function buy(id) { if (!canBuy(id)) return false; const p = nextPrice(id), s = levels(); garage.charge(p); s[id]++; put(KEY, s); return true; }

// The risk premium is paid once per ring, including in co-op.
const PREMIUM = [0, 3, 8, 15, 25];
export const winPay = (beaten, danger = 1) => 10 + 5 * Math.max(1, beaten | 0) + (PREMIUM[danger - 1] || 0);
export function earn(beaten, danger) { const p = winPay(beaten, danger); garage.credit(p); return p; }

// what the levels add up to, for the fight (the same shape the skill tree gave, so src/sciarra/sfida-rules.js reads it unchanged). lv: other levels (a preview, or a remote player)
export function perks(lv = levels()) {
  const at = (id, t = id) => EFFECT[t][Math.max(1, Math.min(MAX_LEVEL, lv[id] | 0 || 1)) - 1], f = at('forza'), atb = at('lestizza'), avg = STATS.reduce((t, s) => t + Math.max(1, Math.min(MAX_LEVEL, lv[s.id] | 0 || 1)), 0) / STATS.length;
  return { lv: avg, dmgK: f, costLess: {}, pac: at('pacienza'), ciatu0: at('ciatu', 'ciatu0'), ciatuBar: at('ciatu'), parryWin: at('parata', 'parataWin'), atbK: atb, parryK: at('parata'), parryCiatu: 0, windK: 1 / atb };
}
