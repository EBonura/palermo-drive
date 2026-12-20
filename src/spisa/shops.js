import { pubPour } from './pub-pour.js';
import { FOOD_DOORS } from './food-doors.js';
// Stable sale points shared by the map and shop menu, at the customer side
// of each counter. The delivery and hunt road targets stay independent.
import { pubServing } from '../core/night-hours.js';
import { FOOD_PLACES } from '../events/event-places.js';
import { FOOD_VANS } from './food-vans.js';
import { CORNETTI, MANCI_SITES } from '../events/friend-places.js';
import { PUBS } from '../streetlife/pub-places.js';
import { PUB_ROUTES } from '../streetlife/pub-routes.js';
import { GRANITA, POLLANCHE, STIGGHIOLA_FAR, VENDORS } from '../../assets/missions/lines.js';
import { ITEMS } from './items.js';
import { BRANDS } from '../props/supermarkets.js';

const fried = ['panelle','triplo','azzusa'];
const grill = ['sticca','mangia'];
const sweets = ['cannualu','setteveli','cafe'];
const buns = ['rollo','barchetta'];
const stock = {
  crocche: fried, panelle: fried, arancine: ['accarne','abburru',...buns],
  sfincioni: ['sfinciuni',...buns], meusa: ['mieusa','azzusa'], stigghiole: grill,
  cannoli: ['cannualu','cafe'], iris: ['iris',...sweets], setteveli:sweets, cassatine:sweets,
  brioche: ['brioscia','cannualu','cafe'], pizzette: ['sfinciuni',...buns],
};
const special = {
  benny:['pizzetta','azzusa'], focacceria:['mieusa',...fried], nene:['pasta','accarne','abburru','barchetta'],
};
const lines = {
  accarne:'Accarne o abburru?', panelle:'Cu tuttu? Puru u limuni?', sticca:'Càvuri càvuri!',
  cannualu:'A ricutta è frisca!', pasta:'T’a fazzu pi puittari?', forst:'Atturrunata, comu piaci a tia.',
  calia:'Calia e simienza!', pollanca:'Pollanche càvuri!', ascarettu:'Mànciatillu prima ca si squagghia!',
};

// Two metres outside the door, measured on prop_supermarkets.userData.fronts
// in the packaged world. Keep these available on the map even before streaming.
const catalogue = Object.freeze(Object.keys(ITEMS));
// Projected from lmc-malls.js vestibules onto the apron outside the glass.
// Keep the door positions available even while the building is unloaded.
const malls = [
  ['forum','Forum Palermo',[
    [4393.80,2941.25,-.9884,-.1521], [4421.03,2917.89,-.8841,-.4673],
  ]],
  ['conca',"Conca d’Oro",[
    [-4775.11,-7537.32,-.9971,-.0767], [-4708.26,-7459.13,-.8283,.5603],
    [-4654.70,-7366.79,-.4775,.8786], [-4668.87,-7688.52,.1493,-.9888],
  ]],
  ['torre','La Torre',[
    [-5178.45,-1988.70,.4494,.8934], [-5262.90,-1991.53,.8452,-.5344],
    [-5402.54,-2176.52,.9424,-.3344],
  ]],
];
const doors = [
  [6,-2180,-3816],[10,-1591.7,-3596.2],[1,-70.5,-462.4],[2,374.7,287.3],
  [0,-2199.4,-1151.9],[2,-2340.3,1222.5],[0,-2358.6,926.9],[4,-2660.4,1216.8],
  [1,-2335.7,1714.4],[13,-2399.7,1705.8],[0,-1809.9,958.1],[0,-1969.5,847.8],
  [8,-3397.2,-6086.1],[7,-3885.7,-5480],[1,-3658.6,-5440.9],[0,-3905.4,-9015.7],
  [3,4568.8,2975.8],[0,117.3,2209],[10,262.4,2569.9],[1,341.1,2587.3],
];

