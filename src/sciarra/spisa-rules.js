// Ordered ids are also the item codes on the co-op wire. Only append.
export const CODES = 'calia pollanca rollo pizzetta sfinciuni barchetta sticca mangia panelle accarne abburru babbaluci mieusa pasta triplo ascarettu iris brioscia cannualu setteveli azzusa autista cafe forst vinu zibibbu ceres killer pietro arancia'.split(' ');
const heal = { calia:4, pollanca:6, arancia:6, rollo:8, pizzetta:8, sfinciuni:10, barchetta:10, sticca:8, mangia:6, panelle:12, accarne:16, abburru:10, babbaluci:4, mieusa:20, pasta:30, triplo:Infinity, iris:8, brioscia:6 };
const breath = { mangia:3, abburru:2, ascarettu:2, iris:2, brioscia:2, cannualu:3, setteveli:1, azzusa:2, forst:2, zibibbu:2 };
export const alcohol = {forst:1, vinu:2, zibibbu:1, ceres:2, killer:3};
const free = id => id==='calia' || id==='pietro' || id==='autista';
// Pre-fight meals stack with a pocket item. Keep the largest heals for
// actions that cost time and do not also replenish breath.
export const PVP_MEAL_MAX=2;
export function initFood(d, bonus=0, glasses=0, heavy=0, pvpItems=false) {
  if ((!d.district && !pvpItems) || d.you.food) return;
  if (pvpItems) bonus=Math.min(PVP_MEAL_MAX,bonus);
  d.you.max += bonus;
  d.you.pac += bonus;
  d.you.food = {uses:0, pvp:pvpItems, bonus, heavy, glasses, coffee:0, boost:0, shield:0, lighter:false, layers:0, snails:0};
}
export function allowed(d,id) {
  const y=d.you, f=y.food;
  if (!f || d.over || f.uses>=(f.pvp?1:3) || !CODES.includes(id)) return false;
  if (id==='pietro') return !f.lighter;
  if (id==='autista') return f.heavy>0;
  if (alcohol[id] || ['sticca','pizzetta','babbaluci','setteveli','cafe'].includes(id)) return true;
  return !!((heal[id] && y.pac<y.max) || (breath[id] && y.sciatu<10) ||
    (f.heavy && (id==='ascarettu' || id==='azzusa')));
}
export function rate(y) {
  const f=y.food;
  return f ? (f.heavy ? .7 : 1)*(f.coffee ? (f.pvp?1.15:1.3) : 1) : 1;
}
export function foodTurn(y, attack) {
  const f=y.food;
  if (!f) return;
  if (attack && f.boost) f.boost--;
  if (f.coffee) f.coffee--;
  if (f.heavy) f.heavy--;
  if (f.layers) { f.layers--; if (!(f.layers%2)) y.sciatu=Math.min(10,y.sciatu+1); }
  if (f.snails) { f.snails--; y.pac=Math.min(y.max,y.pac+(f.pvp?1:4)); }
}
export function eat(d,id,target=0) {
  if (!allowed(d,id)) return null;
  const y=d.you, f=y.food;
  f.uses++;
  if (!free(id)) foodTurn(y,false);
  const hpCap=id==='babbaluci'||id==='calia' ? 1 : breath[id] ? 2 : 4;
  const hp=f.pvp ? Math.min(hpCap,heal[id]||0) : heal[id]||0;
  y.pac=Math.min(y.max,y.pac+hp);
  // Setteveli in PvP pays out on the second turn only.
  if (!f.pvp || id!=='setteveli') y.sciatu=Math.min(10,y.sciatu+Math.min(f.pvp?1:10,breath[id]||0));
  f.glasses=Math.min(6,f.glasses+(alcohol[id]||0));
  if (f.glasses>=6) { y.pac=0; d.over='them'; }
  switch (id) {
    case 'pasta': if (!f.pvp) f.heavy=2; break;
    case 'triplo': if (!f.pvp) f.heavy=3; break;
    case 'autista': case 'ascarettu': case 'azzusa': f.heavy=0; break;
    case 'cafe': f.coffee=3; break;
    case 'vinu': f.shield=f.pvp?2:3; break;
    case 'ceres': case 'zibibbu': case 'killer':
      f.boost=id==='ceres'?3:1;
      f.mult=f.pvp ? (id==='killer'?1.2:1.1) : (id==='killer'?2:1.3); break;
    case 'babbaluci': f.snails=3; break;
    case 'setteveli': f.layers=f.pvp?2:6; break;
    case 'sticca': for(const foe of d.foes) foe.weak=Math.max(foe.weak,2); break;
    case 'pietro': {
      const foe=d.foes[target];
      if (foe) foe.weak=Math.max(foe.weak,3);
      f.lighter=true;
    }
  }
  // Eating takes a fraction of a breath cycle. Only NPC fights grant a free refill.
  if (free(id)) return 0;
  if (f.pvp) return .25;
  return id==='pizzetta' ? .5 : 1;
}

export function drinkPower(f) {
  if (!f) return 1;
  // In duels only the drink's explicit buff increases damage. Going into
  // the ring with five glasses still carries the parry and blackout risks.
  return (f.pvp ? 1 : 1+.06*f.glasses)*(f.boost ? f.mult : 1);
}
export function shieldHits(hits,f) {
  if (f?.shield) {
    for (let i=0; i<hits.length && f.shield; i++,f.shield--) hits[i]=Math.round(hits[i]*(f.pvp ? .8 : .7));
  }
  return hits;
}
