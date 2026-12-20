import {glassSeconds} from '../streetlife/drink-clock.js';
import { ITEMS, unitPrice } from './items.js';

// Money and stock live in one garage save. Wall time keeps ice melting across reloads.
export function createSpisa({wallet, consumed, drunk, car, maxLife = () => 40, now = Date.now, lend = () => true, english = () => false, notify = () => {}, blackout = () => {}}) {
  const saved = wallet.spisa || {};
  // Store only persistent damage. Stat upgrades add life and meal bonuses
  // remain temporary. Repeated losses never reduce life below half.
  let injury = Number.isSafeInteger(saved.injury) && saved.injury>0 ? Math.floor(Math.min(saved.injury,maxLife()/2)) : 0;
  const life = () => {
    const max = maxLife();
    return { current: Math.max(Math.ceil(max/2), max-injury), max };
  };
  function knockout() { injury = Math.floor(maxLife()/2); save(); }
  function recoverLife() {
    if (!injury) return;
    injury = 0;
    save();
  }
  function restore(id) {
    return Math.min(injury, id==='triplo' ? injury : 2*(ITEMS[id]?.panza || 0));
  }
  const bag = Object.create(null), recent = [];
  const positive = n => Number.isSafeInteger(n) && n > 0;
  for (const id of Array.isArray(saved.recent) ? saved.recent : []) {
    if (Object.hasOwn(ITEMS,id) && positive(saved.bag?.[id]) && !bag[id]) {
      bag[id] = saved.bag[id];
      recent.push(id);
    }
  }
  const expiry = n => positive(n) ? n : 0;
  const ice = Array.isArray(saved.ice) ? saved.ice.filter(b => positive(b?.until) && positive(b.qty)) : [];
  bag.ascarettu = ice.reduce((s,b)=>s+b.qty,0);
  let meal = ITEMS[saved.meal]?.panza ? saved.meal : '', until = expiry(saved.until);
  let slow = expiry(saved.slow), loan = expiry(saved.loan);
  const text = (it,en) => english() ? en : it;
  const save = (cost=0) => wallet.saveSpisa({bag,recent,ice,meal,until,slow,loan,injury},cost);
  function expire(t) {
    while (ice.length && ice[0].until <= t) bag.ascarettu -= ice.shift().qty;
    if (loan && loan <= t) {
      loan = 0;
      notify(text('Pietro turnau!','Pietro is back!'));
    }
  }
  function count(id) {
    if (id==='ascarettu' || id==='pietro') expire(now());
    return (bag[id] || 0) - (id==='pietro' && loan && bag.pietro ? 1 : 0);
  }
  function buy(vendor,cart) {
    const invalid = text('Scegli chi accattari','Choose an item');
    let cost = 0;
    expire(now());
    const lines = Object.entries(cart || {}).filter(([,qty])=>qty!==0);
    for (const [id,qty] of lines) {
      if (!positive(qty) || !vendor?.items.includes(id) || !Object.hasOwn(ITEMS,id) ||
          !positive((bag[id]||0)+qty)) return invalid;
      cost += unitPrice(id,vendor) * qty;
    }
    if (!cost) return invalid;
    if (cost > wallet.cash) return text('Un bastanu i picciuli','Not enough cash');
    for (const [id,qty] of lines) {
      bag[id] = (bag[id] || 0) + qty;
      const i = recent.indexOf(id);
      if (i>=0) recent.splice(i,1);
      recent.unshift(id);
      if (id==='ascarettu') ice.push({qty,until:now()+300000});
    }
    save(cost);
    return true;
  }
  function remove(id) {
    bag[id]--;
    if (id==='ascarettu' && --ice[0].qty===0) ice.shift();
  }
  function take(id) {
    if (count(id)<=0) return false;
    remove(id);
    save();
    consumed?.(id);
    return true;
  }
  function glasses() { return Math.ceil(drunk.units); }
  function drink(n) {
    const total = Math.min(6,Math.max(0,glasses()+n));
    drunk.setUnits(total===6 ? 0 : Math.max(0,drunk.units+n));
    return total;
  }
  function status() {
    const t=now(), remaining=end=>Math.max(0,Math.ceil((end-t)/1000));
    expire(t);
    return {glassLeft:glassSeconds(drunk.units),panza:t<until ? ITEMS[meal]?.panza || 0 : 0,
      seconds:remaining(until),slow:remaining(slow),loan:remaining(loan),melt:remaining(ice[0]?.until||0)};
  }
  function startFight() {
    const hp=status().panza;
    if (meal) { meal=''; until=0; save(); }
    return hp;
  }
  function clearAbbu() { slow=0; car.spisaSlow=false; save(); }
  function use(id) {
    if (count(id)<=0) return text('Finìu','None left');
    const t=now(), item=ITEMS[id], remedy=(id==='autista'||id==='azzusa');
    if (remedy && slow<=t) return text('Vilocità già nurmali','Already at normal speed');
    if (id==='cafe' && !glasses()) return text('Sì già sùbriu','Already sober');
    if (id==='pietro' && loan) return text('Pietro è fora','Already on loan');
    const charge = {pollanca:.5,sticca:.8,ascarettu:.25,iris:.25,brioscia:.5,cannualu:1,setteveli:1}[id];
    if (charge) {
      const cap=id==='sticca'? car.nosMax : 1;
      if (car.nos>=cap) return text('Nitro già chinu','Nitro already full');
      car.nos=Math.min(cap,car.nos+charge);
      car.nosLock=false;
    } else if (item.panza) {
      if (injury) injury -= restore(id);
      else if (until>t && ITEMS[meal]?.panza>=item.panza) return text('Panza già china','Already full');
      else { meal=id; until=t+180000; }
      if (id==='triplo') slow=t+45000;
    } else if (remedy) slow=0;
    else if (id==='pietro') {
      if(!lend()) return text('Un c’è nuddu vicinu','Nobody nearby');
      loan=t+120000;
    }
    else if (id==='cafe') drink(-1);
    const out = item.glasses && drink(item.glasses)===6;
    if (id!=='pietro') remove(id);
    car.spisaSlow=slow>t;
    save();
    consumed?.(id);
    if (out) blackout();
    return true;
  }
  return {life,knockout,recoverLife,restore,count,stock:()=>recent.filter(id=>count(id)>0),buy,take,glasses,drink,use,status,startFight,
    abbu:()=>slow>now()?3:0,clearAbbu,
    update(){car.spisaSlow=slow>now();if(loan) expire(now());}};
}