// The map can be used without a renderer. Only the live game registers
// its fixed shops, never moving traffic or the player's inventory.
export const SHOPS = [];
export function salePoints(proj,grillSites) {
  const all = [];
  function add(id,name,items,[x,z],options) {
    all.push({id,name,items,x,z,line:lines[items[0]] || 'Chi ti dugnu?', ...options});
  }
  const pos = p => proj(p.lat,p.lon);
  for (const p of FOOD_PLACES) {
    const items = special[p.id] || stock[p.item];
    const front=FOOD_DOORS[p.id];
    if (!front) {
      // Pin the hatch, not the road centre used by the delivery driver.
      const [x,z,angle]=FOOD_VANS[p.id], c=Math.cos(angle), s=Math.sin(angle);
      const model=items.includes('sfinciuni') ? 'apeSfincione' : 'apeFood';
      add('food:'+p.id,p.name,items,[x-1.85*c-.82*s,z+1.85*s-.82*c],{
        van:{x,z,angle,model}, badgeOffset:[1.85*c+.82*s,3.23,-1.85*s+.82*c],
      });
    } else {
      const [x,z,nx,nz,w]=front;
      const offset=p.id==='rocky'?1:1.8;
      const side=p.id==='rocky'?1.42:w*.28;
      add('food:'+p.id,p.name,items,[x+offset*nx,z+offset*nz],{
        front:p.id, badgeOffset:[nz*side,1.76,-nx*side],
      });
    }
  }
  for (const p of PUBS) {
    if (p.id==='krust') continue; // Walk in. Its only counter is inside the pub.
    const pour=pubPour(p.id);
    const items = p.id==='taverna' ? [pour.item,'forst','ceres','vinu'] : [pour.item,'ceres'];
    if (p.id === 'whisky' || p.id === 'drunks') items.push('killer');
    const {door,road} = PUB_ROUTES[p.id];
    add('pub:'+p.id,p.name,items,road,{pub:true,pour,night:true,open:p.open,door});
  }
  for (const [i,p] of MANCI_SITES.entries())
    add('manci:'+p.id,'Manci · '+p.addr,['pasta','accarne','abburru',buns[i%2]],pos(p),{badgeOffset:[p.rx*.4+p.rz*1.45,2.12,p.rz*.4-p.rx*1.45]});
  for (const p of [...VENDORS,...STIGGHIOLA_FAR.sites]) add('grill:'+p.id,'Stigghiularu · '+p.name,grill,grillSites?.get(p.id) || pos(p));
  for (const p of POLLANCHE.sites) add('corn:'+p.id,'Pollanche · '+p.name,['pollanca','azzusa'],pos(p));
  for (const p of GRANITA.sites) add('ice:'+p.id,p.name,['ascarettu','brioscia','autista','azzusa'],pos(p));
  for (const p of CORNETTI) add('kiosk:'+p.id,p.name,['ascarettu','autista','cafe','pietro'],pos(p),{night:true});
  for (const [key,name,entries] of malls) {
    for (const [i,[x,z,nx,nz]] of entries.entries()) {
      add('mall:'+key+':'+i,name,catalogue,[x+3*nx,z+3*nz],{
        markup:50, line:'Tuttu chiddu chi vuoi!', lineEn:'Everything in one place!',
      });
    }
  }
  for (const [k,x,z] of doors) {
    const chain=BRANDS[k];
    add('store:'+x+':'+z,chain.name,catalogue,[x,z],{markup:50,line:chain.slogan});
  }
  for (const [name,x,z,angle] of [['Ballarò',28,482,-.4],['Vucciria',328.3,-252.8,1.25],['Capo',-636,-306,3.14]])
    add('market:'+name,'Putìa · '+name,['calia','babbaluci','vinu',name==='Ballarò'?'arancia':'zibibbu'],[x,z],{cart:true,angle});
  add('stadium','Siminzaru · Barbera',['calia','babbaluci'],[-1564,-4108],{cart:true,angle:2});
  add('carro','Siminzaru · Fistinu',['calia','babbaluci'],[1048,-236],{cart:true,angle:-1.7});
  return all;
}

const mobile = {
  apeFrutta:{id:'apeFrutta',name:'Lapa · Frutta',line:'Aranci duci! Frutta frisca!',items:['arancia']},
  apeSfincione:{id:'apeSfincione',name:'Lapa · Spinciuni',line:'Spinciuni càvudu!',items:['sfinciuni']},
  apeFood:{id:'apeFood',name:'Lapa · Panelle',line:lines.panelle,items:['panelle']},
};
export function mobileSeller(v) {
  return Object.hasOwn(mobile,v.name) && !v.dead && !v.fly && !v.hide && !v.cop;
}
// Let passing traffic flow normally. Offer a brief stop only alongside
// a stationary customer, never in line or already braking at lights.
export function besideSeller(v,x,z) {
  const dx=x-v.x,dz=z-v.z, side=Math.abs(dx*Math.cos(v.h)-dz*Math.sin(v.h));
  return dx*dx+dz*dz<4.5**2 && side>1.35 && v.v>1.5 && v.acc>=0 && v.stopT<=0;
}

export function shopOpen(v,night,hour) {
  return v.pub ? pubServing(night,hour,v.open) : !(night ? v.day : v.night);
}
export function nearbyShop(all,vehicles,x,z,night,stopApe,level,hour) {
  let best=null, ape=null, limit=100;
  for (const v of all) {
    if (!shopOpen(v,night,hour)) continue;
    let d=(v.x-x)**2+(v.z-z)**2;
    if (v.door) d=Math.min(d,(v.door[0]-x)**2+(v.door[1]-z)**2);
    if (d<limit) { best=v; limit=d; }
  }
  if (vehicles) for (const v of vehicles) {
    if (!mobileSeller(v)) continue;
    const d=(v.x-x)**2+(v.z-z)**2;
    if (d<49 && d<limit && (!level || level(v))) { ape=v; limit=d; }
  }
  if (ape) {
    // A shared route stops on its own timetable. Opening a local cart
    // snapshots the offer, so checkout still works after departure.
    if (ape.vendorId === undefined && besideSeller(ape,x,z)) stopApe?.(ape);
    return {...mobile[ape.name],x:ape.x,z:ape.z,mobile:true,vendorId:ape.vendorId};
  }
  return best;
}
