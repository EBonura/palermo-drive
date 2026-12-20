import { createShopRing } from './shop-ring.js';
import {nearestCounters} from './finder.js';
import {createSpisa} from './store.js';
import {createSpisaUI} from './ui.js';
import {createVendors} from './vendors.js';
import {nightEventsNow} from '../core/night-hours.js';
import {getLang} from '../core/lang.js';

const actions = {KeyR:'sort',KeyF:'find',KeyI:'spisa',Enter:'ok',NumpadEnter:'ok',Space:'ok',KeyX:'pay',
  Escape:'back',KeyP:'back',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',
  KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down'};

export function setupSpisa({makeBeacon,game,car,wallet,drunk,scene,groundY,grillSites,walls2d,raisedMask,CURB,traffic,pedestrians,shout,sfx}) {
  const showShop = createShopRing(makeBeacon);
  const vendors = createVendors({scene,groundY,grillSites,walls2d,raisedMask,CURB,traffic,car});
  // Vivi also covers the taxi slot, wider doors and pubs open before dusk.
  const pubs = new Map(vendors.all.filter(v=>v.pub).map(v=>[v.id,v]));
  const notify = (text,sub) => dispatchEvent(new CustomEvent('pd-toast',{detail:{text,sub,ms:sub?5200:undefined}}));
  let borrower, nextAsk=0;
  const spisa = createSpisa({wallet,car,drunk,
    consumed(id) {
      if(id==='sticca') dispatchEvent(new CustomEvent('pd-food',{detail:{kind:'stigghiola'}}));
    },maxLife:()=>game.baseLife?.() ?? 40,english:()=>getLang()==='en',notify,
    lend(){
      const p=borrower || pedestrians.personNear(car.x,car.z,0,12);
      if(!p) return false;
      shout(p.x,p.y,p.z,getLang()==='en'?'Two minutes, promise!':'Du’ minuti e tu tornu!');
      borrower=null;
      return true;
    },
    blackout:()=>dispatchEvent(new Event('pd-pass-out'))});
  let resume=false, vendor=null, visible=false, next=0, lastNight, preview=null, lastMoving;
  const ui=createSpisaUI({
    openBag:()=>game.openSacchiatta(),
    findCounters:()=>game.state==='title' ? null : nearestCounters(vendors.all,car,nightEventsNow(game),game.time?.hour),
    routeTo:shop=>game.routeToShop(shop),
    spisa,money:()=>wallet.cash,showToast(msg,sub){sfx('treat');notify(msg,sub);},
    onOpen(){resume=game.state==='play';if(resume) game.pause();},
    onClose(){
      const restore=resume;
      resume=false;next=0;
      // The pad polls before the next simulation tick. Restore its shop
      // binding immediately when the player closes or pays.
      if(restore){game.resume();updateSpisa();}
    },
  });
  game.nearbyShops=()=>visible ? vendors.nearby : null;
  game.spisa=spisa;
  game.spisaUI=ui;
  if(window.game) Object.assign(window.game,{spisa,spisaUI:ui,vendors});
  document.documentElement.style.setProperty('--spisa-sheet','url("'+new URL('assets/ui/spisa.webp',document.baseURI).href+'")');
  // Button hints and assignments follow the context at the start of a press.
  game.spisaButton=()=>!visible ? null : drunk.visible ? ['KeyB','KeyI'] :
    vendor ? ['Enter','KeyI'] : ['KeyI','KeyI'];
  addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.target?.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName))return;
    if(ui.isOpen()){
      const a=actions[e.code];
      if(e.code==='Tab')return;
      if(a && (!e.repeat || a==='left'||a==='right'||a==='up'||a==='down'))ui.action(a);
    } else {
      if(!visible || game.state!=='play'||game.inSfida()|| e.repeat ||
         (e.code!=='KeyI' && !(vendor && (e.code==='Enter'||e.code==='NumpadEnter'))))return;
      if(document.querySelector('.pd-mcard.on,[aria-modal="true"],.mpx.list:not(.auto-list)'))return;
      ui.action(e.code==='KeyI'?'spisa':'shop');
    }
    e.stopImmediatePropagation();e.preventDefault();
  },true);
  function updateSpisa(){
    if(ui.isOpen() && !ui.inTab() && game.state!=='pause'){resume=false;ui.close();}
    visible=game.state==='play'&&!game.inSfida()&&!game.garage;
    if(visible){
      spisa.update();
      const {x,z}=car, night=nightEventsNow(game);
      vendors.update(x,z,night,game.time?.hour);
      if (performance.now()>=nextAsk) {
        nextAsk=performance.now()+8000;
        borrower=null;
        if(car.onFoot && spisa.count('pietro') && Math.random()<.18){
          borrower=pedestrians.personNear(x,z,1,6);
          if(borrower){
            shout(borrower.x,borrower.y,borrower.z,getLang()==='en'?'Got a light?':'M’à presti a luci?');
            nextAsk+=45000;
          }
        }
      }
      if (borrower && (x-borrower.x)**2+(z-borrower.z)**2>100) borrower=null;
      const speed=Math.hypot(car.vx,car.vz), moving=speed>1.6;
      if(car.flying || (car.wet||0)>.5 || speed>12) {
        vendor=preview=null;next=0;
      } else if(!moving && drunk.visible && pubs.has(drunk.spot?.id)) {
        vendor=pubs.get(drunk.spot.id);
        preview=null;next=0;
      } else if(performance.now()>=next || night!==lastNight || moving!==lastMoving){
        next=performance.now()+150; lastNight=night; lastMoving=moving;
        const offer=vendors.near(x,z,night,moving,game.time?.hour);
        preview=moving ? offer : null;
        vendor=moving ? null : offer;
      }
    } else {vendor=preview=null;next=0;}
    showShop(car,vendors.nearby,vendor || preview,visible && !car.flying && !(car.wet>.5),!!vendor);
    ui.update(vendor,visible,drunk.visible,preview,drunk.spot?.id);
  }
  return updateSpisa;
}
