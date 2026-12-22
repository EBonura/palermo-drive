import { SECONDS_PER_GLASS } from '../streetlife/drink-clock.js';
import { previewItem } from './item-pose.js';
import { attachStrip } from './strip.js';
import { menuStep } from '../ui/menu-feedback.js';
import { T } from '../core/lang.js';
import { zone } from '../ui/hud.js';
import { chips } from '../ui/hud-ask.js';
import { ITEMS, unitPrice } from './items.js';

// A circular fan can only recycle a button when both slots are off screen.
const fanRadius = 7;
const canLoop = count => count > 2 * fanRadius + 1;
const bag = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h16l1 13H3zM8 10V7a4 4 0 0 1 8 0v3"/></svg>';
const safe = s => String(s ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const euro = n => '€ ' + n.toFixed(2).replace('.', T(',', '.'));
const clock = t => Math.floor(Math.ceil(t)/60) + ':' + String(Math.ceil(t)%60).padStart(2,'0');
const hint = (key,pad) => '<i class="pdk" data-k="'+pad+'"></i><kbd class="pd-nokey">'+key+'</kbd>';
const title = () => T('Sacchiatta','Sacchiatta');
const buy = () => T('Accatta','Buy');
const closeLabel = () => T('Chiudi','Close');
const effect = (item,key) => safe(T(item[key],item[key+'En'] || item[key]));

// The panels share one cursor. Touch acts on a row directly. Navigation moves
// through the same rows and on to the fixed footer, even with a very long bag.
export function createSpisaUI({spisa,money,onOpen,onClose,openBag,showToast,findCounters,routeTo}) {
  const panel = document.createElement('div');
  panel.id = 'spisa';
  panel.hidden = true;
  panel.setAttribute('role','dialog');
  panel.tabIndex = -1;
  panel.setAttribute('aria-labelledby','sp-title');
  document.body.appendChild(panel);

  const trigger = document.createElement('button');
  trigger.id = 'sp-bag';
  trigger.hidden = true;
  trigger.innerHTML = bag + hint('I','DD');
  trigger.addEventListener('click', () => action('spisa'));
  chips().appendChild(trigger);
  const timers = document.createElement('div');
  timers.id = 'sp-timers';
  trigger.after(timers);
  const life = document.createElement('div');
  life.id = 'sp-life';
  life.hidden = true;
  life.setAttribute('role','meter');
  life.innerHTML = '<i></i>';
  document.getElementById('pd-card').appendChild(life);
  const counter = document.createElement('button');
  counter.id = 'sp-vendor';
  counter.hidden = true;
  counter.addEventListener('click', () => action('shop'));
  // Keep the original controls and input bindings, even when both services
  // are offered at the same door. Raves and single-service shops stay separate.
  const stop = document.createElement('div');
  stop.id = 'sp-stop';
  const venue = document.createElement('span');
  venue.className = 'sp-venue';
  const drinkBox = document.getElementById('pd-drink');
  stop.append(venue);
  if (drinkBox) stop.append(drinkBox);
  stop.append(counter);
  zone('act').appendChild(stop);

  let mode = '', nearby = null, vendor = null, cart = {}, list = [], pos = 0;
  let heartbeat, nextTick = 0, lastStatus = '', warning = '', previous = null;
  const find = sel => panel.querySelector(sel);
  const lines = () => panel.querySelectorAll('[data-row]');
  const total = () => list.reduce((sum,id)=> sum + (cart[id] || 0)*unitPrice(id,vendor),0);
  let arc, countdown, lastSecond;
  function updateGlass(left) {
    if (!arc) return;
    arc.setAttribute('stroke-dashoffset', (100*(1-left/SECONDS_PER_GLASS)).toFixed(1));
    const next=Math.ceil(left);
    if (next!==lastSecond) { countdown.textContent=clock(next); lastSecond=next; }
  }
  function refreshStatus() {
    const {panza,seconds,slow,loan,melt,glassLeft} = spisa.status();
    const {current,max}=spisa.life();
    const drinks = spisa.glasses();
    const key = [current,max,panza,Math.ceil(seconds),Math.ceil(slow),drinks,Math.ceil(loan),Math.ceil(melt)].join('/');
    if (key === lastStatus) { if (drinks) updateGlass(glassLeft); return; }
    lastStatus = key;
    trigger.setAttribute('aria-label',title());
    trigger.title = title()+' (I)';
    life.setAttribute('aria-label', T('Vita','Health'));
    life.setAttribute('aria-valuemax', max);
    life.setAttribute('aria-valuenow', current);
    life.classList.toggle('low', current <= max * .25);
    life.style.setProperty('--life', current / max);
    const chips = [];
    if (panza>0 && seconds>0) chips.push(T('Panza china','Full belly')+' <b>+'+panza+'</b> '+clock(seconds));
    if (drinks>0) {
      const ring='<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><circle class="sp-wear" cx="12" cy="12" r="10" pathLength="100" stroke-dasharray="100" transform="rotate(-90 12 12)"/></svg>';
      chips.push(T('Bicchieri','Drinks')+' <em role="img" aria-label="'+drinks+'/6">'+
        '<i></i>'.repeat(drinks-1)+'<i class="sp-next">'+ring+'</i>'+'<u></u>'.repeat(Math.max(0,6-drinks))+'</em> <time></time>');
    }
    if (slow>0) chips.push(T('Vilocità','Speed')+' <b>−10%</b> '+clock(slow));
    if (loan>0) chips.push('Pietro · '+clock(loan));
    if (melt>0) chips.push('Ascarettu · '+clock(melt));
    timers.innerHTML = chips.map(c=>'<div>'+c+'</div>').join('');
    // Use the existing 4 Hz status poll. Only the active glass changes.
    if (drinks) {
      arc=timers.querySelector('.sp-wear'); countdown=timers.querySelector('time'); lastSecond=0;
      updateGlass(glassLeft);
    } else arc=countdown=null;
  }
  let drinking, previewId, paired = false;
  function update(v,visible,drink=false,preview=null,drinkId=null) {
    const offer=v || preview;
    const show = visible && !mode;
    if (trigger.hidden === !!show) life.hidden = timers.hidden = trigger.hidden = !show;
    if (counter.hidden === !!(show && offer)) counter.hidden = !(show && offer);
    const pair = !!(show && drink && drinkBox && v && v.id === drinkId);
    if (nearby?.id !== v?.id || drinking !== drink || previewId !== preview?.id || pair !== paired) {
      paired = pair;
      stop.classList.toggle('paired', pair);
      previewId=preview?.id;
      counter.disabled=!!preview;
      drinking = drink;
      trigger.dataset.hold = v || drink ? T('Teni','Hold') : '';
      if (offer) {
        const shortcut = preview ? '' : drink ? '<kbd class="pd-nokey">Enter</kbd><small>'+T('Teni ↓, poi','Hold ↓, then')+
          ' <i class="pdk" data-k="X"></i></small>' : hint('Enter','DD');
        const label = preview ? T('Fermati per comprare','Stop to shop') : buy();
        const store = '<span class="spisa-art" aria-hidden="true" data-item="'+safe(offer.items[0])+'"></span>'+
          '<span class="sp-store">'+safe(offer.name)+'</span>';
        venue.innerHTML = pair ? store : '';
        counter.setAttribute('aria-label',label+' · '+offer.name);
        counter.innerHTML = (pair ? '' : store)+'<b>'+label+'</b>'+shortcut;
      }
    }
    nearby = v;
    if (!show) return;
    const now = performance.now();
    if (now >= nextTick) { nextTick = now + 240; refreshStatus(); }
  }
  // Reuse the street inventory in the pause hub. The other tabs remain live.
  let returnToTab;
  function openTab(host,back,direct=false) {
    returnToTab = back;
    host.appendChild(panel);
    panel.setAttribute('role','region');
    open('quick',direct);
  }
  const toMap=()=>document.querySelector('.pd-hubbar.on [data-hub=map]')?.click();   // an empty bag's way on: the shops are on the map
  function leaveTab() {
    returnToTab = null;
    close();
  }
  function close() {
    if (!mode) return;
    previewItem();
    const was = mode, back = returnToTab;
    returnToTab = null;
    if (panel.parentNode !== document.body) {
      document.body.appendChild(panel);
      panel.setAttribute('role','dialog');
    }
    clearInterval(heartbeat);
    panel.removeAttribute('aria-modal');
    mode = ''; panel.hidden = true; panel.replaceChildren(); vendor = null;
    nextTick = 0;
    if (previous?.isConnected) previous.focus({preventScroll:true});
    onClose?.(was);
    back?.();
  }
  function streetEffect(id) {
    const hp = spisa.restore(id);
    return hp ? T('Vita +','HP +')+hp : effect(ITEMS[id],'street');
  }
  let offers, family='', sort=0, anchor=0;
  const categoryLabels=()=>({'':T('Tutti','All'),Manciari:T('Manciari','Food'),'Cosi duci':T('Cosi duci','Sweets'),'Vìviri':T('Vìviri','Drinks'),Sfizi:T('Sfizi','Extras')});
  function shopShortcuts() {
    const labels=categoryLabels();
    const families=[...new Set(list.map(id=>ITEMS[id].family))];
    if (list.length<8 || families.length<2) return '';
    return '<nav>'+hint('R','LT')+families.map(f=>'<button data-do="jump" data-family="'+f+'">'+labels[f]+'</button>').join('')+'</nav>';
  }
  function jump(f) {
    const idx=list.findIndex(id=>ITEMS[id].family===f);
    if(idx>=0) select(idx);
  }
  const remembered = new Map();
  function quickList() {
    const stock=spisa.stock();
    if (!stock.some(id=>ITEMS[id].family===family)) family='';
    list=family ? stock.filter(id=>ITEMS[id].family===family) : stock;
    if (sort===1) list.sort((a,b)=>spisa.count(b)-spisa.count(a));
    if (sort===2) list.sort((a,b)=>ITEMS[a].name.localeCompare(ITEMS[b].name,'it'));
    const labels=categoryLabels();
    const families=Object.keys(labels).filter(f=>!f || stock.some(id=>ITEMS[id].family===f));
    return '<nav>'+families.map(f=>'<button data-do="filter" data-family="'+f+'" aria-pressed="'+(family===f)+'">'+labels[f]+'</button>').join('')+
      '<button data-do="sort">'+hint('R','LT')+'⇅ '+[T('Recenti','Recent'),T('Quantità','Count'),T('Nomu','Name')][sort]+'</button></nav>';
  }
  function filterQuick(f,cycle=false) {
    const id=remembered.get(f) || list[anchor];
    family=f;
    if (cycle) sort=(sort+1)%3;
    open('quick');
    const at=list.indexOf(id);
    if (at>0 && at!==pos) select(at);
  }
  function destination(id, art, name, street) {
    const offer=offers.get(id);
    const distance=offer && (offer.distance<1000 ? Math.round(offer.distance)+' m' : (offer.distance/1000).toFixed(1)+' km');
    const place=offer ? safe(offer.shop.name)+' · '+distance : T('Putìi chiusi','Shops closed');
    return '<button data-row data-do="route" aria-disabled="'+!offer+'">'+art+
      '<span class="sp-info"><b>'+name+'</b><small>'+street+'</small><small class="sp-place">'+place+'</small></span>'+
      '<span class="sp-price">'+euro(unitPrice(id,offer?.shop))+'</span>'+(offer?'<span class="sp-use">↗</span>':'')+'</button>';
  }
  function card(id) {
    const item = ITEMS[id], qty = spisa.count(id);
    const name = safe(mode==='shop' && vendor?.pour?.item===id ? vendor.pour.name : item.name);
    const art = '<span aria-hidden="true" class="spisa-art" data-item="'+id+'"></span>';
    if (mode==='find') return destination(id,art,name,streetEffect(id));
    const count = '<strong>×'+qty+'</strong>';
    if (mode==='quick') return '<button data-row data-do="pick" aria-label="'+name+' ×'+qty+'">'+art+count+'</button>';
    const info = art+'<span class="sp-info"><b>'+name+'</b>'+uses(id)+'</span>';
    return '<div data-row role="group" aria-label="'+name+'">'+info+
      '<b class="sp-price">'+euro(unitPrice(id,vendor))+'</b><button data-do="less" aria-label="'+T('Togli','Remove')+' '+name+'">−</button>'+
      '<output>0</output><button data-do="more" aria-label="'+T('Aggiungi','Add')+' '+name+'">+</button></div>';
  }
  function uses(id) {
    const street=streetEffect(id), fight=effect(ITEMS[id],'fight');
    return '<small><span>'+T('Strata','Street')+'</span> '+street+'</small><small><span>Sciarra / PvP</span> '+fight+'</small>';
  }
  function open(next,direct=false) {
    if (!mode) {
      previous = document.activeElement;
      vendor = returnToTab && !direct ? null : nearby;
    }
    const searching=next==='find';
    if (searching) {
      if (!offers || mode!=='quick') return;
    } else if (next!=='shop') offers=findCounters?.();
    previewItem();
    const first = !mode, quick = next==='quick', shop = next==='shop';
    mode = next; pos = 0; warning = ''; cart = {};
    list = shop ? vendor.items : searching ? Object.keys(ITEMS).sort((a,b)=>
      Number(offers.has(b))-Number(offers.has(a)) || ITEMS[a].name.localeCompare(ITEMS[b].name,'it')) : spisa.stock();
    if (first) { family=''; remembered.clear(); }
    anchor=0;
    const strip=quick && list.length, tabs=strip ? quickList() : shop ? shopShortcuts() : '';
    counter.hidden = trigger.hidden = life.hidden = timers.hidden = true;
    const heading = searching ? T('Trova na putìa','Find a shop') : shop ? safe(vendor.name)+(vendor.markup ? " · +"+vendor.markup+"%" : "") : title();
    const note = searching ? T('Scegli chi accattari. Ti portu â putìa aperta cchiù vicina.','Choose an item to navigate to the nearest open shop.') : shop ? safe(shopNote()) : '';
    const controls = searching ? '↑↓ '+T('Scegli','Select')+' '+hint('Enter','A')+' '+T('Pòrtami ḍḍà','Navigate') : !list.length ? '' : shop ? '↑↓ '+T('Scegli','Select')+'　←→ '+T('Quantità','Quantity') :
      '↑ '+T('Categoria','Category')+'　←→ '+T('Scegli','Select')+'　'+hint('I','A')+' '+T('Usa','Use');
    const empty = T('A sacchiatta è vacanti. Cerca i putìi supra a mappa e fermati â porta.',
      'Your bag is empty. Look for shops on the map and stop by the door.');
    const pay = '<button data-row data-do="pay">'+hint('X','X')+'<span></span></button>';
    const door = '<button data-row data-do="shop">'+hint('X','X')+buy()+' · '+safe(vendor?.name)+'</button>';
    const arrows = strip && list.length>1 ?
      '<button data-do="prev" aria-label="'+T('Precedente','Previous')+'">‹</button>'+
      '<button data-do="next" aria-label="'+T('Successivo','Next')+'">›</button>' : '';
    const confirm = strip ? '<button data-do="confirm">'+T('Usa','Use')+'</button>' : '';
    const locate=offers && !shop && !searching ? '<button data-do="find">'+hint('F','RT')+T('Trova','Find')+' ↗</button>' : '';
    panel.dataset.mode = mode;
    const {current,max}=spisa.life();
    panel.innerHTML = '<section><header><h2 id="sp-title"'+(quick?' hidden':'')+'>'+heading+'</h2>'+(quick?tabs:'')+locate+
      '<span class="sp-hp">♥ '+current+'/'+max+'</span>'+
      (shop?'<strong>'+euro(money())+'</strong>':'')+
      '<button data-do="back" aria-label="'+closeLabel()+'">'+hint('Esc','B')+'×</button></header>'+
      (quick?'':'<p class="sp-note">'+note+'</p>'+tabs)+(strip?'<div class="sp-choice"><div aria-live="polite"></div></div><div class="sp-window">'+arrows:'')+'<div class="sp-list">'+(list.length?list.map(card).join(''):'<p class="sp-empty">'+empty+'</p>'+(returnToTab?'<button class="sp-tomap" data-do="map"><i class="pdk" data-k="A"></i><span>'+T('Talìa a mappa','Open the map')+'</span></button>':''))+
      '</div>'+(strip?'</div>':'')+
      '<footer><div role="status"></div><span class="sp-controls">'+controls+'</span>'+(searching?'':shop?pay:(vendor?door:''))+confirm+'</footer></section>';
    if (!returnToTab) panel.setAttribute('aria-modal','true');
    panel.hidden = false;
    if (strip) {
      const lane=find('.sp-list');
      lane.classList.toggle('sp-compact',list.length<=4);
      attachStrip(lane,()=>anchor,select,{fan:true,loop:canLoop(list.length)});
    }
    if (shop) recalc();
    select(strip ? Math.max(0,list.indexOf(remembered.get(family))) : 0);
    panel.focus({preventScroll:true});
    // Ice-lolly expiration uses wall time, even while paused.
    clearInterval(heartbeat);
    if (!shop && !searching && list.includes('ascarettu')) {
      const cold = spisa.count('ascarettu');
      heartbeat = setInterval(()=>{
        if (spisa.count('ascarettu')!==cold) {
          open(mode);
          say(T('Si squagghiò l’Ascarettu!','Your ice lolly melted!'));
          return;
        }
      },500);
    }
    if (first) onOpen?.(mode);
  }
  function say(text) { find('[role=status]').textContent = text; }
  function select(n) {
    const rows = lines();
    if (!rows.length) return;
    rows[pos]?.classList.remove('sp-current');
    rows[pos]?.removeAttribute('aria-current');
    pos = (n+rows.length)%rows.length;
    rows[pos].classList.add('sp-current');
    previewItem(rows[pos],ITEMS[list[pos]]);
    rows[pos].setAttribute('aria-current','true');
    if(mode==='shop'){
      for(const b of panel.querySelectorAll('[data-family]')) b.setAttribute('aria-pressed',String(b.dataset.family===ITEMS[list[pos]]?.family));
    }
    if (mode==='quick' && pos<list.length) {
      if (anchor!==pos) menuStep();
      anchor=pos;
      const id=list[pos];
      remembered.set(family,id);
      // Keep short lists in stock order, including the item opposite the
      // selection in an even-sized bag. Only recycle beyond the visible fan.
      const loop=canLoop(list.length);
      if (list.length<=4) find('.sp-list').style.setProperty('--offset',pos-(list.length-1)/2);
      for (let i=0; i<list.length; i++) {
        let slot=i-pos;
        if (loop && slot>list.length/2) slot-=list.length;
        if (loop && slot<-list.length/2) slot+=list.length;
        const row=rows[i];
        row.classList.toggle('sp-wrap',loop && Math.abs(Number(row.dataset.slot)-slot)>1);
        row.dataset.slot=slot;
        row.style.setProperty('--slot',slot);
        row.hidden=Math.abs(slot)>fanRadius;
      }
      find('.sp-choice [aria-live]').innerHTML='<em>'+categoryLabels()[ITEMS[id].family]+' · '+(pos+1)+' / '+list.length+
        '</em><b>'+safe(ITEMS[id].name)+'</b><div>'+uses(id)+'</div>';
    } else rows[pos].scrollIntoView({block:'nearest',inline:'nearest'});
    warning = '';
    say(mode==='shop' && total()>money() ? T('Ti mancanu ','Short by ')+euro(total()-money()) : '');
  }
  function shopNote() {
    return cart.ascarettu>1 ?
      T('Accura! Si squàgghianu tutti tra 5 minuti.','All these ice lollies melt in 5 minutes.') :
      T(vendor.line,vendor.lineEn || 'What can I get you?');
  }
  function recalc() {
    find('.sp-note').textContent=shopNote();
    const cost = total(), pay = find('[data-do=pay]');
    const qty=Object.values(cart).reduce((n,x)=>n+x,0);
    pay.querySelector('span').textContent = buy()+(qty?' ×'+qty:'')+' · '+euro(cost);
    pay.setAttribute('aria-disabled',String(!cost || cost>money()));
    if (cost > money()) say(T('Ti mancanu ','Short by ')+euro(cost-money()));
  }
  function change(index,n) {
    const id = list[index];
    if (!id) return;
    const qty = Math.max(0,(cart[id]||0)+n);
    cart[id] = qty;
    const row=lines()[index];
    row.classList.toggle('sp-filled',qty>0);
    row.querySelector('output').textContent = qty;
    row.querySelector('.sp-price').textContent = euro(unitPrice(id,vendor)*Math.max(1,qty));
    recalc();
  }
  let shownTip = false;
  function firstPurchaseTip() {
    if (shownTip) return '';
    shownTip = true;
    const key='palermoDrive.sacchiatta.tip';
    try {
      if (localStorage.getItem(key)) return '';
      localStorage.setItem(key,'1');
    } catch { /* private browsing: once per session */ }
    const html=document.documentElement;
    const how=html.classList.contains('pd-gp') ? T('Teni ↓','Hold ↓') :
      html.classList.contains('touch') ? T('Tocca a sacchiatta','Tap the bag') : T('Premi I','Press I');
    return how+T(' · Usa ora o sarba ppì na Sciarra',' · Use now or save for a fight');
  }
  function apply(which,index) {
    const id = list[index], item = ITEMS[id];
    if (which==='pick') which='use';
    if (which==='pay' || which==='use') {
      if (which==='pay' && !total()) { say(T('Scegli cu +','Add an item with +')); return; }
      if (which==='use' && !item) return;
      if (which==='use' && item.glasses>0 && item.glasses + spisa.glasses()>=6 && warning!==id) {
        say(T('Cu sei bicchieri cari nterra. Premi arrè ppì vìviri.','Six drinks knock you out. Press again to drink.'));
        warning = id; return;
      }
      const useLabel = which==='pay' ? '' : streetEffect(id);
      const result = which==='pay' ? spisa.buy(vendor,cart) : spisa.use(id);
      if (result !== true) { say(result); return; }
      const msg = which==='pay' ? title()+' · −'+euro(total()) : item.name+' · '+useLabel;
      close();
      showToast?.(msg, which==='pay' ? firstPurchaseTip() : '');

    } else if (which==='find') open('find');
    else if (which==='route') {
      const offer=offers.get(id);
      if (!offer) return;
      if (returnToTab) leaveTab(); else close();
      routeTo(offer.shop);
    } else if (which==='less' || which==='more') change(index,which==='less'?-1:1);
    else if (which==='shop' && vendor) open('shop');
    else if (which==='back') action('back');
  }
  function action(key) {
    if (!mode) {
      if (key==='shop' && nearby) open('shop');
      else if (key==='spisa') { if (openBag) openBag(); else open('quick'); }
      else return false;
      return true;
    }
    if (mode==='quick' && list.length && key==='up' && pos<list.length) {
      const filters=[...panel.querySelectorAll('[data-family]')];
      const index=filters.findIndex(b=>b.dataset.family===family);
      filterQuick(filters[(index+1)%filters.length].dataset.family);
      return true;
    }
    if (key==='sort') {
      if(mode==='quick' && list.length) filterQuick(family,true);
      if(mode==='shop') {
        const tabs=[...panel.querySelectorAll('[data-family]')];
        const i=tabs.findIndex(b=>b.dataset.family===ITEMS[list[pos]]?.family);
        if(tabs.length)jump(tabs[(i+1)%tabs.length].dataset.family);
      }
      return true;
    }
    if (key==='back' && mode==='find') open('quick');
    else if (key==='back') close();
    else if (key==='find') open('find');
    else if (key==='ok' || (key==='spisa' && mode!=='shop')) {
      const row = lines()[pos];
      if (row) apply(row.dataset.do || 'more',pos);
      else if (returnToTab) toMap();
      else close();
    } else if (key==='up' || key==='down') {
      const down = key==='down';
      if (mode==='quick' && list.length) { if (vendor) select(pos<list.length?list.length:anchor); }
      else select(pos+(down?1:-1));
    } else if (key==='left' || key==='right') {
      const d = key==='right'?1:-1;
      if (mode==='shop') { if (pos<list.length) { say(''); change(pos,d); } }
      else if (mode==='quick' && pos<list.length) select((pos+d+list.length)%list.length);
      else select(pos+d);
    } else if (key==='pay' && mode==='shop') apply('pay');
    else if ((key==='shop' || key==='pay') && mode!=='shop' && mode!=='find' && vendor) open('shop');
    return true;
  }
  panel.addEventListener('keydown',e=>{
    if (e.key==='Tab') {
      e.preventDefault();
      action(e.shiftKey?'up':'down');
    }
  });
  panel.addEventListener('click',e=>{
    e.stopPropagation();
    if (e.target===panel) { close(); return; }
    const el = e.target.closest('[data-do]');
    if (!el) return;
    if (el.dataset.do==='prev' || el.dataset.do==='next')
      return select((anchor+(el.dataset.do==='next'?1:-1)+list.length)%list.length);
    if (el.dataset.do==='map') return toMap();
    if (el.dataset.do==='pick') return select(Array.prototype.indexOf.call(lines(),el));
    if (el.dataset.do==='jump') return jump(el.dataset.family);
    if (el.dataset.do==='filter') return filterQuick(el.dataset.family);
    if (el.dataset.do==='sort') return filterQuick(family,true);
    if (el.dataset.do==='confirm') return apply('use',anchor);
    const idx = Array.prototype.indexOf.call(lines(),el.closest('[data-row]'));
    if (idx>=0 && idx!==pos) select(idx);
    apply(el.dataset.do,idx);
  });
  for (const el of [trigger,counter,panel]) {
    el.addEventListener('pointerdown',e=>e.stopPropagation());
    for (const type of ['touchstart','touchmove','touchend','touchcancel'])
      el.addEventListener(type,e=>e.stopPropagation(),{passive:true});
  }
  addEventListener('pd-lang',()=>{ lastStatus=''; nearby=null; drinking=undefined; nextTick=0; });
  return { update, action, close, openTab, leaveTab, inTab:()=>!!returnToTab, isOpen:()=>!!mode, mode:()=>mode };
}
