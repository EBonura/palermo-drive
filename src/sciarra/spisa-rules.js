// Ordered ids are also the item codes on the co-op wire. Only append.
export const CODES = 'calia pollanca rollo pizzetta sfinciuni barchetta sticca mangia panelle accarne abburru babbaluci mieusa pasta triplo ascarettu iris brioscia cannualu setteveli azzusa autista cafe forst vinu zibibbu ceres killer pietro arancia'.split(' ');
const heal = { calia:4, pollanca:6, arancia:6, rollo:8, pizzetta:8, sfinciuni:10, barchetta:10, sticca:8, mangia:6, panelle:12, accarne:16, abburru:10, babbaluci:4, mieusa:20, pasta:30, triplo:Infinity, iris:8, brioscia:6 };
const breath = { mangia:3, abburru:2, ascarettu:2, iris:2, brioscia:2, cannualu:3, setteveli:1, azzusa:2, forst:2, zibibbu:2 };
export const alcohol = {forst:1, vinu:2, zibibbu:1, ceres:2, killer:3};
const free = id => id==='calia' || id==='pietro' || id==='autista';
// Every fighter gets their own allowance, including the co-op partner.
export const FIGHT_ITEM_LIMIT=2;
export const MEAL_MAX=20;
export const COFFEE_RATE=1.3;
export function initFood(d, bonus=0, glasses=0, heavy=0, pvpItems=false) {
  if ((!d.district && !pvpItems) || d.you.food) return;
  bonus=Math.min(MEAL_MAX,bonus);
  d.you.max += bonus;
  d.you.pac += bonus;
  d.you.food = {uses:0, bonus, heavy, glasses, coffee:0, boost:0, shield:0, lighter:false, layers:0, snails:0};
}
export function allowed(d,id) {
  const y=d.you, f=y.food;
  if (!f || d.over || f.uses>=FIGHT_ITEM_LIMIT || !CODES.includes(id)) return false;
  if (id==='pietro') return !f.lighter;
  if (id==='autista') return f.heavy>0;
  if (alcohol[id] || ['sticca','pizzetta','babbaluci','setteveli','cafe'].includes(id)) return true;
  return !!((heal[id] && y.pac<y.max) || (breath[id] && y.sciatu<10) ||
    (f.heavy && (id==='ascarettu' || id==='azzusa')));
}
export function rate(y) {
  const f=y.food;
  return f ? (f.heavy ? .7 : 1)*(f.coffee ? COFFEE_RATE : 1) : 1;
}
export function foodTurn(y, attack) {
  const f=y.food;
  if (!f) return;
  if (attack && f.boost) f.boost--;
  if (f.coffee) f.coffee--;
  if (f.heavy) f.heavy--;
  if (f.layers) { f.layers--; if (!(f.layers%2)) y.sciatu=Math.min(10,y.sciatu+1); }
  if (f.snails) { f.snails--; y.pac=Math.min(y.max,y.pac+4); }
}
export function eat(d,id,target=0) {
  if (!allowed(d,id)) return null;
  const y=d.you, f=y.food;
  f.uses++;
  if (!free(id)) foodTurn(y,false);
  y.pac=Math.min(y.max,y.pac+(heal[id]||0));
  y.sciatu=Math.min(10,y.sciatu+(breath[id]||0));
  f.glasses=Math.min(6,f.glasses+(alcohol[id]||0));
  if (f.glasses>=6) { y.pac=0; d.over='them'; }
  switch (id) {
    case 'pasta': f.heavy=2; break;
    case 'triplo': f.heavy=3; break;
    case 'autista': case 'ascarettu': case 'azzusa': f.heavy=0; break;
    case 'cafe': f.coffee=3; break;
    case 'vinu': f.shield=3; break;
    case 'ceres': case 'zibibbu': case 'killer':
      f.boost=id==='ceres'?3:1;
      f.mult=id==='killer'?2:1.3; break;
    case 'babbaluci': f.snails=3; break;
    case 'setteveli': f.layers=6; break;
    case 'sticca': for(const foe of d.foes) foe.weak=Math.max(foe.weak,2); break;
    case 'pietro': {
      const foe=d.foes[target];
      if (foe) foe.weak=Math.max(foe.weak,3);
      f.lighter=true;
    }
  }
  // Free actions still count towards the per-fight limit.
  if (free(id)) return 0;
  return id==='pizzetta' ? .5 : 1;
}

export function drinkPower(f) {
  if (!f) return 1;
  return (1+.06*f.glasses)*(f.boost ? f.mult : 1);
}
export function shieldHits(hits,f) {
  if (f?.shield) {
    for (let i=0; i<hits.length && f.shield; i++,f.shield--) hits[i]=Math.round(hits[i]*.7);
  }
  return hits;
}
