// The player's skill tree for the Sciarra (the owner, 7 Dec 2026: "I want the full proper skill tree"), in the Picciuattu screen (src/garage-ui.js, tab Mastrìa).
// Four branches of four nodes, bought in order with Rispettu, which is earned by winning fights (1 + 1 for each foe beaten). Each node gives a perk the
// fight reads (perks(), passed to createDuel in src/sfida-rules.js) or unlocks a move (src/mossi.js UNLOCK.skill). Kept on this device (localStorage).
// All names and texts are DRAFTS (Cademia Siciliana check).
import { garage } from './garage.js';
const KEY = 'pd.sfida.skills', PTS = 'pd.sfida.rispettu';
// the nodes that unlock a move are bought with money, not Rispettu (the owner, 7 Dec 2026)
const EUR = { timpesta: 60, malataliata: 30, pigghiata: 30, abbanniata: 60, reddibull: 40 };
const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* this visit only */ } };

// [id, cost, it name, en name, it text, en text, perk]
export const BRANCHES = [
  { id: 'manu', it: 'Manu', en: 'Hands', nodes: [
    ['manuPisanti', 1, 'Manu pisanti', 'Heavy hands', '+1 dannu ê mossi ri Manu.', '+1 damage on Manu moves.', { dmg: { manu: 1 } }],
    ['timpesta', 2, 'Timpesta ri timpulati', 'Storm of slaps', 'Sblocca a Timpesta: tri timpulati una arreri l’àutra.', 'Unlocks the Timpesta: three slaps in a row.', { move: 'timpesta' }],
    ['manuFerru', 2, 'Manu ri ferru', 'Iron hands', 'Àutru +2 dannu ê mossi ri Manu.', 'Another +2 damage on Manu moves.', { dmg: { manu: 2 } }],
    ['carrica', 3, 'Carricata', 'Wound up', 'Ogni tuccata carrica cchiù assai: u giallu arriva prima.', 'Each tap charges more: the gold comes sooner.', { windK: 1.35 }],
  ] },
  { id: 'testa', it: 'Testa', en: 'Head', nodes: [
    ['malataliata', 1, 'Malataliata', 'Evil eye', 'Sblocca a Malataliata.', 'Unlocks the Malataliata.', { move: 'taliata' }],
    ['occhiu', 2, 'Occhiu vispu', 'Sharp eye', 'Na parata leva dui terzi râ botta, no a mità.', 'A parry takes off two thirds of the hit, not half.', { parryK: 0.67 }],
    ['testaFina', 2, 'Testa fina', 'Sharp mind', '+1 dannu ê mossi ri Testa.', '+1 damage on Testa moves.', { dmg: { testa: 1 } }],
    ['cuntrattaccu', 3, 'Cuntrattaccu', 'Counter', 'Ogni parata ti duna 1 ciatu.', 'Every parry gives you 1 breath.', { parryCiatu: 1 }],
  ] },
  { id: 'vuci', it: 'Vuci', en: 'Voice', nodes: [
    ['pigghiata', 1, 'Pigghiata pu’ culu', 'Mockery', 'Sblocca a Pigghiata pu’ culu.', 'Unlocks the mockery.', { move: 'sfuttuta' }],
    ['vuciRossa', 2, 'Vuci rossa', 'Loud voice', '+1 dannu ê mossi ri Vuci.', '+1 damage on Vuci moves.', { dmg: { vuci: 1 } }],
    ['abbanniata', 2, 'Abbanniata', 'Market cry', 'Sblocca l’Abbanniata: pigghia a tutti.', 'Unlocks the Abbanniata: hits everyone.', { move: 'abbanniata' }],
    ['mircatu', 3, 'Vuci ri mircatu', 'Market voice', 'I mossi ri Vuci costanu 1 ciatu in menu.', 'Vuci moves cost 1 breath less.', { costLess: { vuci: 1 } }],
  ] },
  { id: 'cori', it: 'Cori', en: 'Heart', nodes: [
    ['pacienza', 1, 'Santa pacienza', 'Patience', '+6 pacienza.', '+6 patience.', { pac: 6 }],
    ['reddibull', 2, 'Reddibull', 'Reddibull', 'Sblocca u Reddibull: +4 pacienza, +3 ciatu.', 'Unlocks the Reddibull: +4 patience, +3 breath.', { move: 'rifiatu' }],
    ['ciatuLongu', 2, 'Ciatu longu', 'Long breath', 'Accumenci cu 2 ciatu cchiossai.', 'Start with 2 more breath.', { ciatu0: 2 }],
    ['sanguFriddu', 3, 'Sangu friddu', 'Cold blood', 'A tò barra s’inchi 15% cchiù prestu.', 'Your bar fills 15% faster.', { atbK: 0.85 }],
  ] },
];
const NODES = new Map(); for (const b of BRANCHES) b.nodes.forEach((n, i) => NODES.set(n[0], { id: n[0], cost: n[1], it: n[2], en: n[3], dit: n[4], den: n[5], perk: n[6], eur: EUR[n[0]] || 0, branch: b.id, tier: i, prev: i ? b.nodes[i - 1][0] : null }));
export const node = id => NODES.get(id) || null;

export const owned = () => { const s = get(KEY, []); return Array.isArray(s) ? s.filter(id => NODES.has(id)) : []; };
export const has = id => owned().includes(id);
const earned = () => get(PTS, 0) | 0;
const spent = () => owned().reduce((t, id) => t + (NODES.get(id).eur ? 0 : NODES.get(id).cost), 0);
export const points = () => Math.max(0, earned() - spent());
export function earn(n) { put(PTS, earned() + Math.max(0, n | 0)); }   // src/mossi.js addWin: 1 + the foes beaten
export function lockedBy(id) { const n = NODES.get(id); return n && n.prev && !has(n.prev) ? n.prev : null; }
export const affords = id => { const n = NODES.get(id); return !!n && (n.eur ? garage.cash >= n.eur : points() >= n.cost); };
export function canBuy(id) { const n = NODES.get(id); return !!n && !has(id) && !lockedBy(id) && affords(id); }
export function buy(id) { if (!canBuy(id)) return false; const n = NODES.get(id); if (n.eur) garage.charge(n.eur); put(KEY, [...owned(), id]); return true; }
export const tierOf = branch => owned().filter(id => NODES.get(id).branch === branch).length;   // how far along that branch

// what the owned nodes add up to, for the fight
export function perks() {
  const p = { dmg: {}, costLess: {}, pac: 0, ciatu0: 0, atbK: 1, parryK: 0.5, parryCiatu: 0, windK: 1 };
  for (const id of owned()) {
    const k = NODES.get(id).perk;
    for (const s in k.dmg || {}) p.dmg[s] = (p.dmg[s] || 0) + k.dmg[s];
    for (const s in k.costLess || {}) p.costLess[s] = (p.costLess[s] || 0) + k.costLess[s];
    p.pac += k.pac || 0; p.ciatu0 += k.ciatu0 || 0; p.parryCiatu += k.parryCiatu || 0;
    if (k.atbK) p.atbK *= k.atbK; if (k.windK) p.windK *= k.windK; if (k.parryK) p.parryK = Math.max(p.parryK, k.parryK);
  }
  return p;
}
